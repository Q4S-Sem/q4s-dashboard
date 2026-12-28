import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { sinds, type Toon } from "@/lib/lijst";

// Bouwstenen van de v2-lijsten en -dossiers (zie mockups/lijst-en-dossier.html).

const KLEUREN = ["#2563eb", "#0f9f6e", "#7c3aed", "#db2777", "#0891b2", "#ea580c", "#4f46e5", "#16a34a", "#9333ea", "#0d9488"];

/** Gekleurd vierkantje met initialen; dezelfde naam krijgt altijd dezelfde kleur. */
export function Initiaal({ naam, groot, className }: { naam: string; groot?: boolean; className?: string }) {
  const woorden = naam.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  const letters = ((woorden[0]?.[0] ?? "?") + (woorden[1]?.[0] ?? woorden[0]?.[1] ?? "")).toUpperCase();
  let h = 0;
  for (const c of naam) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      style={{ background: KLEUREN[h % KLEUREN.length] }}
      className={cn(
        "grid shrink-0 place-items-center font-bold text-white",
        groot ? "h-11 w-11 rounded-[11px] text-base" : "h-[26px] w-[26px] rounded-[7px] text-[11px]",
        className,
      )}
    >
      {letters}
    </span>
  );
}

const PIL: Record<Toon, string> = {
  groen: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  rood: "bg-red-50 text-red-700",
  grijs: "px-0 text-ink-400",
};

