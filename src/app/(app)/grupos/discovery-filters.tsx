"use client";

import { ArrowDownUp, Crosshair, List, Map as MapIcon, MapPin, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { PlaceCombobox } from "@/components/form/place-combobox";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import {
  availableSorts,
  defaultSort,
  discoverySearch,
  isFullLevelRange,
  RADIUS_KM,
  roundPoint,
  SORT_LABEL,
  type DiscoveryFilters as Filters,
  type DiscoverySort,
} from "@/lib/domain/discovery";
import { formatLevel, MAX_RATING, MIN_RATING } from "@/lib/domain/level";
import { cn } from "@/lib/utils";

const chip =
  "flex h-9 items-center gap-1.5 rounded-full border bg-card px-3 text-[13px] font-semibold transition-colors hover:border-subtle aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-accent-foreground gamer:aria-pressed:text-primary";

/**
 * Filters for the public group search. Everything lives in the URL (see
 * `discoverySearch`); the player's location is rounded to ~1 km in the
 * browser before it leaves it, and never stored.
 */
export function DiscoveryFilters({ filters, count }: { filters: Filters; count: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [locating, setLocating] = useState(false);
  const [choosingZone, setChoosingZone] = useState(false);
  const [zoneText, setZoneText] = useState("");
  const [level, setLevel] = useState(filters.level);
  const [q, setQ] = useState(filters.q);

  function go(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    // A new search centre (or none) brings back that search's natural order.
    if ("near" in patch && !("sort" in patch)) next.sort = defaultSort(next.near);
    startTransition(() => {
      router.replace(`${pathname}${discoverySearch(next)}`, { scroll: false });
    });
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      toast.error("Tu navegador no permite usar la ubicación. Elige una zona.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        go({ near: roundPoint({ lng: coords.longitude, lat: coords.latitude }), zone: null });
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? "Sin permiso para usar tu ubicación. Puedes elegir una zona."
            : "No hemos podido saber dónde estás. Prueba a elegir una zona.",
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }

  const levelLabel = isFullLevelRange(level) ? "Cualquier nivel" : `Nivel ${formatLevel(level[0])}–${formatLevel(level[1])}`;

  return (
    <div className="flex flex-col gap-3">
      <form
        role="search"
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: q.trim() });
        }}
      >
        <label htmlFor="buscar" className="sr-only">
          Buscar grupos
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="buscar"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nombre, campo o barrio"
          className="h-[52px] w-full rounded-xl border bg-card pr-3.5 pl-11 text-[15px] outline-none placeholder:text-subtle focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </form>

      {choosingZone ? (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <PlaceCombobox
              autoFocus
              value={zoneText}
              onValueChange={setZoneText}
              onPick={(place) => {
                setChoosingZone(false);
                setZoneText("");
                go({ near: roundPoint(place), zone: place.title });
              }}
              label="Zona donde buscar"
              placeholder="Ciudad, barrio o dirección"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Cancelar"
            className="mt-1"
            onClick={() => setChoosingZone(false)}
          >
            <X />
          </Button>
        </div>
      ) : filters.near ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-primary bg-primary/10 pr-1 pl-3 text-[13px] font-semibold text-accent-foreground gamer:text-primary">
            <MapPin aria-hidden="true" className="size-4 flex-none" />
            <span className="truncate">{filters.zone ? `Cerca de ${filters.zone}` : "Cerca de ti"}</span>
            <button
              type="button"
              aria-label="Quitar ubicación"
              className="flex size-7 flex-none items-center justify-center rounded-full hover:bg-primary/15"
              onClick={() => go({ near: null, zone: null })}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </span>
          <button type="button" className={chip} onClick={() => setChoosingZone(true)}>
            Cambiar zona
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="lg" disabled={locating} onClick={locate}>
            {locating ? <Spinner /> : <Crosshair aria-hidden="true" />}
            Cerca de mí
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={() => setChoosingZone(true)}>
            <MapPin aria-hidden="true" />
            Elegir zona
          </Button>
        </div>
      )}

      {filters.near && (
        <div role="group" aria-label="Distancia máxima" className="flex flex-wrap gap-2">
          {RADIUS_KM.map((km) => (
            <button key={km} type="button" aria-pressed={filters.km === km} className={chip} onClick={() => go({ km })}>
              {km} km
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2.5 rounded-xl border bg-card px-3.5 py-3">
        <div className="flex items-center justify-between text-[13px]">
          <span id="nivel-label" className="font-semibold text-muted-foreground">
            Nivel del grupo
          </span>
          <span className="font-semibold">{levelLabel}</span>
        </div>
        <Slider
          aria-labelledby="nivel-label"
          thumbLabels={["Nivel mínimo", "Nivel máximo"]}
          min={MIN_RATING}
          max={MAX_RATING}
          step={1}
          minStepsBetweenThumbs={0}
          value={level}
          onValueChange={(v) => setLevel([v[0]!, v[1]!])}
          onValueCommit={(v) => go({ level: [v[0]!, v[1]!] })}
          className="py-2 [&_[data-slot=slider-thumb]]:size-5"
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[12px] text-muted-foreground">
          {!filters.near
            ? "Busca cerca de ti o elige una zona para ordenar por distancia."
            : filters.zone
              ? "Las distancias se miden desde la zona elegida."
              : "Tu ubicación solo se usa para esta búsqueda y no se guarda."}
        </p>
        <div role="group" aria-label="Vista" className="flex flex-none items-center gap-1">
          {pending && <Spinner className="mr-1 text-muted-foreground" />}
          <button
            type="button"
            aria-pressed={filters.view === "lista"}
            className={cn(chip, "px-2.5")}
            onClick={() => go({ view: "lista" })}
          >
            <List aria-hidden="true" className="size-4" />
            Lista
          </button>
          <button
            type="button"
            aria-pressed={filters.view === "mapa"}
            className={cn(chip, "px-2.5")}
            onClick={() => go({ view: "mapa" })}
          >
            <MapIcon aria-hidden="true" className="size-4" />
            Mapa
          </button>
        </div>
      </div>

      {filters.view === "lista" && count > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-muted-foreground">
            {count} {count === 1 ? "grupo" : "grupos"}
          </span>
          <div className="flex items-center gap-2">
            <span id="orden-label" className="text-[13px] text-muted-foreground">
              Ordenar
            </span>
            <Select value={filters.sort} onValueChange={(v) => go({ sort: v as DiscoverySort })}>
              <SelectTrigger
                aria-labelledby="orden-label"
                size="sm"
                className="h-9 rounded-full bg-card px-3 text-[13px] font-semibold dark:bg-card"
              >
                <ArrowDownUp aria-hidden="true" className="size-4 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {availableSorts(filters.near).map((sort) => (
                  <SelectItem key={sort} value={sort}>
                    {SORT_LABEL[sort]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}
