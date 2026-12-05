"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

/** Chooses whose skills radar to show; the page reads `?jugador=`. */
export function PlayerPicker({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      <Select
        value={value}
        onValueChange={(next) =>
          startTransition(() => router.replace(`${pathname}?jugador=${next}`, { scroll: false }))
        }
      >
        <SelectTrigger
          aria-label="Jugador"
          className="w-full rounded-xl bg-card px-3.5 text-[15px] data-[size=default]:h-11 dark:bg-card"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending && <Spinner className="flex-none" />}
    </div>
  );
}
