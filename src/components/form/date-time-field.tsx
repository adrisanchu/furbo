"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { es } from "react-day-picker/locale";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { utcToZonedLocal } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  /** Days before this one ("YYYY-MM-DD") can't be picked. Defaults to today in Madrid. */
  minDate?: string;
};

const DEFAULT_TIME = "21:00";

/** "2026-12-11" → calendar Date at local midnight (calendar days carry no time zone). */
function toCalendarDate(day: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

function fromCalendarDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "jue 11 dic", plus the year when it isn't the current one. */
function formatDay(day: string, today: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(y!, m! - 1, d!)))
    .replace(",", "");
}

/**
 * Day (shadcn Calendar in a popover) + time, wired to react-hook-form. The value
 * stays a datetime-local string ("2026-12-11T21:00", Madrid wall time), so the
 * shared Zod schemas and `zonedLocalToUtc` work unchanged.
 */
export function DateTimeField<T extends FieldValues>({ control, name, label, minDate }: Props<T>) {
  const [open, setOpen] = useState(false);
  const today = utcToZonedLocal(new Date()).slice(0, 10);
  const id = name;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value = typeof field.value === "string" ? field.value : "";
        const [day = "", time = ""] = value.split("T");
        const set = (nextDay: string, nextTime: string) => field.onChange(`${nextDay}T${nextTime}`);

        return (
          <Field data-invalid={fieldState.invalid} className="gap-2">
            <FieldLabel htmlFor={id} className="text-[13px] font-semibold text-muted-foreground">
              {label}
            </FieldLabel>
            <div className="flex gap-2">
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    id={id}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    data-invalid={fieldState.invalid || undefined}
                    className={cn(
                      "flex h-[52px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-input bg-card px-3.5 text-left text-[15px] outline-none",
                      "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                      "data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20",
                    )}
                  >
                    <CalendarDays aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
                    <span className={cn("truncate", !day && "text-subtle")}>
                      {day ? formatDay(day, today) : "Elige el día"}
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto rounded-2xl p-2">
                  <Calendar
                    mode="single"
                    locale={es}
                    weekStartsOn={1}
                    selected={toCalendarDate(day)}
                    defaultMonth={toCalendarDate(day)}
                    disabled={{ before: toCalendarDate(minDate ?? today)! }}
                    onSelect={(date) => {
                      if (!date) return;
                      set(fromCalendarDate(date), time || DEFAULT_TIME);
                      setOpen(false);
                    }}
                    className="[--cell-size:--spacing(10)]"
                  />
                </PopoverContent>
              </Popover>
              <Input
                type="time"
                step={900}
                aria-label={`${label}: hora`}
                value={time}
                onChange={(e) => set(day, e.target.value)}
                onBlur={field.onBlur}
                aria-invalid={fieldState.invalid}
                className="h-[52px] w-[92px] flex-none rounded-xl bg-card px-3 text-[15px] [color-scheme:inherit] md:text-[15px] dark:bg-card [&::-webkit-calendar-picker-indicator]:hidden"
              />
            </div>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        );
      }}
    />
  );
}
