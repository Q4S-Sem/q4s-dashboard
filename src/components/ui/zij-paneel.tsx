"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Maximize2, Minimize2, X } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// HET ZIJPANEEL van alle lijsten — één onderdeel, zodat elk snel-paneel in het
// dashboard precies hetzelfde doet (Esc sluit, F wisselt breed/smal, animatie,
// schaduw, z-40) in plaats van negen keer dezelfde <aside> per lijst.
//
// Smal  = de strook rechts naast de lijst (440px), zoals het altijd was.
// Breed = het hele werkvlak naast de app-zijbalk. De inhoud krijgt dan een
//         leesbreedte en mag in twee kolommen: als je iets beter wilt zien of
//         moet aanpassen leest het als een pagina, zonder door te klikken.
//         De keuze blijft bewaard, dus de volgende keer opent hij weer breed.
//
// De inhoud komt per lijst mee als `children`: losse blokken, één element per
// blok. In breed formaat verdeelt het raster die blokken over twee kolommen;
// een blok dat de volle breedte wil (een cijferstrook, een voorbeeld van een
// document, een waarschuwing) zet er zelf `@3xl:col-span-2` bij.
// ---------------------------------------------------------------------------

/** De drie icoonknopjes rechts in de paneelkop. */
const KNOP =
  "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

const SLEUTEL = "q4s-paneel-groot";

/** De onthouden keuze. Opslag kan geblokkeerd zijn (privémodus) → dan smal. */
function leesGroot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SLEUTEL) === "1";
  } catch {
    return false;
  }
}

function bewaarGroot(groot: boolean) {
  try {
    window.localStorage.setItem(SLEUTEL, groot ? "1" : "0");
  } catch {
    // Geblokkeerde opslag: dan onthouden we het deze keer niet.
  }
}

const BASIS =
  "q4s-mobile-dialog-panel animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-ink-200 bg-white outline-none min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border";
const SMAL = "max-w-[440px] shadow-[-16px_0_40px_rgb(0_0_0/0.08)]";
// Breed: 10px marge rondom het werkvlak, maar de app-zijbalk (de 236px-kolom
// van de app-schil) blijft links in beeld staan — je ziet nog waar je bent.
const BREED = "max-w-none shadow-[0_18px_50px_rgb(0_0_0/0.16)] min-[900px]:left-[246px] min-[900px]:w-auto";

export function ZijPaneel({
  titel,
  sub,
  icoon,
  volledigHref,
  acties,
  sluit,
  children,
}: {
  /** De naam in de kop; ook het aria-label van het paneel. */
  titel: string;
  /** Eén regel onder de titel. Leeg wordt een streepje. */
  sub?: string;
  /** Het vierkantje links in de kop (Initiaal of Avatar), al op maat. */
  icoon: React.ReactNode;
  /** De bestaande detail-/dossierpagina; zonder href geen "open als pagina". */
  volledigHref?: string | null;
  /** De knoppenrij onder de kop. */
  acties?: React.ReactNode;
  sluit: () => void;
  children: React.ReactNode;
}) {
  const [groot, setGroot] = React.useState(leesGroot);
  const ref = React.useRef<HTMLElement>(null);

  const wissel = React.useCallback(() => setGroot((g) => !g), []);

  // De keuze onthouden, zodat het paneel de volgende keer zo opengaat.
  React.useEffect(() => {
    bewaarGroot(groot);
  }, [groot]);

  // Esc sluit het paneel, F wisselt tussen smal en breed — niet tijdens typen
  // en niet bij Ctrl/⌘+F, want dat is zoeken in de browser.
  React.useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        sluit();
        return;
      }
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if ((e.key === "f" || e.key === "F") && !inVeld && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        wissel();
      }
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, [sluit, wissel]);

  // Focus naar het paneel, zodat voorlezers het aankondigen en de toetsen het
  // ook doen zonder eerst in het paneel te klikken. Zonder meescrollen.
  React.useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      {/* Breed: de lijst erachter wordt licht gedempt. Klikken = verkleinen,
          niet sluiten — je was iets aan het bekijken. */}
      {groot && (
        <div
          aria-hidden
          onClick={wissel}
          className="animate-overlay-in fixed inset-0 z-30 bg-ink-900/10"
        />
      )}
      <aside
        ref={ref}
        tabIndex={-1}
        aria-label={`Snel-paneel ${titel}`}
        className={cn(BASIS, groot ? BREED : SMAL)}
      >
        <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
          {icoon}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{titel}</h2>
            <p className="truncate text-[13px] text-ink-500">{sub || "—"}</p>
          </div>
          {/* Vaste volgorde: vergroten · als pagina · sluiten. */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={wissel}
              aria-pressed={groot}
              title={groot ? "Verkleinen (F)" : "Vergroten (F)"}
              aria-label={groot ? "Paneel verkleinen" : "Paneel vergroten"}
              className={KNOP}
            >
              {groot ? <Minimize2 /> : <Maximize2 />}
            </button>
            {volledigHref ? (
              <Link href={volledigHref} title="Open volledige pagina" className={KNOP}>
                <ArrowUpRight />
              </Link>
            ) : (
              // Vaste plekken: zonder detailpagina blijft het plekje leeg.
              <span className="h-7 w-7" />
            )}
            <button type="button" onClick={sluit} title="Sluiten (Esc)" className={KNOP}>
              <X />
            </button>
          </div>
        </div>

        {acties && <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-100 px-5 py-3">{acties}</div>}

        <div className="flex-1 overflow-y-auto">
          <div className={cn("@container px-5 py-4", groot && "mx-auto max-w-5xl")}>
            <div className="flex flex-col gap-5 [&>*]:min-w-0 @3xl:grid @3xl:grid-cols-2 @3xl:items-start">
              {children}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
