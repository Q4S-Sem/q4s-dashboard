"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Download, Phone, Mail, ArrowRight, X, ArrowDown, ArrowUp, Archive,
  FileSpreadsheet, Building2, MapPin, CalendarRange, Clock, Coins, HardHat, AlertTriangle, Pencil,
} from "lucide-react";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deletePlacementDraft } from "./actions";
import { DISCIPLINES, EMPLOYMENT_TYPES, labelFor } from "@/lib/domain";
import { sinds, downloadCsv } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, plaatsingStatus, eindeSignaal, gegevensSignaal, marge, overurenMarge,
  afwijkendeOveruren, eenheid, kerncijfers, zoekTekst, naarCsv,
  type ConceptRij, type PlaatsingLijstRij, type Weergave,
} from "@/lib/plaatsingen-lijst";

type Sleutel = "naam" | "klant" | "inkoop" | "verkoop" | "marge" | "start" | "eind";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function waarde(r: PlaatsingLijstRij, k: Sleutel): string | number {
  if (k === "marge") return marge(r);
  if (k === "klant") return r.klant ?? "";
  return r[k] ?? "";
}

/** Bedrag met de eenheid erachter; een nul is lichtgrijs. */
function tarief(n: number, r: PlaatsingLijstRij) {
  if (n <= 0.005) return <span className="text-ink-300">—</span>;
  return (
    <>
      {formatCurrency(n)}
      <span className="text-ink-400">{eenheid(r)}</span>
    </>
  );
}

