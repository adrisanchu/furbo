# Futgrup

Web app (PWA) en [futgrup.com](https://futgrup.com) para organizar partidos de fútbol entre amigos: grupos, convocatorias, reparto del coste de la pista y nivel de cada jugador.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 + shadcn/ui · Drizzle ORM · Neon Postgres + PostGIS · Better Auth · Resend · Vitest.

## Puesta en marcha

Requisitos: Node 24 y pnpm 10.

```bash
pnpm install
cp .env.example .env.local   # rellena DATABASE_URL y BETTER_AUTH_SECRET
pnpm db:migrate              # crea PostGIS y las tablas
pnpm db:seed                 # datos de prueba (opcional)
pnpm dev
```

- **Base de datos:** todos los entornos usan Neon. En local, la cadena de conexión de la rama `dev`.
- **Email:** sin `RESEND_API_KEY`, los magic links y los correos de recuperación se imprimen en la consola del servidor.
- **Usuarios de prueba:** el seed crea 8 jugadores `@furbo.test` con la contraseña `furbo-dev-1234` (conservan el nombre antiguo del proyecto; no los ve nadie), dos grupos y un partido abierto. `alex@furbo.test` es Premium y propietario del grupo privado; `javi@furbo.test` es gratuito y propietario del público. Solo borra y recrea sus propios datos.

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm lint` · `typecheck` · `test` | Lo mismo que ejecuta CI |
| `pnpm db:generate` | Genera una migración a partir de `src/db/schema` |
| `pnpm db:migrate` | Aplica migraciones (usa `DATABASE_URL_UNPOOLED` si existe) |
| `pnpm db:studio` | Drizzle Studio |
| `pnpm db:seed` | Datos de prueba |

> drizzle-kit escribe `"geography(Point, 4326)"` entre comillas. Si una migración nueva toca columnas `geography`, quita las comillas a mano (como en `drizzle/0001_init.sql`).

> `drizzle.config.ts` y el seed cargan `.env.local` con prioridad sobre `.env` (drizzle-kit carga `.env` por su cuenta). Si tienes un `.env` apuntando a producción, los comandos locales siguen usando la rama de `.env.local`; el host aparece al ejecutar `db:migrate`.

## Jugadores, grupos y planes

- **Identidad:** cada jugador tiene nombre, apellidos y un **apodo único** (`@alexm`): 3–20 caracteres, minúsculas, números, `_` y `.`, sin distinguir mayúsculas. El primer cambio es libre; después, uno cada 30 días. Los apellidos solo los ven los miembros de tus grupos. Quien entra con magic link completa estos datos en `/bienvenida`.
- **Roles en un grupo:** el **propietario** (quien lo crea) es siempre admin, no se le puede quitar ni expulsar, es el único que puede borrar el grupo y puede pasar la propiedad a otro miembro. Los **admins** gestionan partidos, invitaciones y miembros, y pueden nombrar a otros admins.
- **Contraseña:** `/recuperar` envía un enlace (1 hora) para elegir una nueva y cierra todas las sesiones; también sirve para crear la primera contraseña de quien siempre entra con magic link. Desde el perfil se cambia (pide la actual y cierra las demás sesiones) o se crea si la cuenta no tiene. Cada cambio envía un aviso por email.
- **Planes** (`users.plan`, se cambia a mano hasta que haya pagos): la cuenta **gratuita** puede ser propietaria de hasta 2 grupos, siempre públicos; **Premium** hasta 10, públicos o privados. Cuenta lo que posees ahora: borrar o pasar un grupo libera el hueco. Las reglas están en `src/lib/domain/plans.ts`.

## Reglas de partidos (fase 1)

- **Estados:** `abierto` → `cerrado` (al llegar la fecha límite, al llenarse o a mano) → `jugado` (fase 2) | `cancelado`.
- **Precio:** en vivo mientras está abierto (`pista ÷ apuntados`, redondeado al céntimo hacia arriba). Al cerrar queda fijado por jugador; el sobrante del redondeo va al «bote» del grupo (informativo).
- **Lista de espera:** solo existe cuando el partido está lleno. Si alguien se borra, sube el primero.
- **Bajas tardías** (partido cerrado): quien ocupa la plaza libre (el primero de la lista o alguien que se apunte después) hereda la deuda del que se va; si nadie la ocupa, el que se borró sigue debiendo su parte.
- **Cierre automático:** los partidos vencidos se cierran al abrir la app (cierre perezoso) y con un cron diario (`/api/cron/cerrar-partidos`, el máximo en Vercel Hobby). Si no se llega al mínimo, se avisa por email a los admins.
- Toda la lógica está en funciones puras (`src/lib/domain`) con tests; el servidor la aplica en una transacción con `SELECT … FOR UPDATE` sobre el partido.

## Actas, estadísticas y nivel (fase 2a)

- **Acta del partido** (`/partidos/[id]/acta`, solo admins): antes del partido se guarda la **alineación prevista** (equipo A/B y portero); después, el **marcador** y las estadísticas de cada jugador: goles, asistencias, paradas, goles en propia, **golazos** (subconjunto de los goles) y **paradones** (subconjunto de las paradas). Se guardan como contadores por jugador y partido (`match_players`).
- Quien no está en la alineación no cuenta (no presentados). Un admin puede añadir a un miembro que jugó sin apuntarse. Apuntarse/pagar (`match_signups`) y jugar (`match_players`) son cosas distintas.
- **Reparto al añadir jugadores en el acta:** si el acta con resultado incluye a alguien sin plaza confirmada (no se apuntó, estaba en reserva o se borró), pasa a la lista de pagos (`match_signups.added_in_report`) y el precio de la pista se reparte de nuevo entre todos los que deben: apuntados confirmados (también los no presentados), añadidos en el acta y bajas tardías que aún deben. Si una corrección quita a un añadido, deja de deber y se vuelve a repartir. Las marcas de «pagado» se mantienen: la diferencia se ajusta fuera de la app. Apuntarse con «Me apunto» después de cerrar sigue las reglas de la fase 1 (`src/lib/domain/report-payments.ts`).
- Si los goles apuntados no cuadran con el marcador, o falta portero, se muestra un **aviso**; no impide guardar.
- **Nivel:** al guardar el acta el partido pasa a `jugado` y se aplica el Elo por equipos del PRD §5.5 (`src/lib/domain/elo.ts`), se guarda en `rating_history` y suma `matches_played` (provisional hasta 5 partidos).
- **Corregir un acta** deshace los cambios de nivel de **ese** partido y vuelve a aplicarlos con los datos nuevos (no recalcula los partidos posteriores).
- Los admins ven «Falta el acta» en Inicio para los partidos ya empezados sin resultado. El perfil muestra la evolución del nivel y los últimos partidos.

## Notas, MVP y clasificaciones (fase 2b)

- **Notas:** cuando un partido tiene acta, cualquier miembro del grupo puede poner nota (0–10, de medio en medio punto) a quien jugó, **excepto a sí mismo** (la base de datos lo impide desde la migración `0008`, que borró las notas propias que ya existían). Se guardan como medios puntos (`player_ratings.score_halves`, 0–20) y se pueden cambiar cuando se quiera. Solo se muestra la **media** de cada jugador, nunca la nota individual.
- **MVP** de cada partido: la mejor media; empate → más valoraciones → más goles + asistencias.
- **Clasificaciones por grupo** (`/grupos/[id]/estadisticas`): Pichichi, Asistencias, Golazos, Zamora (menos goles encajados por partido en portería), Paradones, MVP, Mejor nota media y Fijos (más partidos). Zamora y nota media piden un mínimo de 3 partidos. Las consultas aceptan un rango de fechas (`playerTotals`), así que una «temporada» es solo un filtro por fecha.
- El perfil muestra «Tus números» (en todos tus grupos) e Inicio recuerda valorar el último partido jugado (7 días).
- Las notas ajustan el nivel desde la fase 2c (abajo).

## Marcador, goleadores y perfil de juego

- **Marcador con goleadores** (issue #4): los partidos con acta muestran quién marcó en cada equipo, con `×N` si marcó varios y los goles en propia en el equipo contrario («p.p. Javi V.»). Sale de los contadores de `match_players` (sin minutos) en la ficha del partido, en «Últimos partidos» del grupo y en «Jugados» de `/partidos` (`src/lib/domain/scoreboard.ts`).
- **Imagen para compartir:** «Compartir resultado» genera un PNG (`/partidos/[id]/imagen`, solo miembros del grupo) y lo comparte como archivo (WhatsApp…) o lo descarga en escritorio. No hay ninguna URL pública con los datos del partido.
- **Perfil de juego** (issue #5): al valorar, se pueden votar seis habilidades estilo PES (Ataque, Técnica, Resistencia, Defensa, Potencia, Velocidad) de **1 a 5**, opcionales y con las mismas reglas que las notas (48 h, miembros del grupo, nunca a uno mismo). Se guardan en `player_skill_votes`.
  - El radar (perfil y estadísticas del grupo) muestra la media de los votos de los **últimos 10 partidos** con votos de cada jugador, en todos sus grupos, en escala 20–100 (voto × 20).
  - **Estimación inicial:** hasta que haya votos, se estima con la autoevaluación (físico → Resistencia/Velocidad/Potencia, técnica → Técnica/Ataque, táctica → Defensa, más un pequeño ajuste por posición), entre 1.5 y 4.5. Pesa como **2 votos** por habilidad y se va diluyendo con los votos reales. Sin autoevaluación, cada habilidad necesita 3 votos.
  - **No cambian el nivel.** Corregir un acta mantiene los votos, salvo los de quien sale de la alineación (`src/lib/domain/skills.ts`).

## Ubicaciones y mapas

- **Sugerencias al escribir** la base de un grupo o el lugar de un partido (desde 3 letras): vienen de [Photon](https://photon.komoot.io) (Komoot, datos de OpenStreetMap) a través de nuestro servidor (`/api/geo/buscar`, solo con sesión iniciada), así que la IP de los jugadores no llega a terceros. Se priorizan los sitios cerca de la base del grupo, o de España si aún no hay base.
- **Si Photon no responde** (es una instancia pública y gratuita que a veces va muy lenta o se cae), el campo lo dice en vez de «Sin sugerencias» y ofrece «Buscar «…»»: una búsqueda explícita con Nominatim (permitida por su política, a diferencia de buscar mientras se escribe), con la misma forma de resultados.
- **Elegir una sugerencia** guarda su punto exacto. También se puede **marcar en el mapa** (tocar o arrastrar el pin): se propone un nombre para ese punto (`/api/geo/reverse`), pero se puede llamar como se quiera («Campo del cole»). Si se escribe texto libre sin elegir nada, al guardar se busca con Nominatim como antes (con caché en `geocode_cache`).
- **Mapas** con [MapLibre](https://maplibre.org) y teselas de [OpenFreeMap](https://openfreemap.org) (gratis, sin clave): estilo Liberty en el tema claro y Dark en los oscuros. Se ven en el formulario, en la ficha del grupo y junto a «Cómo llegar» en el partido. Las teselas se piden desde el navegador; solo se carga MapLibre en las páginas que muestran un mapa.
- En un partido, dejar el lugar vacío (también al editar) vuelve a la base del grupo.

## Descubrir grupos (fase 3)

- **Buscador de grupos públicos** (`/grupos`): por nombre o zona, **cerca de mí** (ubicación del navegador) o de una **zona elegida** (sugerencias de Photon), con radio de 5, 10, 25 o 50 km, y por **rango de nivel** (nivel medio calculado del grupo). Con una ubicación, los resultados salen por distancia («a 3,2 km»), con PostGIS (`ST_DWithin` + `<->` sobre el índice GIST de `groups.base_location`).
- **Orden de la lista:** más cerca (solo con ubicación, y por defecto entonces), más miembros (por defecto sin ubicación), nivel de más a menos o de menos a más, y nombre (`?orden=`). Cambiar de ubicación vuelve al orden por defecto.
- **Privado o público de un vistazo:** candado para los privados y globo para los públicos, en «Mis grupos», en la ficha del grupo y al elegir la visibilidad.
- **Privacidad:** la ubicación del jugador se redondea en el navegador a 2 decimales (≈1 km) antes de ir a la URL y nunca se guarda.
- **Vista de mapa:** un pin por grupo, el punto de búsqueda y la tarjeta del grupo que toques. Los grupos sin base en el mapa solo salen en la lista.
- Los filtros viven en la URL (`?lat&lng&zona&km&nivel&vista`), así que «atrás» y los enlaces compartidos los conservan (`src/lib/domain/discovery.ts`).
- **Página pública del grupo** (`/g/[id]`, sin iniciar sesión): nombre, descripción, base con mapa, nivel medio, número de miembros y próximos partidos (hora, plazas y precio), **sin nombres de nadie**. Sin cuenta, «Únete a Futgrup para jugar» lleva al registro y vuelve al grupo (`?next=`); con cuenta, «Unirme al grupo». Los grupos privados dan 404, y a los miembros se les lleva a `/grupos/[id]` (que a su vez manda a los no miembros a la página pública).
- **Compartir grupo:** en los grupos públicos, el botón de compartir de la cabecera envía el enlace `/g/[id]`; WhatsApp y compañía muestran una vista previa con nombre, base, nivel y miembros (`opengraph-image.tsx`). `metadataBase` usa la URL pública de la app para que esas imágenes apunten al dominio correcto.

## App instalable (fase 4)

- **Se instala como una app** desde el navegador: manifiesto (`src/app/manifest.ts`, abre en `/inicio`, pantalla completa, fondo oscuro), iconos con el logo y un service worker (`public/sw.js`) que solo muestra notificaciones push y abre la página al tocarlas. **No guarda páginas sin conexión** a propósito: todo es por usuario y debe verse al día.
- **Aviso «Instala Futgrup»** en Inicio: en Chrome/Android, botón «Instalar»; en iPhone/iPad, los pasos de Safari (Compartir → Añadir a pantalla de inicio), porque allí las notificaciones solo funcionan con la app instalada. No sale si ya está instalada, y «Ahora no» lo oculta 30 días en ese dispositivo.
- **Notificaciones push** (solo jugadores; sin emails nuevos para ellos): en el perfil, «Notificaciones» las activa en cada dispositivo (pide permiso al navegador), envía una prueba y tiene un interruptor por aviso: recordatorio del partido, cierre de inscripción, plaza desde la lista de espera, nuevo partido en tu grupo y pago pendiente. Los interruptores valen para todos tus dispositivos; si falta uno, está activado. Al cerrar sesión, ese dispositivo deja de recibir avisos (por si el móvil es compartido).
- **Cuándo llegan:**
  - **Nuevo partido en tu grupo:** al convocarlo, a todos los miembros menos quien lo convoca.
  - **Plaza desde la lista de espera:** en cuanto alguien se borra y subes.
  - **Recordatorio:** en las 3 horas antes del partido, a los apuntados.
  - **Cierre de inscripción:** en las 6 horas antes del cierre, a los miembros que no han respondido, si quedan plazas, y nunca en la primera hora tras convocarlo.
  - **Pago pendiente:** desde las 10:00 (Madrid) del día siguiente al partido, si aún debes tu parte, durante 3 días como mucho.
  Cada aviso programado se envía una sola vez (`notifications_sent`), aunque el cron se ejecute varias veces.
- **Avisos programados cada 15 minutos con GitHub Actions** (`.github/workflows/cron.yml`), porque Vercel Hobby solo permite un cron al día: llama a `/api/cron/cerrar-partidos` (así los partidos también se cierran casi en su hora límite) y a `/api/cron/avisos`. Hay que configurar en el repo (Settings → Secrets and variables → Actions) el secreto `CRON_SECRET` (el mismo que en Vercel) y la variable `APP_URL` (`https://futgrup.com`). Solo funciona desde `main`, puede retrasarse unos minutos y GitHub lo pausa tras 60 días sin actividad en el repo; se puede lanzar a mano con «Run workflow». El cron diario de Vercel se mantiene como respaldo.
- **Añadir al calendario:** en los partidos por jugar, un menú con Google Calendar (enlace ya rellenado) y un archivo `.ics` para Apple Calendar, Outlook y el resto (`/partidos/[id]/calendario`, solo miembros). Lleva lugar, coordenadas, enlace al partido y un aviso una hora antes; volver a añadirlo actualiza el mismo evento.
- **Emails a la administración:** cuando alguien se registra o se crea un grupo, se avisa por email a las direcciones de `ADMIN_NOTIFY_EMAIL` (separadas por comas; sin ella, no se envía nada). Los jugadores no reciben emails nuevos: solo push.
- **Claves VAPID:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (ver `.env.example`). Sin ellas, los avisos solo se escriben en la consola del servidor, como los emails sin Resend. En producción hay que ponerlas en Vercel (Production y Preview) con un par distinto al de desarrollo.
- **Iconos:** se generan desde el logo con `pnpm exec tsx scripts/generate-icons.tsx` (`public/icons/`, `src/app/apple-icon.png`, `icon.svg` y `favicon.ico`).

## Las notas cuentan para el nivel (fase 2c)

Explicación completa con ejemplos (Elo + bonus, y cuándo se puede perder nivel aunque ganes): [docs/nivel.md](docs/nivel.md).

- Las notas se pueden poner hasta **48 h después de guardar el acta**. Después se cierran y cada jugador recibe un **bonus** aparte del Elo del resultado:
  `bonus = 0.08 × (su media − la media del partido)`, con un máximo de **±0.15** por partido.
- Solo cuentan las notas de **otros** jugadores (nadie puede ponerse nota a sí mismo), y hacen falta **3 o más** para tener bonus; la media del partido es la de los jugadores con bonus (mínimo 2).
- El cierre se hace al abrir la app (cierre perezoso) y en el cron diario (`closeDueRatings`). Cada cambio queda en `rating_history` con `source = 'ratings'` (`'match_result'` para el Elo, `'assessment'` para la autoevaluación).
- **Corregir un acta** deshace el Elo y el bonus de ese partido y **reabre las notas** otras 48 h.
- En el partido se ve el cambio total por jugador y el desglose «Notas +0.08»; el perfil muestra un punto por partido.

## Estructura

```
src/
  app/
    page.tsx              landing pública
    (auth)/               /entrar, /registro, /recuperar, /restablecer
    (auth)/invitacion/    aceptar invitaciones (pública)
    (onboarding)/         /bienvenida: autoevaluación de nivel
    (app)/                zona con sesión: /inicio, /grupos, /partidos, /perfil, /crear
    api/auth/[...all]/    Better Auth
    api/cron/             cierre de partidos vencidos
  components/ui/          shadcn/ui
  components/app/         piezas de Futgrup (tarjetas, avatares, indicador de nivel…)
  db/                     esquema Drizzle (PRD §9), cliente, seed
  lib/domain/             reglas puras con tests: dinero, nivel, partidos, horas (Europe/Madrid)
  lib/validation/         esquemas Zod compartidos cliente/servidor
  server/                 consultas, servicio de partidos, autorización, Server Actions, geocodificación
  proxy.ts                redirecciones optimistas según cookie de sesión
drizzle/                  migraciones SQL
```

- **Autorización:** `src/proxy.ts` solo mira si existe la cookie. La comprobación real se hace en servidor con `requireUser()` (`src/lib/session.ts`) en cada página y Server Action.
- **Temas:** variables de shadcn/ui bajo `[data-theme="dark|light|gamer"]` en `globals.css`, gestionadas con `next-themes`. Se guarda el tema por usuario (`users.theme`). Utilidades propias: `halo`, `halo-border`, `halo-pulse`, `font-display`.
- **Base de datos:** con una URL de Neon se usa `@neondatabase/serverless` (WebSockets, admite transacciones interactivas); con cualquier otro Postgres, `pg`. Así se puede migrar a un VPS sin tocar código (PRD §8).

## Despliegue (Vercel + Neon)

1. Importa el repo en Vercel (plan Hobby). No hace falta tocar comandos: Vercel ejecuta `pnpm vercel-build`, que aplica las migraciones (`drizzle-kit migrate`) y luego `next build`.
2. Instala la integración Neon ↔ Vercel y conéctala al proyecto de Neon: rellena `DATABASE_URL` / `DATABASE_URL_UNPOOLED` y crea una rama de Neon por cada preview, así cada preview migra su propia rama y producción migra `main`.
3. Variables en Vercel (Production y Preview): `BETTER_AUTH_SECRET` (distinto del local), `CRON_SECRET` (protege el cron) y `RESEND_API_KEY` + `EMAIL_FROM` (ver [Email](#email-resend); sin ellas, los emails solo aparecen en los logs de Vercel y nadie puede recuperar su contraseña ni entrar con magic link). Opcional: `NOMINATIM_USER_AGENT` (identificación ante OpenStreetMap, idealmente con una URL o email de contacto).
4. `BETTER_AUTH_URL`: sin ella, la URL se deduce de `VERCEL_PROJECT_PRODUCTION_URL` (producción) o `VERCEL_BRANCH_URL` / `VERCEL_URL` (previews). Producción usa el dominio propio, así que se define solo en Production: `BETTER_AUTH_URL=https://futgrup.com`.
5. Dominio: `futgrup.com` está registrado en Porkbun, que también gestiona el DNS. Los registros de Vercel (A en la raíz, CNAME en `www`) y los de Resend se añaden ahí, en el campo *Host* solo la parte anterior a `futgrup.com`.

### Email (Resend)

Los correos salen de `no-reply@mail.futgrup.com`: el subdominio `mail.futgrup.com` está verificado en Resend (región `eu-west-1`). El remitente de pruebas `onboarding@resend.dev` solo entrega al email de la cuenta de Resend, y un dominio `*.vercel.app` no se puede verificar.

Para rehacer la configuración (otro dominio, nueva cuenta de Resend):

1. En Resend → Domains, añade el subdominio de envío (`mail.futgrup.com`, región `eu-west-1`) y crea en el DNS de Porkbun los registros que indica (MX y TXT de SPF en `send.mail`, TXT de DKIM en `resend._domainkey.mail`). Añade también DMARC: TXT `_dmarc` = `v=DMARC1; p=none; rua=mailto:tu@email`.
2. En los ajustes del dominio, desactiva el seguimiento de clics y aperturas: los enlaces de acceso son de un solo uso y no deben pasar por un redirector.
3. Crea una API key con permiso «Sending access» limitada a ese dominio.
4. En Vercel: `RESEND_API_KEY` y `EMAIL_FROM="Futgrup <no-reply@mail.futgrup.com>"`, y vuelve a desplegar (las variables solo se aplican a despliegues nuevos).
5. Comprueba en producción: `/recuperar` con tu email → llega el correo → nueva contraseña → entrar. En Resend → Emails debe aparecer como «Delivered».
