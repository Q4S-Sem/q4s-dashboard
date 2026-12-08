"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Printer, ArrowRight, Maximize2, X, ArrowDown, ArrowUp, Download, Building2,
  CalendarDays, User, Briefcase, MapPin, Star, Clock,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Initiaal, Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { QUARTERS } from "@/lib/domain";
import { sinds } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, scorePil, statusPil, periodeLabel, zoekTekst, jaren, totalen, opPeriode,
  type EvaluatieRij, type Weergave,
} from "@/lib/evaluaties-lijst";

type Sleutel = "naam" | "periode" | "inlener" | "gemiddelde" | "status" | "bijgewerkt";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function waarde(r: EvaluatieRij, k: Sleutel): string | number {
  if (k === "periode") return r.jaar * 10 + r.kwartaal;
  if (k === "gemiddelde") return r.gemiddelde ?? -1;
  return r[k] ?? "";
}

/**
 * Evaluatielijst v2 (één type per pagina: VG of inlener): weergaven met
 * aantallen, jaar- en kwartaalkeuze, zoeken met "/", klik = snel-paneel,
 * dubbelklik = de evaluatie zelf. Het blanco sjabloon en "Nieuwe evaluatie"
 * staan in de kop, waar je ze nodig hebt.
 */
export function EvaluatiesTable({
  rijen,
  titel,
  omschrijving,
  nieuwHref,
  sjabloonHref,
  beginJaar,
  beginKwartaal,
}: {
  rijen: EvaluatieRij[];
  titel: string;
  omschrijving: string;
  nieuwHref: string;
  /** Blanco formulier van dit type printen (GET-pagina). */
  sjabloonHref: string;
  /** ?year= / ?quarter= uit de URL als beginstand, zodat oude links blijven werken. */
  beginJaar: string;
  beginKwartaal: string;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [jaar, setJaar] = useState(beginJaar);
  const [kwartaal, setKwartaal] = useState(beginKwartaal);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "periode", op: false });
  const [peek, setPeek] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken, Esc sluit het snel-paneel.
  useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
      if (e.key === "Escape") setPeek(null);
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, []);

  // Jaar en kwartaal gelden ook voor de aantallen op de weergaven: die horen bij
  // wat je nu bekijkt, niet bij de hele historie.
  const periode = useMemo(
    () => rijen.filter((r) => (!jaar || r.jaar === Number(jaar)) && (!kwartaal || r.kwartaal === Number(kwartaal))),
    [rijen, jaar, kwartaal],
  );
  const term = q.trim().toLowerCase();
  const zichtbaar = useMemo(() => {
    const r = periode.filter((x) => inWeergave(x, weergave) && (!term || zoekTekst(x).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Nieuwste periode eerst, dan op naam.
      return p !== 0 ? p * dir : opPeriode(a, b);
    });
  }, [periode, weergave, term, sort]);

  const open = periode.find((r) => r.id === peek) ?? null;
  const som = useMemo(() => totalen(periode), [periode]);
  const jaarOpties = useMemo(() => jaren(rijen), [rijen]);

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel} <span className="font-semibold text-ink-300">{som.aantal}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            {omschrijving}
            {som.gemiddelde !== null && <> · gemiddeld <span className="font-semibold text-ink-700">{som.gemiddelde.toLocaleString("nl-NL")} / 4</span></>}
            {som.aandacht > 0 && <> · <span className="font-semibold text-amber-700">{som.aandacht} vraagt aandacht</span></>}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link
            href={sjabloonHref}
            title="Blanco formulier printen"
            aria-label="Blanco formulier printen"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Printer className="h-4 w-4" /> Blanco
          </Link>
          <Link href={nieuwHref} className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Evaluatie
          </Link>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: periode.filter((r) => inWeergave(r, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-56">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam of inlener…"
            aria-label="Zoek evaluatie"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        <Select aria-label="Filter op jaar" defaultValue={jaar} onValueChange={setJaar} className="w-28">
          <option value="">Alle jaren</option>
          {jaarOpties.map((j) => (
            <option key={j} value={String(j)}>{j}</option>
          ))}
        </Select>
        <Select aria-label="Filter op kwartaal" defaultValue={kwartaal} onValueChange={setKwartaal} className="w-40">
          <option value="">Alle kwartalen</option>
          {QUARTERS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </Select>
        {(term || jaar || kwartaal) && (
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
              <SortKop k="naam" label="Medewerker" pl6 sort={sort} setSort={setSort} />
              <SortKop k="periode" label="Periode" sort={sort} setSort={setSort} />
              <SortKop k="inlener" label="Inlener" sort={sort} setSort={setSort} />
              <SortKop k="gemiddelde" label="Score" sort={sort} setSort={setSort} />
              <SortKop k="status" label="Status" sort={sort} setSort={setSort} />
              <SortKop k="bijgewerkt" label="Laatste wijziging" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => {
              const score = scorePil(r.gemiddelde);
              const st = statusPil(r.status);
              return (
                <tr
                  key={r.id}
                  onClick={() => setPeek(r.id)}
                  onDoubleClick={() => router.push(`/evaluaties/${r.id}`)}
                  className={cn("group cursor-pointer", peek === r.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  <td className={cn(TD, "pl-6")}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={r.naam} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink-900">{r.naam}</div>
                        {r.functie && <div className="truncate text-[12px] font-medium text-ink-400">{r.functie}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-ink-700 tabular-nums")} title={r.periode ?? undefined}>
                    {periodeLabel(r)}
                  </td>
                  <td className={cn(TD, "max-w-[220px] truncate text-ink-700")}>
                    {r.inlener ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={TD}>
                    <Pil toon={score.toon}>{score.label}</Pil>
                  </td>
                  <td className={TD}>
                    <Pil toon={st.toon}>{st.label}</Pil>
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(r.bijgewerkt)}</td>
                  <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: printen, PDF, openen. */}
                    <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <Link href={`/evaluaties/${r.id}/print`} title="Printen / PDF" className={ICOON}>
                        <Printer />
                      </Link>
                      <a
                        href={`/evaluaties/${r.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Download PDF"
                        className={ICOON}
                      >
                        <Download />
                      </a>
                      <Link href={`/evaluaties/${r.id}`} title="Evaluatie openen" className={ICOON}>
                        <ArrowRight />
                      </Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {rijen.length === 0
              ? "Nog geen evaluaties van dit type. Vul de eerste in voor een medewerker."
              : `Geen evaluaties in deze weergave${term ? ` voor “${q}”` : ""}.`}
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length} · {som.definitief} definitief · dubbelklik op een rij opent de evaluatie
      </div>

      {open && <SnelPaneel r={open} sluit={() => setPeek(null)} />}
    </div>
  );
}

function SortKop({
  k, label, rechts, pl6, sort, setSort,
}: {
  k: Sleutel; label: string; rechts?: boolean; pl6?: boolean; sort: { k: Sleutel; op: boolean }; setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort.k === k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, rechts && "text-right", pl6 && "pl-6")} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k === "naam" || k === "inlener" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({ r, sluit }: { r: EvaluatieRij; sluit: () => void }) {
  const score = scorePil(r.gemiddelde);
  const st = statusPil(r.status);
  return (
    <aside
      aria-label={`Snel-paneel evaluatie ${r.naam}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{r.naam}</h2>
          <p className="truncate text-[13px] text-ink-500">{[periodeLabel(r), r.inlener].filter(Boolean).join(" · ")}</p>
        </div>
        <Link href={`/evaluaties/${r.id}`} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        <Link href={`/evaluaties/${r.id}/print`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Printer className="h-4 w-4" /> Printen
        </Link>
        <a
          href={`/evaluaties/${r.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Download className="h-4 w-4" /> PDF
        </a>
        <Link href={`/evaluaties/${r.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Openen <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pil toon={score.toon}>{score.label}</Pil>
          <Pil toon={st.toon}>{st.label}</Pil>
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Evaluatie</p>
          <Eigenschap icoon={<CalendarDays />} label="Periode">{periodeLabel(r)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Over">{r.periode}</Eigenschap>
          <Eigenschap icoon={<Star />} label="Gemiddelde">
            {r.gemiddelde === null ? null : `${r.gemiddelde.toLocaleString("nl-NL")} / 4`}
          </Eigenschap>
          <Eigenschap icoon={<User />} label="Ingevuld door">{r.evaluator}</Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="Datum">{r.datum ? formatDate(r.datum) : null}</Eigenschap>
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Werkplek</p>
          <Eigenschap icoon={<Building2 />} label="Inlener">{r.inlener}</Eigenschap>
          <Eigenschap icoon={<Briefcase />} label="Functie">{r.functie}</Eigenschap>
          <Eigenschap icoon={<MapPin />} label="Locatie">{r.werkplek}</Eigenschap>
        </div>
      </div>
    </aside>
  );
}
