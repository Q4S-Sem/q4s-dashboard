"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Maximize2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Weergaven } from "./lijst";

// ---------------------------------------------------------------------------
// DE LIJST-SCHIL van de nieuwe stijl: kop met aantal en knoppen, weergaven met
// tellers, zoeken met "/", sorteerbare koppen met pijl, rij-klik = snel-paneel
// rechts, dubbelklik = de detailpagina.
//
// Eén implementatie voor alle lijsten die hierna bijkomen (Inkoop, Verkoop,
// Bonnetjes, Afspraken), zodat ze niet langzaam uit elkaar gaan lopen. De eerste
// vier lijsten (Klanten, Medewerkers, Plaatsingen, Kandidaten) hebben hun eigen
// tabel met checkbox-selectie en bulkbalk; die blijven zoals ze zijn.
//
// Wat hier NIET gebeurt: filteren, status bepalen of rekenen. Dat doet per lijst
// de pure laag in src/lib (`inWeergave`, `*-lijst.ts`, `factuur-koppel.ts`).
// ---------------------------------------------------------------------------

export const LIJST_TH =
  "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
export const LIJST_TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
export const LIJST_ICOON =
  "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";
export const RAILKOP = "mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/** Een lege waarde lichtgrijs, zoals de huisregel wil. */
export function Leeg({ children }: { children?: React.ReactNode }) {
  return <span className="text-ink-300">{children ?? "—"}</span>;
}

export type Kolom<T> = {
  /** Unieke sleutel; ook de sorteersleutel. */
  k: string;
  label: string;
  rechts?: boolean;
  /** Extra klassen op kop én cel, bijv. "hidden md:table-cell". */
  klasse?: string;
  /** Waarop gesorteerd wordt. Ontbreekt = kolom is niet sorteerbaar. */
  waarde?: (r: T) => string | number | null;
  /** Sorteert standaard oplopend (namen) in plaats van aflopend (bedragen). */
  oplopend?: boolean;
  cel: (r: T) => React.ReactNode;
};

type Sort = { k: string; op: boolean };

/**
 * De lijst. `rijen` komt al compleet binnen (server), `inWeergave` en de
 * zoekvelden beslissen wat er zichtbaar is.
 */
