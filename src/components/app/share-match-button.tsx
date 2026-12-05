"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Shares the result image (issue #4) as a file through the Web Share API
 * (WhatsApp, etc.), or downloads it where files can't be shared (desktop).
 */
export function ShareMatchButton({ matchId, text }: { matchId: string; text: string }) {
  const [pending, setPending] = useState(false);

  async function share() {
    setPending(true);
    try {
      const res = await fetch(`/partidos/${matchId}/imagen`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const file = new File([await res.blob()], "futgrup-resultado.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      // Closing the share sheet isn't an error.
      if ((err as Error).name !== "AbortError") toast.error("No hemos podido preparar la imagen.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="lg" onClick={share} disabled={pending}>
      {pending ? <Spinner /> : <Share2 aria-hidden="true" />}
      Compartir resultado
    </Button>
  );
}
