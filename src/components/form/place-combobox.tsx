"use client";

import { Command as CommandPrimitive } from "cmdk";
import { MapPin, Search } from "lucide-react";
import { useEffect, useState, type Ref } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import type { LngLat } from "@/db/geography";
import type { Place } from "@/lib/domain/geo";

const MIN_QUERY = 3;
const DEBOUNCE_MS = 300;

type Results = {
  query: string;
  places: Place[];
  /** The provider didn't answer (as opposed to answering with nothing). */
  unavailable?: boolean;
  /** Came from the explicit search button. */
  exact?: boolean;
};

async function fetchPlaces(params: URLSearchParams, signal?: AbortSignal) {
  const res = await fetch(`/api/geo/buscar?${params}`, { signal });
  if (res.status === 503 || res.status >= 500) return { places: [], unavailable: true };
  const body = res.ok ? ((await res.json()) as { places: Place[] }) : { places: [] };
  return { places: body.places };
}

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  onPick: (place: Place) => void;
  /** Accessible name (cmdk renders its own hidden <label>). */
  label: string;
  placeholder?: string;
  /** Biases suggestions towards this point. */
  near?: LngLat | null;
  emptyText?: string;
  invalid?: boolean;
  name?: string;
  inputRef?: Ref<HTMLInputElement>;
  onBlur?: () => void;
  autoFocus?: boolean;
};

/**
 * Text input with place suggestions (Photon via `/api/geo/buscar`, from 3
 * letters, debounced). Suggestions only open while the user types; picking
 * one hands it to `onPick` and closes the list.
 */
export function PlaceCombobox({
  value,
  onValueChange,
  onPick,
  label,
  placeholder,
  near,
  emptyText = "Sin sugerencias.",
  invalid,
  name,
  inputRef,
  onBlur,
  autoFocus,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [focused, setFocused] = useState(false);
  const [exactPending, setExactPending] = useState(false);

  const trimmed = query.trim();
  const searching = trimmed.length >= MIN_QUERY;
  const current = searching && results?.query === trimmed ? results : null;
  const places = current?.places ?? [];
  const loading = (searching && !current) || exactPending;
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
        setResults({ query: trimmed, ...(await fetchPlaces(params, controller.signal)) });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setResults({ query: trimmed, places: [], unavailable: true });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, nearLng, nearLat]);

  /** Photon is down: one explicit search, answered by Nominatim. */
  async function searchExact() {
    const q = trimmed;
    setExactPending(true);
    try {
      const found = await fetchPlaces(new URLSearchParams({ q, modo: "exacto" }));
      setResults({ query: q, ...found, exact: true });
    } catch {
      setResults({ query: q, places: [], unavailable: true, exact: true });
    } finally {
      setExactPending(false);
    }
  }

  return (
    <Command shouldFilter={false} label={label} className="relative overflow-visible rounded-none! bg-transparent p-0">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <CommandPrimitive.Input
          name={name}
          ref={inputRef}
          value={value}
          autoFocus={autoFocus}
          onValueChange={(next) => {
            setQuery(next);
            onValueChange(next);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
          }}
          placeholder={placeholder}
          aria-invalid={invalid}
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
          {!loading && current?.unavailable ? (
            current.exact ? (
              <p className="px-3 py-3 text-[13px] text-muted-foreground">
                El buscador de lugares no responde ahora mismo. Inténtalo en un momento.
              </p>
            ) : (
              <>
                <p className="px-3 pt-2.5 pb-1 text-[13px] text-muted-foreground">
                  Las sugerencias no responden ahora mismo.
                </p>
                <CommandItem value="__exact" onSelect={searchExact} className="gap-2.5 rounded-lg px-2.5 py-2 text-[15px]">
                  <Search aria-hidden="true" className="text-muted-foreground" />
                  Buscar «{trimmed}»
                </CommandItem>
              </>
            )
          ) : (
            !loading && (
              <CommandEmpty className="px-3 py-3 text-left text-[13px] text-muted-foreground">{emptyText}</CommandEmpty>
            )
          )}
          {places.map((place) => (
            <CommandItem
              key={place.id}
              value={place.id}
              onSelect={() => {
                setQuery("");
                onPick(place);
              }}
              className="items-start gap-2.5 rounded-lg px-2.5 py-2"
            >
              <MapPin aria-hidden="true" className="mt-0.5 text-muted-foreground" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[15px] font-medium">{place.title}</span>
                {place.subtitle && <span className="truncate text-[13px] text-muted-foreground">{place.subtitle}</span>}
              </span>
            </CommandItem>
          ))}
          <p className="px-2.5 pt-1 pb-1.5 text-[11px] text-subtle">Datos © OpenStreetMap · {current?.exact ? "Nominatim" : "Photon"}</p>
        </CommandList>
      )}
    </Command>
  );
}