/** Plaatsingenlijst v2: weergaven, zoeken, sorteren, selecteren + export, klik = snel-paneel. */
export function PlaatsingenTable({
  plaatsingen,
  concepten,
  gearchiveerd,
  admin,
  beginWeergave = "alle",
}: {
  plaatsingen: PlaatsingLijstRij[];
  concepten: ConceptRij[];
  gearchiveerd: number;
  admin: boolean;
  /** Beginstand uit de URL (?weergave=), zodat een link naar "wat er loopt"
   *  — bijvoorbeeld Recruitment → Geplaatst — direct goed openklapt. */
  beginWeergave?: Weergave;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>(beginWeergave);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "start", op: false });
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [peekId, setPeekId] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken. Esc sluiten en F vergroten doet het paneel zelf.
  useEffect(() => {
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
  const zichtbaar = useMemo(() => {
    const r = plaatsingen.filter((p) => inWeergave(p, weergave) && (!term || zoekTekst(p).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Actieve plaatsingen eerst, dan A→Z op naam.
      return p !== 0
        ? p * dir
        : Number(b.getoondeStatus === "ACTIVE") - Number(a.getoondeStatus === "ACTIVE") || a.naam.localeCompare(b.naam, "nl");
    });
  }, [plaatsingen, weergave, term, sort]);

  const cijfers = useMemo(() => kerncijfers(plaatsingen), [plaatsingen]);
  const peek = plaatsingen.find((p) => p.id === peekId) ?? null;
  const alles = zichtbaar.length > 0 && zichtbaar.every((p) => gekozen.has(p.id));
  const kies = (id: string) =>
    setGekozen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const download = (rijen: PlaatsingLijstRij[]) => downloadCsv(naarCsv(rijen), "plaatsingen.csv");

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Plaatsingen <span className="font-semibold text-ink-300">{plaatsingen.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            {cijfers.mensen} {cijfers.mensen === 1 ? "werknemer" : "werknemers"} · {cijfers.actief} actief · gem. marge{" "}
            <span className="tabular-nums">{formatCurrency(cijfers.gemMarge)}</span>/u. Klik op een rij voor het snel-paneel.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={() => download(zichtbaar)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="h-4 w-4" /> Excel
          </button>
          {admin && (
            // Gewone <a>: een download, geen pagina-navigatie.
            <a href="/api/plaatsingen/excel" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FileSpreadsheet className="h-4 w-4" /> Excel (alles)
            </a>
          )}
          <Link href="/archief?type=uit-dienst" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Archive className="h-4 w-4" /> Archief{gearchiveerd > 0 ? ` ${gearchiveerd}` : ""}
          </Link>
          <Link href="/plaatsingen/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Plaatsing
          </Link>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({
            ...w,
            aantal: w.id === "concepten" ? concepten.length : plaatsingen.filter((p) => inWeergave(p, w.id)).length,
          }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op werknemer, klant of functie…"
            aria-label="Zoek plaatsing"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && weergave !== "concepten" && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {plaatsingen.length}
          </span>
        )}
      </div>

      {weergave === "concepten" ? (
        <ConceptenTabel concepten={concepten} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="q4s-cards w-full border-separate border-spacing-0 text-[13.5px]">
              <thead>
                <tr>
                  <th className={cn(TH, "w-7 pl-6")}>
                    <input
                      type="checkbox"
                      aria-label="Alles selecteren"
                      checked={alles}
                      onChange={() => setGekozen(alles ? new Set() : new Set(zichtbaar.map((p) => p.id)))}
                      className="h-[15px] w-[15px] accent-brand-600"
                    />
                  </th>
                  <SortKop k="naam" label="Werknemer" sort={sort} setSort={setSort} />
                  <SortKop k="klant" label="Klant" sort={sort} setSort={setSort} />
                  <th className={TH}>Status</th>
                  <th className={TH}>Gegevens</th>
                  <SortKop k="inkoop" label="Inkoop" rechts sort={sort} setSort={setSort} />
                  <SortKop k="verkoop" label="Verkoop" rechts sort={sort} setSort={setSort} />
                  <SortKop k="marge" label="Marge" rechts sort={sort} setSort={setSort} />
                  <SortKop k="start" label="Start" sort={sort} setSort={setSort} />
                  <SortKop k="eind" label="Eind" sort={sort} setSort={setSort} />
                  <th className={cn(TH, "pr-6")} />
                </tr>
              </thead>
              <tbody>
                {zichtbaar.map((p) => {
                  const st = plaatsingStatus(p);
                  const geg = gegevensSignaal(p);
                  const eind = eindeSignaal(p);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setPeekId(p.id)}
                      onDoubleClick={() => router.push(`/plaatsingen/${p.id}`)}
                      className={cn("group cursor-pointer", peekId === p.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                    >
                      <td data-label="Selecteren" className={cn(TD, "w-7 pl-6")} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`${p.naam} selecteren`}
                          checked={gekozen.has(p.id)}
                          onChange={() => kies(p.id)}
                          className="h-[15px] w-[15px] accent-brand-600"
                        />
                      </td>
                      <td data-label="Werknemer" className={TD}>
                        <div className="flex items-center gap-2.5">
                          <Initiaal naam={p.naam} />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink-900">{p.naam}</div>
                            <div className="truncate text-[12px] font-medium text-ink-400">{p.functie}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Klant" className={cn(TD, "max-w-[220px] truncate text-ink-700")}>
                        {p.klant ?? <span className="text-ink-300">geen klant</span>}
                      </td>
                      <td data-label="Status" className={TD}>
                        <Pil toon={st.toon}>{st.label}</Pil>
                      </td>
                      <td data-label="Gegevens" className={TD} title={p.ontbreekt.length > 0 ? `Nog invullen: ${p.ontbreekt.join(", ")}` : undefined}>
                        <Pil toon={geg.toon}>{geg.label}</Pil>
                      </td>
                      <td data-label="Inkoop" className={cn(TD, "text-right tabular-nums")}>{tarief(p.inkoop, p)}</td>
                      <td data-label="Verkoop" className={cn(TD, "text-right tabular-nums")}>{tarief(p.verkoop, p)}</td>
                      <td data-label="Marge" className={cn(TD, "text-right")}>
                        <span className="font-semibold text-emerald-700 tabular-nums">{tarief(marge(p), p)}</span>
                        {afwijkendeOveruren(p) && (
                          <span className="block text-[11px] text-ink-400 tabular-nums">
                            overuren {formatCurrency(overurenMarge(p))}/u
                          </span>
                        )}
                      </td>
                      <td data-label="Start" className={cn(TD, "text-ink-500 tabular-nums")}>{formatDate(p.start)}</td>
                      <td data-label="Eind" className={cn(TD, "tabular-nums")}>
                        {eind ? (
                          <span title={eind.titel}>
                            <Pil toon={eind.toon}>{eind.label}</Pil>
                          </span>
                        ) : p.eind ? (
                          <span className="text-ink-500">{formatDate(p.eind)}</span>
                        ) : (
                          <span className="text-ink-300">heden</span>
                        )}
                      </td>
                      <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                        {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
                        <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          {p.telefoon ? <a href={`tel:${p.telefoon}`} title="Bellen" className={ICOON}><Phone /></a> : <span />}
                          {p.email ? <a href={`mailto:${p.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                          <Link href={`/plaatsingen/${p.id}`} title="Dossier openen" className={ICOON}><ArrowRight /></Link>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {zichtbaar.length === 0 && (
              <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
                Geen plaatsingen in deze weergave{term && ` voor “${q}”`}.
              </p>
            )}
          </div>

          <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
            {zichtbaar.length} van {plaatsingen.length} · dubbelklik op een rij opent direct het dossier
          </div>
        </>
      )}

      {gekozen.size > 0 && weergave !== "concepten" && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-[10px] bg-ink-900 py-1.5 pr-1.5 pl-3.5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.25)]">
          {gekozen.size} geselecteerd
          <button type="button" onClick={() => download(plaatsingen.filter((p) => gekozen.has(p.id)))} className="flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 hover:bg-white/20">
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => setGekozen(new Set())} aria-label="Selectie wissen" className="grid h-7 w-7 place-items-center rounded-md bg-white/10 hover:bg-white/20">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {peek && <SnelPaneel p={peek} sluit={() => setPeekId(null)} />}
    </div>
  );
}

function SortKop({
  k, label, rechts, sort, setSort,
}: {
  k: Sleutel; label: string; rechts?: boolean; sort: { k: Sleutel; op: boolean }; setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort.k === k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, rechts && "text-right")} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k === "naam" || k === "klant" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

/** De weergave Concepten: half ingevulde plaatsingen, om af te maken. */
function ConceptenTabel({ concepten }: { concepten: ConceptRij[] }) {
  if (concepten.length === 0) {
    return (
      <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
        Geen concepten. Een half ingevulde plaatsing kun je opslaan als concept.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="q4s-cards w-full border-separate border-spacing-0 text-[13.5px]">
        <thead>
          <tr>
            <th className={cn(TH, "pl-6")}>Werknemer</th>
            <th className={TH}>Klant</th>
            <th className={TH}>Functie</th>
            <th className={cn(TH, "text-right")}>Inkoop</th>
            <th className={cn(TH, "text-right")}>Verkoop</th>
            <th className={cn(TH, "text-right")}>Marge</th>
            <th className={TH}>Bijgewerkt</th>
            <th className={cn(TH, "pr-6 text-right")}>Acties</th>
          </tr>
        </thead>
        <tbody>
          {concepten.map((c) => {
            const geld = (n: number) =>
              n > 0 ? (
                <>
                  {formatCurrency(n)}
                  <span className="text-ink-400">/u</span>
                </>
              ) : (
                <span className="text-ink-300">—</span>
              );
            return (
              <tr key={c.id} className="hover:[&>td]:bg-ink-50">
                <td data-label="Werknemer" className={cn(TD, "pl-6")}>
                  <div className="flex items-center gap-2.5">
                    <Initiaal naam={c.naam} />
                    <Link href={`/plaatsingen/nieuw?draft=${c.id}`} className="truncate font-semibold text-ink-900 hover:underline">
                      {c.naam}
                    </Link>
                  </div>
                </td>
                <td data-label="Klant" className={cn(TD, "text-ink-700")}>{c.klant || <span className="text-ink-300">—</span>}</td>
                <td data-label="Functie" className={cn(TD, "text-ink-700")}>{c.functie || <span className="text-ink-300">—</span>}</td>
                <td data-label="Inkoop" className={cn(TD, "text-right tabular-nums")}>{geld(c.inkoop)}</td>
                <td data-label="Verkoop" className={cn(TD, "text-right tabular-nums")}>{geld(c.verkoop)}</td>
                <td data-label="Marge" className={cn(TD, "text-right font-semibold text-emerald-700 tabular-nums")}>
                  {c.inkoop > 0 && c.verkoop > 0 ? geld(c.verkoop - c.inkoop) : <span className="font-normal text-ink-300">—</span>}
                </td>
                <td data-label="Bijgewerkt" className={cn(TD, "text-ink-500")}>{sinds(c.bijgewerkt)}</td>
                <td className={cn(TD, "pr-6 text-right")}>
                  {/* Vaste plekken: verder gaan is een gewone pagina, weggooien vraagt eerst. */}
                  <span className="inline-flex items-center gap-1.5">
                    <Link href={`/plaatsingen/nieuw?draft=${c.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Verder gaan
                    </Link>
                    <ConfirmSubmit
                      action={deletePlacementDraft}
                      id={c.id}
                      message={`Het concept van ${c.naam} weggooien?`}
                      description="Alleen dit halve formulier gaat weg; de kandidaat en de klant blijven staan."
                      trigger="icon"
                      icon={<X className="h-[15px] w-[15px]" />}
                      iconClassName={ICOON}
                    >
                      Concept weggooien
                    </ConfirmSubmit>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SnelPaneel({ p, sluit }: { p: PlaatsingLijstRij; sluit: () => void }) {
  const st = plaatsingStatus(p);
  const eind = eindeSignaal(p);
  return (
    <ZijPaneel
      titel={p.naam}
      sub={[p.functie, p.klant].filter(Boolean).join(" · ")}
      icoon={<Initiaal naam={p.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />}
      volledigHref={`/plaatsingen/${p.id}`}
      sluit={sluit}
      acties={
        <>
          {p.telefoon && <a href={`tel:${p.telefoon}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Phone className="h-4 w-4" />Bellen</a>}
          {p.email && <a href={`mailto:${p.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Mail className="h-4 w-4" />Mailen</a>}
          <Link href={`/plaatsingen/${p.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            Open dossier <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      }
    >
      {/* De tarieven en de pillen lopen in breed formaat over beide kolommen. */}
      <div className="grid grid-cols-3 rounded-[10px] border border-ink-200 @3xl:col-span-2">
        {(
          [
            { l: "Inkoop", v: p.inkoop > 0 ? formatCurrency(p.inkoop) : "—", leeg: p.inkoop <= 0 },
            { l: "Verkoop", v: p.verkoop > 0 ? formatCurrency(p.verkoop) : "—", leeg: p.verkoop <= 0 },
            { l: `Marge${eenheid(p)}`, v: formatCurrency(marge(p)), leeg: marge(p) <= 0 },
          ] as const
        ).map((k, i) => (
          <div key={k.l} className={cn("min-w-0 px-3.5 py-3", i > 0 && "border-l border-ink-200")}>
            <div className="text-[12px] font-semibold text-ink-500">{k.l}</div>
            <div className={cn("mt-1 truncate text-[17px] font-bold tracking-[-0.02em] tabular-nums", k.leeg ? "text-ink-300" : "text-ink-900")}>
              {k.v}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 @3xl:col-span-2">
        <Pil toon={st.toon}>{st.label}</Pil>
        {p.handmatigActief && <Pil toon="amber">Handmatig op actief</Pil>}
        {eind && <Pil toon={eind.toon}>{eind.titel}</Pil>}
      </div>

      <div>
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Contract</p>
        <Eigenschap icoon={<CalendarRange />} label="Periode">
          {`${formatDate(p.start)} – ${p.eind ? formatDate(p.eind) : "heden"}`}
        </Eigenschap>
        <Eigenschap icoon={<Building2 />} label="Klant">
          {p.klantId ? <Link href={`/klanten/${p.klantId}`} className="text-brand-700 hover:underline">{p.klant}</Link> : null}
        </Eigenschap>
        <Eigenschap icoon={<MapPin />} label="Werklocatie">{p.werklocatie}</Eigenschap>
        <Eigenschap icoon={<Coins />} label="Tarief per">{p.dagtarief ? "dag" : "uur"}</Eigenschap>
        <Eigenschap icoon={<Coins />} label="Toeslagen">
          {p.toeslagen > 0 ? `${p.toeslagen} ingesteld` : null}
        </Eigenschap>
        {afwijkendeOveruren(p) && (
          <Eigenschap icoon={<Clock />} label="Overuren-marge">{`${formatCurrency(overurenMarge(p))}/u`}</Eigenschap>
        )}
      </div>

      <div>
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Werknemer</p>
        <Eigenschap icoon={<HardHat />} label="Dossier">
          <Link href={`/werknemers/${p.consultantId}`} className="text-brand-700 hover:underline">{p.naam}</Link>
        </Eigenschap>
        <Eigenschap icoon={<HardHat />} label="Discipline">{labelFor(DISCIPLINES, p.discipline)}</Eigenschap>
        <Eigenschap icoon={<Pencil />} label="Dienstverband">{labelFor(EMPLOYMENT_TYPES, p.dienstverband)}</Eigenschap>
      </div>

      <div>
        <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
          Uren <span className="font-semibold text-ink-400">{p.urenstaten}</span>
          <Link href={`/plaatsingen/${p.id}/uren`} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
            Urenstaten <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </p>
        <div className="flex items-center gap-2.5 rounded-[10px] border border-ink-200 px-3.5 py-3 text-[13px]">
          <Clock className="h-4 w-4 shrink-0 text-ink-400" />
          {p.urenstaten === 0 ? (
            <span className="text-ink-500">Nog geen urenstaat ingeleverd.</span>
          ) : (
            <span className="text-ink-700">
              Laatste week <span className="font-semibold">{formatDate(p.laatsteWeek)}</span>
              <span className="text-ink-400"> · {sinds(p.laatsteWeek)}</span>
            </span>
          )}
        </div>
      </div>

      {p.ontbreekt.length > 0 && (
        <div>
          <p className="mb-2 text-[14px] font-bold text-ink-900">
            Nog invullen <span className="font-semibold text-ink-400">{p.ontbreekt.length}</span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            {p.ontbreekt.map((k) => (
              <span key={k} className="rounded-sm bg-white px-1.5 py-0.5 text-[12px] font-medium text-amber-900 ring-1 ring-amber-200">
                {k}
              </span>
            ))}
          </div>
        </div>
      )}
    </ZijPaneel>
  );
}
