"use client";

import { Bell, BellOff, BellRing, Send, Smartphone } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  currentSubscription,
  pushSupport,
  subscribeThisDevice,
  unsubscribeThisDevice,
} from "@/components/app/push-device";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  isNotificationEnabled,
  NOTIFICATION_KINDS,
  NOTIFICATION_LABEL,
  type NotificationKind,
  type NotificationPrefs,
} from "@/lib/domain/notifications";
import {
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
  updateNotificationPrefs,
} from "@/server/actions/notifications";

type Props = {
  /** Null when the server has no VAPID keys (local dev without them). */
  vapidPublicKey: string | null;
  prefs: NotificationPrefs;
  /** Devices where this player has notifications on (all browsers). */
  deviceCount: number;
};

type DeviceState = "loading" | "on" | "off" | "denied";

function DeviceStatus({ vapidPublicKey, deviceCount }: Omit<Props, "prefs">) {
  // Client only (see the export below), so reading the browser here is safe.
  const [support] = useState(pushSupport);
  const [state, setState] = useState<DeviceState>(() =>
    support === "supported" && Notification.permission === "denied" ? "denied" : "loading",
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (support !== "supported" || !vapidPublicKey) return;
    let cancelled = false;
    currentSubscription()
      .then(async (sub) => {
        if (cancelled) return;
        if (!sub) return void setState(Notification.permission === "denied" ? "denied" : "off");
        setState("on");
        // Re-link it to whoever is signed in now (a shared phone, or a server that forgot it).
        await savePushSubscription(sub.toJSON(), navigator.userAgent);
      })
      .catch(() => !cancelled && setState("off"));
    return () => {
      cancelled = true;
    };
  }, [support, vapidPublicKey]);

  async function enable() {
    if (!vapidPublicKey) return;
    setBusy(true);
    try {
      const sub = await subscribeThisDevice(vapidPublicKey);
      if (!sub) {
        if (Notification.permission === "denied") setState("denied");
        else toast("No has dado permiso para las notificaciones.");
        return;
      }
      const result = await savePushSubscription(sub.toJSON(), navigator.userAgent);
      if (!result.ok) return void toast.error(result.error);
      setState("on");
      toast.success("Notificaciones activadas en este dispositivo");
    } catch (err) {
      console.error("[push] subscribe failed:", err);
      toast.error("No hemos podido activar las notificaciones.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const endpoint = await unsubscribeThisDevice();
      if (endpoint) await removePushSubscription(endpoint);
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const result = await sendTestPush();
    setBusy(false);
    if (!result.ok) return void toast.error(result.error);
    toast.success(
      result.data.sent
        ? "Enviada. Debería llegarte en unos segundos."
        : "Enviada en modo desarrollo: el servidor no tiene claves de push, mira la consola.",
    );
  }

  const others = Math.max(0, deviceCount - (state === "on" ? 1 : 0));
  const elsewhere = others ? ` También están activadas en ${others === 1 ? "otro dispositivo" : `${others} dispositivos más`}.` : "";

  let icon: ReactNode = <Bell aria-hidden="true" className="size-[22px]" />;
  let title: string;
  let hint: string;
  let action: ReactNode = null;
  if (support === "needs-install") {
    icon = <Smartphone aria-hidden="true" className="size-[22px]" />;
    title = "Instala Futgrup para recibir avisos";
    hint =
      "En iPhone y iPad las notificaciones solo funcionan con la app en la pantalla de inicio: en Safari, Compartir → Añadir a pantalla de inicio.";
  } else if (support === "unsupported") {
    icon = <BellOff aria-hidden="true" className="size-[22px]" />;
    title = "Este navegador no permite notificaciones";
    hint = "Prueba con Chrome, Edge, Firefox o Safari actualizados.";
  } else if (!vapidPublicKey) {
    icon = <BellOff aria-hidden="true" className="size-[22px]" />;
    title = "Notificaciones no disponibles";
    hint = "El servidor aún no tiene configuradas las claves de notificaciones.";
  } else if (state === "denied") {
    icon = <BellOff aria-hidden="true" className="size-[22px]" />;
    title = "Bloqueadas en este navegador";
    hint = "Permite las notificaciones de Futgrup en los ajustes del navegador y vuelve a esta página.";
  } else if (state === "on") {
    icon = <BellRing aria-hidden="true" className="size-[22px]" />;
    title = "Activadas en este dispositivo";
    hint = `Te avisaremos aquí de tus partidos.${elsewhere}`;
    action = (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={test}>
          {busy ? <Spinner /> : <Send aria-hidden="true" />}
          Enviar prueba
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={disable}>
          Desactivar
        </Button>
      </div>
    );
  } else {
    title = state === "loading" ? "Comprobando…" : "Desactivadas en este dispositivo";
    hint = `Actívalas para recibir avisos de tus partidos.${elsewhere}`;
    action = (
      <Button size="sm" className="self-start" disabled={busy || state === "loading"} onClick={enable}>
        {busy ? <Spinner /> : <Bell aria-hidden="true" />}
        Activar en este dispositivo
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-muted text-muted-foreground">
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[15px] font-semibold">{title}</span>
          <span className="text-[13px] leading-relaxed text-muted-foreground">{hint}</span>
        </div>
      </div>
      {action}
    </div>
  );
}

/** Reads the browser (permission, subscription), so it only renders on the client. */
const DeviceStatusClient = dynamic(() => Promise.resolve(DeviceStatus), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="h-[124px] animate-pulse rounded-2xl border bg-card" />,
});

/** "Notificaciones" in the profile (PRD §10 fase 4): this device, plus which events to get. */
export function NotificationSettings({ vapidPublicKey, prefs: initialPrefs, deviceCount }: Props) {
  const [prefs, setPrefs] = useState(initialPrefs);

  async function toggle(kind: NotificationKind, on: boolean) {
    const previous = prefs;
    const next = { ...prefs, [kind]: on };
    setPrefs(next);
    const result = await updateNotificationPrefs(next);
    if (!result.ok) {
      setPrefs(previous);
      toast.error(result.error);
    }
  }

  return (
    <section aria-labelledby="notificaciones" className="flex flex-col gap-3">
      <h2 id="notificaciones" className="text-lg font-bold">
        Notificaciones
      </h2>
      <DeviceStatusClient vapidPublicKey={vapidPublicKey} deviceCount={deviceCount} />
      <ul className="flex flex-col divide-y rounded-2xl border bg-card">
        {NOTIFICATION_KINDS.map((kind) => {
          const id = `aviso-${kind}`;
          return (
            <li key={kind} className="flex items-center gap-3 px-4 py-3.5">
              <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
                <span className="text-[15px] font-medium">{NOTIFICATION_LABEL[kind].title}</span>
                <span className="text-[13px] text-muted-foreground">{NOTIFICATION_LABEL[kind].hint}</span>
              </label>
              <Switch
                id={id}
                checked={isNotificationEnabled(prefs, kind)}
                onCheckedChange={(on) => toggle(kind, on)}
              />
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-muted-foreground">Estos avisos valen para todos tus dispositivos.</p>
    </section>
  );
}
