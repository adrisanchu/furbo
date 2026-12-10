"use client";

import { Share, SquarePlus, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { clearInstallEvent, getInstallEvent, onInstallEvent } from "./install-event";

const DISMISSED_KEY = "futgrup:install-dismissed";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac with touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function dismissedRecently() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return Number.isFinite(at) && Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

function InstallCard() {
  // Client only (see the export below), so reading the browser here is safe.
  const [mode, setMode] = useState<"android" | "ios" | null>(() => {
    if (isStandalone() || dismissedRecently()) return null;
    if (getInstallEvent()) return "android";
    return isIos() ? "ios" : null;
  });

  useEffect(() => {
    if (isStandalone() || dismissedRecently()) return;
    // The event may also arrive after this card mounted (or the app get installed).
    return onInstallEvent(() => setMode(getInstallEvent() ? "android" : null));
  }, []);

  function dismiss() {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Private mode: it will just show again next time.
    }
    setMode(null);
  }

  async function install() {
    const event = getInstallEvent();
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    clearInstallEvent();
    if (outcome === "accepted") setMode(null);
    else dismiss();
  }

  if (!mode) return null;

  return (
    <section aria-labelledby="instalar" className="relative flex gap-3.5 rounded-2xl border bg-card p-4 pr-11">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icon */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 flex-none rounded-xl" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="instalar" className="text-[15px] font-semibold">
            Instala Futgrup
          </h2>
          {mode === "android" ? (
            <p className="text-[13px] text-muted-foreground">
              Ábrela desde tu pantalla de inicio como una app, y recibe los avisos de tus partidos.
            </p>
          ) : (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              En Safari, pulsa{" "}
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <Share aria-hidden="true" className="size-3.5" />
                Compartir
              </span>{" "}
              y luego{" "}
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <SquarePlus aria-hidden="true" className="size-3.5" />
                Añadir a pantalla de inicio
              </span>
              . Así también podrás recibir avisos.
            </p>
          )}
        </div>
        {mode === "android" && (
          <div className="flex gap-2">
            <Button size="sm" onClick={install}>
              Instalar
            </Button>
            <Button size="sm" variant="ghost" onClick={dismiss}>
              Ahora no
            </Button>
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="Cerrar"
        onClick={dismiss}
        className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </section>
  );
}

/**
 * "Instala Futgrup" card (PRD §10 fase 4): Chrome/Android gets an install
 * button, iPhone/iPad the Safari steps (push only works there once installed).
 * Hidden when already installed, and for 30 days after "Ahora no".
 */
export const InstallPrompt = dynamic(() => Promise.resolve(InstallCard), { ssr: false });
