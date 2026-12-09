import { Globe, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export const VISIBILITY_LABEL = { public: "Público", private: "Privado" } as const;

/**
 * Group visibility at a glance: a padlock for private groups (invitation
 * only), a globe for public ones (anyone can find and join them). Carries
 * its own accessible name unless `decorative` (when the text is next to it).
 */
export function VisibilityIcon({
  visibility,
  decorative = false,
  className,
}: {
  visibility: "public" | "private";
  decorative?: boolean;
  className?: string;
}) {
  const Icon = visibility === "private" ? Lock : Globe;
  return (
    <>
      <Icon aria-hidden="true" className={cn("size-3.5 flex-none", className)} />
      {!decorative && <span className="sr-only">{`Grupo ${VISIBILITY_LABEL[visibility].toLowerCase()}`}</span>}
    </>
  );
}
