import { BackLink } from "@/components/back-link";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// De opmaak van de invulpagina's onder Contracten (overeenkomst van opdracht,
// offerte, arbeidsovereenkomst, blanco). Alleen layout: kop met terug-link en
// acties rechts, en secties met een kopje en een rustige grijze scheidingslijn
// in plaats van een stapel kaarten met randen en schaduwen. Zo leest een lang
// formulier als één document.
// ---------------------------------------------------------------------------

/** Hoe breed een formulier mag worden, zodat regels niet over het hele scherm lopen. */
export const INVUL_BREEDTE = "mx-auto w-full max-w-5xl";

export function InvulKop({
  terug,
  titel,
  uitleg,
  acties,
}: {
  /** De pagina waar je vandaan komt (BackLink: kent ook de echte herkomst). */
  terug?: { href: string; label: string };
  titel: string;
  uitleg?: string;
  /** Knoppen rechts op de titelregel (taal, Word, printen). */
  acties?: React.ReactNode;
}) {
  return (
    <div className="q4s-mobile-form no-print">
      {terug && <BackLink href={terug.href}>{terug.label}</BackLink>}
      <div className={cn("flex flex-wrap items-end gap-3", terug && "mt-2.5")}>
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">{titel}</h1>
          {uitleg && <p className="mt-1 max-w-[76ch] text-[13.5px] leading-relaxed text-ink-500">{uitleg}</p>}
        </div>
        {acties && <div className="ml-auto flex flex-wrap items-center gap-2">{acties}</div>}
      </div>
    </div>
  );
}

export function InvulSectie({
  nummer,
  titel,
  uitleg,
  children,
}: {
  /** Het stapnummer; laat weg als de secties geen volgorde hebben. */
  nummer?: number;
  titel: string;
  uitleg?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-ink-200 pt-5">
      <div className="mb-4 flex items-start gap-2.5">
        {nummer !== undefined && (
          <span className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-ink-100 text-[11.5px] font-bold text-ink-600 tabular-nums">
            {nummer}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-[-0.015em] text-ink-900">{titel}</h2>
          {uitleg && <p className="mt-0.5 text-[13px] leading-relaxed text-ink-500">{uitleg}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/**
 * De actiebalk onderaan een formulier. Plakt aan de onderkant van het scherm,
 * zodat Opslaan ook bij een lang formulier binnen bereik blijft.
 */
export function InvulBalk({ children }: { children: React.ReactNode }) {
  return (
    <div className="q4s-mobile-save no-print sticky bottom-0 z-10 -mb-2 flex flex-wrap items-center justify-end gap-3 border-t border-ink-200 bg-white/95 py-3 backdrop-blur-sm">
      {children}
    </div>
  );
}