export function Lijst<T extends { id: string }, W extends string>({
  titel,
  uitleg,
  acties,
  balk,
  rijen,
  kolommen,
  weergaven,
  inWeergave,
  zoekPlaatshouder,
  zoekVelden,
  standaardSort,
  paneel,
  dossierHref,
  leegTekst,
  voet,
}: {
  titel: string;
  uitleg: string;
  acties?: React.ReactNode;
  /** Een melding onder de kop, zoals de Testmodus-balk van de facturatie. */
  balk?: React.ReactNode;
  rijen: T[];
  kolommen: Kolom<T>[];
  weergaven: readonly { id: W; label: string }[];
  inWeergave: (r: T, w: W) => boolean;
  zoekPlaatshouder: string;
  zoekVelden: (r: T) => (string | null | undefined)[];
  standaardSort: Sort;
  /** Het snel-paneel van de aangeklikte rij. */
  paneel?: (r: T, sluit: () => void) => React.ReactNode;
  /** Dubbelklik + "volledig openen" in het paneel; null = geen detailpagina. */
  dossierHref?: (r: T) => string | null;
  leegTekst: string;
  /** Eén regel onder de tabel, naast "n van m". */
  voet?: React.ReactNode;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = React.useState<W>(weergaven[0].id);
  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState<Sort>(standaardSort);
  const [peekId, setPeekId] = React.useState<string | null>(null);
  const zoekRef = React.useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken, Esc sluit het snel-paneel.
  React.useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
      if (e.key === "Escape") setPeekId(null);
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, []);

  const term = q.trim().toLowerCase();
  const kolomVan = React.useMemo(() => new Map(kolommen.map((c) => [c.k, c])), [kolommen]);
  const zichtbaar = React.useMemo(() => {
    const r = rijen.filter(
      (x) => inWeergave(x, weergave) && (!term || zoekVelden(x).some((v) => (v ?? "").toLowerCase().includes(term))),
    );
    const waarde = kolomVan.get(sort.k)?.waarde;
    if (!waarde) return r;
    const dir = sort.op ? 1 : -1;
    return [...r].sort((a, b) => {
      const va = waarde(a) ?? "";
      const vb = waarde(b) ?? "";
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      return p * dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rijen, weergave, term, sort, kolomVan]);

  const peek = zichtbaar.find((r) => r.id === peekId) ?? null;
  const peekHref = peek && dossierHref ? dossierHref(peek) : null;

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel} <span className="font-semibold text-ink-300">{rijen.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">{uitleg}</p>
        </div>
        {acties && <div className="ml-auto flex flex-wrap items-center gap-2">{acties}</div>}
      </div>

      {balk && <div className="px-6 pb-3.5">{balk}</div>}

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={weergaven.map((w) => ({ ...w, aantal: rijen.filter((r) => inWeergave(r, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={zoekPlaatshouder}
            aria-label={`Zoek in ${titel.toLowerCase()}`}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {rijen.length}
          </span>
        )}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              {kolommen.map((c, i) => (
                <SortKop
                  key={c.k}
                  kolom={c}
                  eerste={i === 0}
                  laatste={i === kolommen.length - 1}
                  sort={sort}
                  setSort={setSort}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => {
              const href = dossierHref?.(r) ?? null;
              return (
                <tr
                  key={r.id}
                  onClick={() => paneel && setPeekId(r.id)}
                  onDoubleClick={href ? () => router.push(href) : undefined}
                  className={cn(paneel && "group cursor-pointer", peekId === r.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  {kolommen.map((c, i) => (
                    <td
                      key={c.k}
                      className={cn(
                        LIJST_TD,
                        c.klasse,
                        c.rechts && "text-right tabular-nums",
                        i === 0 && "pl-6",
                        i === kolommen.length - 1 && "pr-6",
                      )}
                    >
                      {c.cel(r)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {leegTekst}
            {term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 flex-wrap items-center gap-x-2 px-6 text-[12.5px] text-ink-500">
        <span>
          {zichtbaar.length} van {rijen.length}
        </span>
        {voet && <span className="text-ink-400">· {voet}</span>}
      </div>

      {peek && paneel && (
        <SnelPaneelFrame label={titel} sluit={() => setPeekId(null)} href={peekHref}>
          {paneel(peek, () => setPeekId(null))}
        </SnelPaneelFrame>
      )}
    </div>
  );
}

function SortKop<T>({
  kolom,
  eerste,
  laatste,
  sort,
  setSort,
}: {
  kolom: Kolom<T>;
  eerste: boolean;
  laatste: boolean;
  sort: Sort;
  setSort: (s: Sort) => void;
}) {
  const aan = sort.k === kolom.k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  const klasse = cn(LIJST_TH, kolom.klasse, kolom.rechts && "text-right", eerste && "pl-6", laatste && "pr-6");
  if (!kolom.waarde) return <th className={klasse}>{kolom.label}</th>;
  return (
    <th className={klasse} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k: kolom.k, op: !sort.op } : { k: kolom.k, op: Boolean(kolom.oplopend) })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {kolom.label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

/** Het paneel rechts: kop met "volledig openen" en sluiten, daaronder de inhoud. */
function SnelPaneelFrame({
  label,
  href,
  sluit,
  children,
}: {
  label: string;
  href: string | null;
  sluit: () => void;
  children: React.ReactNode;
}) {
  return (
    <aside
      aria-label={`Snel-paneel ${label.toLowerCase()}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[460px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1">
        {href && (
          <Link href={href} title="Volledig openen" className={LIJST_ICOON}>
            <Maximize2 />
          </Link>
        )}
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={LIJST_ICOON}>
          <X />
        </button>
      </div>
      {children}
    </aside>
  );
}

/** De kop ín een snel-paneel: vierkantje, naam, ondertitel. */
export function PaneelKop({
  vierkant,
  titel,
  sub,
}: {
  vierkant: React.ReactNode;
  titel: string;
  sub: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4 pr-20">
      {vierkant}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{titel}</h2>
        <p className="truncate text-[13px] text-ink-500">{sub || "—"}</p>
      </div>
    </div>
  );
}

/** De knoppenrij onder de paneelkop. */
export function PaneelActies({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-100 px-5 py-3">{children}</div>;
}

/** Het scrollende deel van een snel-paneel. */
export function PaneelBody({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">{children}</div>;
}
