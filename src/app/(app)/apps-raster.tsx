"use client";

import { useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";

export type AppTegel = {
  href: string;
  label: string;
  /** Eén regel uitleg; wijkt voor de teller zodra er acties openstaan. */
  sub: string;
  illustration: AppIconName;
  count: number;
};

/**
 * Het startscherm: elke werkplek als tegel van 96px met zijn illustratie-icoon.
 *
 * Zolang `icons-play` op het raster staat lopen de icoon-animaties door; met de
 * pauzeknop zet je ze stil en bewegen ze alleen nog bij hover (de hover-trigger
 * hangt aan de `group` van de tegel). Wie `prefers-reduced-motion: reduce` aan
 * heeft, ziet nooit beweging — dat zit in de CSS, niet hier.
 */
export function AppsRaster({ apps }: { apps: AppTegel[] }) {
  const [spelen, setSpelen] = useState(true);

  return (
    <div>
      <div
        className={cn(
          "grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
          spelen && "icons-play",
        )}
      >
        {apps.map((app, i) => (
          <Link
            key={app.href}
            href={app.href}
            className="group animate-tile-pop flex flex-col items-center gap-3 rounded-lg px-1.5 pb-2.5 pt-1.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            style={{ animationDelay: `${i * 45 + 100}ms` }}
          >
            <span className="grid h-24 w-24 place-items-center rounded-[24px] border border-ink-100 bg-white shadow-[0_2px_4px_rgb(16_24_40/0.03),0_10px_24px_rgb(16_24_40/0.07)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover:-translate-y-1 group-hover:scale-[1.04] group-hover:shadow-[0_4px_8px_rgb(16_24_40/0.04),0_18px_36px_rgb(255_95_70/0.16)]">
              <AppIcon name={app.illustration} size={52} animate />
            </span>
            <span className="flex min-w-0 flex-col items-center gap-1">
              <span className="max-w-full truncate text-[14px] font-semibold text-ink-900">{app.label}</span>
              {app.count > 0 ? (
                <span
                  className="rounded-md bg-brand-50 px-1.5 py-px text-[12px] font-semibold tabular-nums text-brand-700"
                  aria-label={`${app.count} openstaande acties`}
                >
                  {app.count > 99 ? "99+" : app.count} open
                </span>
              ) : (
                <span className="max-w-full truncate text-[12px] text-ink-400">{app.sub}</span>
              )}
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={() => setSpelen((s) => !s)}
          aria-label={spelen ? "Animatie pauzeren" : "Animatie afspelen"}
          title={spelen ? "Animatie pauzeren" : "Animatie afspelen"}
          className="grid h-8 w-8 place-items-center rounded-full border border-ink-200 bg-white text-ink-400 transition-colors hover:border-ink-300 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
        >
          {spelen ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
