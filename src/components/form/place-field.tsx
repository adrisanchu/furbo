"use client";

import { Command as CommandPrimitive } from "cmdk";
import { Check, MapPin, MapPinned, Search } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useController, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { LocationMap } from "@/components/app/location-map";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { Field, FieldDescription, FieldError, FieldTitle } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { LngLat } from "@/db/geography";
import type { Place } from "@/lib/domain/geo";

const MIN_QUERY = 3;
const DEBOUNCE_MS = 300;

type Props<T extends FieldValues> = {
  control: Control<T>;
  /** The place label (string). */
  name: FieldPath<T>;
  /** Its point (`LngLat | null`): set by a suggestion or the map, null = geocode the label on save. */
  pointName: FieldPath<T>;
  label: string;
  placeholder?: string;
  description?: ReactNode;
  /** Biases suggestions and centres the map, e.g. the group base for a match. */
  near?: LngLat | null;
  /** Shown on the map while the label is empty (a match played at the group base). */
  fallbackPoint?: LngLat | null;
};

/**
 * Place input with suggestions (Photon via `/api/geo/buscar`) and a map to
 * check or adjust the point. Free text is still allowed: without a point the
 * action geocodes the label. Typing drops a suggested point but keeps one
 * placed by hand on the map, so a pin can get any name ("Campo del cole").
 */
export function PlaceField<T extends FieldValues>({
  control,
  name,
  pointName,
  label,
  placeholder,
  description,
  near,
  fallbackPoint,
}: Props<T>) {
  const {
    field: { value: rawValue, onChange: setLabel, onBlur, name: inputName, ref: inputRef },
    fieldState,
  } = useController({ control, name });
  const {
    field: { value: rawPoint, onChange: setPoint },
  } = useController({ control, name: pointName });
  const value = (rawValue as string | undefined) ?? "";
  const point = rawPoint as LngLat | null;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; places: Place[] } | null>(null);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [picking, setPicking] = useState(false);
  const [suggestion, setSuggestion] = useState<Place | null>(null);

  const trimmed = query.trim();
  const searching = trimmed.length >= MIN_QUERY;
  const places = searching && results?.query === trimmed ? results.places : [];
  const loading = searching && results?.query !== trimmed;
  const open = focused && searching;

  const nearLng = near?.lng;
  const nearLat = near?.lat;
  useEffect(() => {
    if (trimmed.length < MIN_QUERY) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: trimmed });
      if (nearLng != null && nearLat != null) {
        params.set("lng", String(nearLng));
        params.set("lat", String(nearLat));
      }
      try {
        const res = await fetch(`/api/geo/buscar?${params}`, { signal: controller.signal });
        const body = res.ok ? ((await res.json()) as { places: Place[] }) : { places: [] };
        setResults({ query: trimmed, places: body.places });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setResults({ query: trimmed, places: [] });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, nearLng, nearLat]);

  function type(next: string) {
    setLabel(next);
    setQuery(next);
    setSuggestion(null);
    // An empty label means "no place" (or the group base): forget any point.
    if (!next.trim()) {
      setPoint(null);
      setPinned(false);
    } else if (!pinned && point) {
      setPoint(null);
    }
  }

  function pick(place: Place) {
    setLabel(place.label);
    setPoint({ lng: place.lng, lat: place.lat });
    setPinned(false);
    setSuggestion(null);
    setQuery("");
  }

  async function pickOnMap(next: LngLat) {
    setPoint(next);
    setPinned(true);
    setSuggestion(null);
    try {
      const params = new URLSearchParams({ lng: String(next.lng), lat: String(next.lat) });
      const res = await fetch(`/api/geo/reverse?${params}`);
      const { place } = res.ok ? ((await res.json()) as { place: Place | null }) : { place: null };
      if (!place) return;
      if (!value.trim()) setLabel(place.label);
      else if (place.label !== value) setSuggestion(place);
    } catch {
      // The pin is kept anyway; naming it is just a convenience.
    }
  }

  const shownPoint = point ?? (value.trim() ? null : (fallbackPoint ?? null));

  return (
    <div className="flex flex-col gap-2">
    <Field data-invalid={fieldState.invalid} className="gap-2">
      {/* cmdk labels the input itself (hidden <label> from `label`), so this one is visual only. */}
      <FieldTitle aria-hidden="true" className="text-[13px] font-semibold text-muted-foreground">
        {label}
      </FieldTitle>
      <Command
        shouldFilter={false}
        label={label}
        className="relative overflow-visible rounded-none! bg-transparent p-0"
      >
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <CommandPrimitive.Input
            name={inputName}
            ref={inputRef}
            value={value}
            onValueChange={type}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onBlur();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder={placeholder}
            aria-invalid={fieldState.invalid}
            className="h-[52px] w-full min-w-0 rounded-xl border border-input bg-card pr-10 pl-10 text-[15px] outline-none placeholder:text-subtle focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-card"
          />
          {loading && open && <Spinner className="absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-foreground" />}
        </div>
        {open && (
          <CommandList
            // Keep focus in the input so a tap on a suggestion isn't lost to blur.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-80 rounded-xl border bg-popover p-1 shadow-lg"
          >
            {!loading && (
              <CommandEmpty className="px-3 py-3 text-left text-[13px] text-muted-foreground">
                Sin sugerencias. Puedes dejarlo así o marcarlo en el mapa.
              </CommandEmpty>
            )}
            {places.map((place) => (
              <CommandItem
                key={place.id}
                value={place.id}
                onSelect={() => pick(place)}
                className="items-start gap-2.5 rounded-lg px-2.5 py-2"
              >
                <MapPin aria-hidden="true" className="mt-0.5 text-muted-foreground" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-medium">{place.title}</span>
                  {place.subtitle && (
                    <span className="truncate text-[13px] text-muted-foreground">{place.subtitle}</span>
                  )}
                </span>
              </CommandItem>
            ))}
            <p className="px-2.5 pt-1 pb-1.5 text-[11px] text-subtle">Datos © OpenStreetMap · Photon</p>
          </CommandList>
        )}
      </Command>
      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
      {description && <FieldDescription className="text-[13px]">{description}</FieldDescription>}
    </Field>

      {picking ? (
        <div className="flex flex-col gap-2">
          <LocationMap
            mode="picker"
            point={shownPoint}
            center={near ?? fallbackPoint}
            onPick={pickOnMap}
            label={`Mapa para elegir: ${label}`}
            className="h-64"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-muted-foreground">Toca el mapa o arrastra el pin.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setPicking(false)}>
              <Check aria-hidden="true" />
              Listo
            </Button>
          </div>
        </div>
      ) : shownPoint ? (
        <div className="flex flex-col gap-2">
          <LocationMap mode="preview" point={shownPoint} label={`Mapa: ${value || placeholder || label}`} className="h-36" />
          <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPicking(true)}>
            <MapPinned aria-hidden="true" />
            Ajustar en el mapa
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPicking(true)}>
          <MapPinned aria-hidden="true" />
          Marcar en el mapa
        </Button>
      )}

      {suggestion && (
        <div className="flex items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1 text-muted-foreground">
            ¿Es <span className="font-medium text-foreground">{suggestion.label}</span>?
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLabel(suggestion.label);
              setSuggestion(null);
            }}
          >
            Usar nombre
          </Button>
        </div>
      )}
    </div>
  );
}