export function Pil({ toon, children }: { toon: Toon; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[12px] font-semibold", PIL[toon])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** De rail en de segmentjes van de weergaven — één opmaak voor beide varianten. */
const RAIL = "flex flex-wrap gap-0.5 rounded-[9px] bg-ink-100 p-[3px]";
const segment = (actief: boolean) =>
  cn(
    "flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12.5px] font-semibold transition-colors",
    actief
      ? "bg-white text-ink-900 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--color-ink-200)]"
      : "text-ink-500 hover:text-ink-900",
  );

/** Opgeslagen weergaven als gesegmenteerde knop, met aantal per weergave. Met een
 *  bedrag erbij worden het tegels: aantal, naam en totaal onder elkaar. */
export function Weergaven<T extends string>({
  opties,
  actief,
  onKies,
}: {
  opties: readonly { id: T; label: string; aantal: number; bedrag?: number }[];
  actief: T;
  onKies: (id: T) => void;
}) {
  if (opties.some((o) => o.bedrag !== undefined)) {
    return (
      <div role="tablist" className="mb-1 grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {opties.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={o.id === actief}
            onClick={() => onKies(o.id)}
            className={cn(
              "min-w-0 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:outline-none",
              o.id === actief ? "border-ink-900 bg-white ring-1 ring-ink-900" : "border-ink-200 bg-white hover:border-ink-300 hover:bg-ink-50",
            )}
          >
            <span className="block truncate text-[12.5px] font-medium text-ink-600">{o.label}</span>
            <span className={cn("block text-[18px] leading-tight font-bold tabular-nums", o.aantal ? "text-ink-900" : "text-ink-300")}>{o.aantal}</span>
            <span className={cn("block truncate text-[12px] tabular-nums", o.aantal ? "text-ink-500" : "text-ink-300")}>{formatCurrency(o.bedrag ?? 0)}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div role="tablist" className={RAIL}>
      {opties.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === actief}
          onClick={() => onKies(o.id)}
          className={segment(o.id === actief)}
        >
          {o.label}
          <span className="text-[11px] font-medium text-ink-400 tabular-nums">{o.aantal}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Dezelfde weergaven, maar als links — voor pagina's die server-side filteren
 * (de keuze staat in de URL en is dus te delen). Zelfde opmaak als `Weergaven`.
 */
export function WeergavenLinks({
  opties,
  actief,
  label,
}: {
  opties: readonly { id: string; label: string; aantal: number; href: string }[];
  actief: string;
  /** Het aria-label van de rij, bv. "Opgestelde documenten". */
  label: string;
}) {
  return (
    <nav aria-label={label} className={RAIL}>
      {opties.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          aria-current={o.id === actief ? "page" : undefined}
          className={segment(o.id === actief)}
        >
          {o.label}
          <span className="text-[11px] font-medium text-ink-400 tabular-nums">{o.aantal}</span>
        </Link>
      ))}
    </nav>
  );
}

/**
 * Kop-, cel- en tabelklassen van een lijsttabel (de grote lijst zelf; de kleine
 * tabellen in een dossier gebruiken `SECTIE_*` hieronder) en de icoonknop in de
 * actiecel. Eén maat, zodat elke lijst dezelfde regelhoogte houdt.
 */
export const LIJST_TABEL = "w-full border-separate border-spacing-0 text-[13.5px]";
export const LIJST_TH =
  "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
export const LIJST_TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
export const LIJST_ICOON =
  "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

// ---------------------------------------------------------------------------
// Bouwstenen van de dossier-overzichten: de KPI-strook, een sectie met kop en
// doorklik, de tijdlijn en de klassen van de kleine tabellen daarin.
// ---------------------------------------------------------------------------

/** Eén cijfer in de KPI-strook. `leeg` maakt een nul lichtgrijs, `rood` wijst op een probleem. */
export function Kpi({ label, waarde, sub, leeg, rood }: { label: string; waarde: string; sub?: string; leeg?: boolean; rood?: boolean }) {
  return (
    <div className="min-w-0 bg-white px-4 py-3.5">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className={cn("mt-1 truncate text-[20px] font-bold tracking-[-0.02em] tabular-nums", leeg ? "text-ink-300" : rood ? "text-red-700" : "text-ink-900")}>
        {waarde}
      </div>
      {sub && <div className="mt-0.5 truncate text-[12px] text-ink-400">{sub}</div>}
    </div>
  );
}

/** De strook om de KPI's heen — de scheidingslijntjes zijn `gap-px` op grijs. */
export function KpiStrook({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-ink-200 bg-ink-200 lg:grid-cols-4">
      {children}
    </div>
  );
}

/** Eén blok op een dossier-overzicht: kop met aantal en eventueel een doorklik. */
export function Sectie({
  titel,
  aantal,
  link,
  children,
}: {
  titel: string;
  aantal?: number;
  link?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2.5 flex items-center gap-2 text-[14px] font-bold text-ink-900">
        {titel}
        {aantal !== undefined && <span className="font-semibold text-ink-400">{aantal}</span>}
        {link && (
          <Link href={link.href} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
            {link.label} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </h3>
      {children}
    </section>
  );
}

/** Kop-, cel- en tabelklassen van de kleine tabellen in een sectie. */
export const SECTIE_TH = "h-9 border-b border-ink-200 px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
export const SECTIE_TD = "h-[42px] border-b border-ink-100 px-3 whitespace-nowrap";
export const SECTIE_TABEL = "w-full border-separate border-spacing-0 text-[13.5px] [&_tr:last-child>td]:border-b-0";

export type TijdlijnItem = { id: string; icoon: React.ReactNode; tekst: string; wanneer: Date };

/** Wat er gebeurd is, nieuwste eerst, met een lijntje tussen de stippen. */
export function Tijdlijn({ items }: { items: TijdlijnItem[] }) {
  return (
    <ol>
      {items.map((t, i) => (
        <li key={t.id} className="relative grid grid-cols-[28px_minmax(0,1fr)_auto] gap-2.5 py-2.5">
          {i < items.length - 1 && <span aria-hidden className="absolute top-9 -bottom-1 left-[13px] w-px bg-ink-200" />}
          <span className="grid h-7 w-7 place-items-center rounded-full bg-ink-100 text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5">{t.icoon}</span>
          <p className="pt-1 text-[13px] text-ink-700 [overflow-wrap:anywhere]">{t.tekst}</p>
          <span className="pt-1 text-[12px] whitespace-nowrap text-ink-400" title={formatDate(t.wanneer)}>
            {sinds(t.wanneer.toISOString())}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Eén eigenschap in een dossier-rail of snel-paneel: label links, waarde rechts. */
export function Eigenschap({ icoon, label, children }: { icoon: React.ReactNode; label: string; children: React.ReactNode }) {
  const leeg = children === null || children === undefined || children === "";
  return (
    <div className="-mx-1.5 grid min-h-8 grid-cols-[150px_minmax(0,1fr)] items-center gap-3 rounded-md px-1.5 hover:bg-ink-100/60">
      <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:text-ink-400">
        {icoon}
        <span className="truncate" title={label}>{label}</span>
      </span>
      <span className={cn("truncate text-[13px]", leeg ? "text-ink-400" : "font-semibold text-ink-900")}>{leeg ? "—" : children}</span>
    </div>
  );
}
