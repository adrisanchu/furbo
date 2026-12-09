"use client";

import { Check, MapPinned } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useController, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { LocationMap } from "@/components/app/location-map";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldTitle } from "@/components/ui/field";
import type { LngLat } from "@/db/geography";
import type { Place } from "@/lib/domain/geo";
import { PlaceCombobox } from "./place-combobox";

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

  const [pinned, setPinned] = useState(false);
  const [picking, setPicking] = useState(false);
  const [suggestion, setSuggestion] = useState<Place | null>(null);

  function type(next: string) {
    setLabel(next);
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
      <PlaceCombobox
        name={inputName}
        inputRef={inputRef}
        value={value}
        onValueChange={type}
        onPick={pick}
        onBlur={onBlur}
        label={label}
        placeholder={placeholder}
        near={near}
        invalid={fieldState.invalid}
        emptyText="Sin sugerencias. Puedes dejarlo así o marcarlo en el mapa."
      />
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
