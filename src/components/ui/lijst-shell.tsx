"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Weergaven } from "./lijst";
import { ZijPaneel } from "./zij-paneel";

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
// Het paneel zelf — vergroten/verkleinen, "open als pagina", Esc — staat in
// `ui/zij-paneel`; hier komt alleen de inhoud ervan vandaan (`PaneelInhoud`).
// ---------------------------------------------------------------------------

export const LIJST_TH =
  "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
export const LIJST_TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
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

/** Wat een lijst in het snel-paneel zet; de schil eromheen is `ZijPaneel`. */
export type PaneelInhoud = {
  titel: string;
  sub?: string;
  /** Het vierkantje links in de kop (Initiaal of Avatar), al op maat. */
  icoon: React.ReactNode;
  /** De knoppenrij onder de kop. */
  acties?: React.ReactNode;
  /** De blokken eronder; in breed formaat verdeeld over twee kolommen. */
  body: React.ReactNode;
};

/**
 * De lijst. `rijen` komt al compleet binnen (server), `inWeergave` en de
 * zoekvelden beslissen wat er zichtbaar is.
 */
export function Lijst<T extends { id: string }, W extends string>({
  titel,
  uitleg,
  acties,
  balk,
  tegels,
  filters,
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
  begin,
  bedragVan,
}: {
  titel: string;
  uitleg: string;
  acties?: React.ReactNode;
  /** Een melding onder de kop, zoals de Testmodus-balk van de facturatie. */
  balk?: React.ReactNode;
  /** Tegels boven de werkbalk die de weergave kiezen (de stappenbalk van de
   *  werkplek Online). Krijgt de gekozen weergave en de kiesknop mee, zodat de
   *  tegels en de `Weergaven`-schakelaar altijd hetzelfde filter tonen. */
  tegels?: (p: { weergave: W; kies: (w: W) => void }) => React.ReactNode;
  /** Extra keuzelijsten rechts in de werkbalk (vakgebied/opdrachtgever bij
   *  Vacatures). De lijst zelf filtert daar NIET op: geef `rijen` al gefilterd
   *  mee, dan tellen de weergaven en "n van m" mee met wat je gekozen hebt. */
  filters?: React.ReactNode;
  rijen: T[];
  kolommen: Kolom<T>[];
  weergaven: readonly { id: W; label: string }[];
  inWeergave: (r: T, w: W) => boolean;
  zoekPlaatshouder: string;
  zoekVelden: (r: T) => (string | null | undefined)[];
  standaardSort: Sort;
  /** De inhoud van het snel-paneel van de aangeklikte rij. */
  paneel?: (r: T) => PaneelInhoud;
  /** Dubbelklik + "open als pagina" in het paneel; zonder paneel opent één klik hem.
   *  null = geen detailpagina. */
  dossierHref?: (r: T) => string | null;
  /** Tekst bij een lege lijst; een functie mag per weergave iets anders zeggen. */
  leegTekst: string | ((w: W) => React.ReactNode);
  /** Eén regel onder de tabel, naast "n van m". */
  voet?: React.ReactNode;
  /** De weergave waarmee de lijst opent (uit de URL); onbekend = de eerste. */
  begin?: string;
  /** Geeft elke weergave een tegel met het totaalbedrag eronder. */
  bedragVan?: (r: T) => number;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = React.useState<W>((weergaven.find((w) => w.id === begin) ?? weergaven[0]).id);
  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState<Sort>(standaardSort);
  const [peekId, setPeekId] = React.useState<string | null>(null);
  const zoekRef = React.useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken. Esc sluiten en F vergroten doet het paneel zelf.
  React.useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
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
  const inhoud = peek && paneel ? paneel(peek) : null;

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

      {tegels && <div className="px-6 pb-3.5">{tegels({ weergave, kies: setWeergave })}</div>}

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={weergaven.map((w) => {
            const hier = rijen.filter((r) => inWeergave(r, w.id));
            return { ...w, aantal: hier.length, bedrag: bedragVan && hier.reduce((som, r) => som + bedragVan(r), 0) };
          })}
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
        {filters && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{filters}</div>}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="q4s-cards w-full border-separate border-spacing-0 text-[13.5px]">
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
                  onClick={() => (paneel ? setPeekId(r.id) : href && router.push(href))}
                  onDoubleClick={paneel && href ? () => router.push(href) : undefined}
                  className={cn((paneel || href) && "group cursor-pointer", peekId === r.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  {kolommen.map((c, i) => (
                    <td
                      data-label={c.label}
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
          <div className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {typeof leegTekst === "function" && !term ? leegTekst(weergave) : `${typeof leegTekst === "string" ? leegTekst : "Niets gevonden"}${term ? ` voor “${q}”` : ""}.`}
          </div>
        )}
      </div>

      <div className="flex h-10 flex-wrap items-center gap-x-2 px-6 text-[12.5px] text-ink-500">
        <span>
          {zichtbaar.length} van {rijen.length}
        </span>
        {voet && <span className="text-ink-400">· {voet}</span>}
      </div>

      {peek && inhoud && (
        <ZijPaneel
          titel={inhoud.titel}
          sub={inhoud.sub}
          icoon={inhoud.icoon}
          volledigHref={dossierHref?.(peek) ?? null}
          acties={inhoud.acties}
          sluit={() => setPeekId(null)}
        >
          {inhoud.body}
        </ZijPaneel>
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
