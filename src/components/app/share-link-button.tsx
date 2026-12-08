"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Shares a link to one of our pages through the Web Share API (WhatsApp,
 * etc.), or copies it where sharing isn't available (desktop).
 */
export function ShareLinkButton({ path, title, text }: { path: string; title: string; text: string }) {
  async function share() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ url, title, text });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch (err) {
      // Closing the share sheet isn't an error.
      if ((err as Error).name !== "AbortError") toast.error("No hemos podido compartir el enlace.");
    }
  }

  return (
    <Button type="button" variant="outline" size="icon-lg" aria-label="Compartir grupo" onClick={share}>
      <Share2 />
    </Button>
  );
}
