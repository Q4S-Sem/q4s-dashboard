"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Download, Mail, ArrowRight, Maximize2, X, ArrowDown, ArrowUp, MapPin, FileText,
  Briefcase, ClipboardList, ExternalLink, Kanban, CalendarDays,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { PhoneButton } from "@/components/ui/phone-button";
import { Select } from "@/components/ui/field";
import { Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { CvPreviewButton } from "@/components/cv-preview-button";
import { CANDIDATE_SOURCES, DISCIPLINES, labelFor } from "@/lib/domain";
import { sinds, downloadCsv } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, ratingPil, beschikbaarPil, interviewPil, ratingRang, beschikbaarRang,
  zoekTekst, naarCsv, type KandidaatLijstRij, type Weergave,
} from "@/lib/kandidaten-lijst";
import { RatingSelect } from "./RatingSelect";
import { AvailabilitySelect } from "./AvailabilitySelect";
import { InterviewSelect } from "./InterviewSelect";
import { PipelineButton, type PipelineClient, type PipelineVacancy } from "./PipelineButton";
import { createDealFromCandidate } from "../crm/deals/actions";

type Sleutel = "naam" | "discipline" | "locatie" | "rating" | "availability" | "sollicitaties" | "aangemaakt";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";
/** Telefoon- en pipelineknop in de rij-acties: zelfde maat en kleur als de andere iconen. */
const TELEFOON = "h-7 w-7 border-transparent bg-transparent text-ink-500 hover:bg-ink-100 hover:text-ink-900";

function waarde(r: KandidaatLijstRij, k: Sleutel): string | number {
  if (k === "rating") return ratingRang(r);
  if (k === "availability") return beschikbaarRang(r);
  if (k === "discipline") return r.discipline ? labelFor(DISCIPLINES, r.discipline) : "";
  return r[k] ?? "";
}

/**
 * Talentpool-lijst v2: weergaven (de oude mappen), zoeken, sorteren, selecteren
 * + export, klik = snel-paneel, dubbelklik = dossier. De beoordeling,
 * beschikbaarheid en het interview staan als pil in de lijst en zijn in het
 * snel-paneel te wijzigen; de pipeline-knop staat in de rij én in het paneel.
 */
export function KandidatenTable({
  kandidaten,
  titel,
  nieuwHref,
  beginWeergave,
  beginZoek,
  beginDiscipline,
  clients,
  vacancies,
  flow,
}: {
  kandidaten: KandidaatLijstRij[];
  titel: string;
  nieuwHref: string;
  beginWeergave: Weergave;
  beginZoek: string;
  beginDiscipline: string;
  clients: PipelineClient[];
  vacancies: PipelineVacancy[];
  /** De werving-flow-balk (server-gerenderd) boven de werkbalk. */
  flow: React.ReactNode;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>(beginWeergave);
  const [q, setQ] = useState(beginZoek);
  const [disc, setDisc] = useState(beginDiscipline);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "rating", op: true });
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [peekId, setPeekId] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken, Esc sluit het snel-paneel.
  useEffect(() => {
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
  const zichtbaar = useMemo(() => {
    const r = kandidaten.filter(
      (c) => inWeergave(c, weergave) && (!disc || c.discipline === disc) && (!term || zoekTekst(c).includes(term)),
    );
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Beste beoordeling eerst, dan op achternaam/naam.
      return p !== 0 ? p * dir : ratingRang(a) - ratingRang(b) || a.naam.localeCompare(b.naam, "nl");
    });
  }, [kandidaten, weergave, disc, term, sort]);

  const peek = kandidaten.find((c) => c.id === peekId) ?? null;
  const alles = zichtbaar.length > 0 && zichtbaar.every((c) => gekozen.has(c.id));
  const buiten = useMemo(() => kandidaten.filter((c) => c.herkomst === "BUITEN_EU").length, [kandidaten]);
  const kies = (id: string) =>
    setGekozen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const download = (rijen: KandidaatLijstRij[]) => downloadCsv(naarCsv(rijen), "kandidaten.csv");

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel} <span className="font-semibold text-ink-300">{kandidaten.length - buiten}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            De hele talentpool: beoordeling, beschikbaarheid en contact. Klik op een rij voor het snel-paneel.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => download(zichtbaar)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="h-4 w-4" /> Excel
          </button>
          <Link href={nieuwHref} className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Kandidaat
          </Link>
        </div>
      </div>

      {/* Werving-flow: binnen → beoordelen → talentpool → pipeline */}
      <div className="px-6 pb-3.5">{flow}</div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: kandidaten.filter((c) => inWeergave(c, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, functie of plaats…"
            aria-label="Zoek kandidaat"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        <Select aria-label="Filter op discipline" defaultValue={disc} onValueChange={setDisc} className="w-48">
          <option value="">Alle disciplines</option>
          {DISCIPLINES.map((d) => (
            <option key={d.value} value={d.value} data-color={d.color}>
              {d.label}
            </option>
          ))}
        </Select>
        {(term || disc) && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {kandidaten.length - buiten}
          </span>
        )}
      </div>

      {weergave === "buiten" && (
        <p className="mx-6 mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-800">
          Kandidaten van buiten de EU/EER (herkend aan land of telefoonnummer) vallen automatisch af. Ze staan
          hier apart, er is niets gewist.
        </p>
      )}

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <th className={cn(TH, "w-7 pl-6")}>
                <input
                  type="checkbox"
                  aria-label="Alles selecteren"
                  checked={alles}
                  onChange={() => setGekozen(alles ? new Set() : new Set(zichtbaar.map((c) => c.id)))}
                  className="h-[15px] w-[15px] accent-brand-600"
                />
              </th>
              <SortKop k="naam" label="Kandidaat" sort={sort} setSort={setSort} />
              <SortKop k="discipline" label="Discipline" sort={sort} setSort={setSort} />
              <SortKop k="locatie" label="Plaats" sort={sort} setSort={setSort} />
              <SortKop k="rating" label="Beoordeling" sort={sort} setSort={setSort} />
              <SortKop k="availability" label="Beschikbaar" sort={sort} setSort={setSort} />
              <th className={TH}>Interview</th>
              <SortKop k="sollicitaties" label="Sollicitaties" rechts sort={sort} setSort={setSort} />
              <SortKop k="aangemaakt" label="Toegevoegd" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((c) => {
              const beoordeling = ratingPil(c.rating);
              const beschikbaar = beschikbaarPil(c.availability);
              const interview = interviewPil(c.interviewStatus);
              return (
                <tr
                  key={c.id}
                  onClick={() => setPeekId(c.id)}
                  onDoubleClick={() => router.push(`/kandidaten/${c.id}`)}
                  className={cn("group cursor-pointer", peekId === c.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  <td className={cn(TD, "w-7 pl-6")} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`${c.naam} selecteren`}
                      checked={gekozen.has(c.id)}
                      onChange={() => kies(c.id)}
                      className="h-[15px] w-[15px] accent-brand-600"
                    />
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={c.naam} src={c.foto} size="sm" plain />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-ink-900">{c.naam}</span>
                          {c.nieuw && (
                            <span className="rounded-full bg-emerald-600 px-1.5 text-[9px] font-bold uppercase text-white">nieuw</span>
                          )}
                        </div>
                        {c.headline && <div className="truncate text-[12px] font-medium text-ink-400">{c.headline}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-ink-700")}>
                    {c.discipline ? labelFor(DISCIPLINES, c.discipline) : <span className="text-ink-300">—</span>}
                  </td>
                  <td className={cn(TD, "max-w-[160px] truncate text-ink-700")}>
                    {c.locatie ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={TD}>
                    <Pil toon={beoordeling.toon}>{beoordeling.label}</Pil>
                  </td>
                  <td className={TD}>
                    <span
                      title={
                        c.availability === "BINNENKORT" && c.availableFrom
                          ? `Vanaf ${formatDate(c.availableFrom)}`
                          : undefined
                      }
                    >
                      <Pil toon={beschikbaar.toon}>{beschikbaar.label}</Pil>
                    </span>
                  </td>
                  <td className={TD}>
                    <Pil toon={interview.toon}>{interview.label}</Pil>
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>
                    {c.sollicitaties > 0 ? c.sollicitaties : <span className="text-ink-300">0</span>}
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(c.aangemaakt)}</td>
                  <td className={cn(TD, "w-[132px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets.
                        Het telefoonnummer komt pas na een klik in beeld (persoonsgegeven). */}
                    <span className="inline-grid grid-cols-4 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <PhoneButton phone={c.telefoon} name={c.naam} className={TELEFOON} />
                      {c.email ? <a href={`mailto:${c.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                      {c.inPipeline ? (
                        <span title="Staat al in de pipeline" className={cn(ICOON, "text-violet-600")}><Kanban /></span>
                      ) : (
                        <PipelineButton
                          action={createDealFromCandidate}
                          candidateId={c.id}
                          candidateName={c.naam}
                          clients={clients}
                          vacancies={vacancies}
                          alleenIcoon
                          className={TELEFOON}
                        />
                      )}
                      <Link href={`/kandidaten/${c.id}`} title="Dossier openen" className={ICOON}><ArrowRight /></Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            Geen kandidaten in deze weergave{term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {kandidaten.length - buiten} · dubbelklik op een rij opent direct het dossier
        {weergave !== "buiten" && buiten > 0 && ` · ${buiten} buiten de EU niet getoond`}
      </div>

      {gekozen.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-[10px] bg-ink-900 py-1.5 pr-1.5 pl-3.5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.25)]">
          {gekozen.size} geselecteerd
          <button type="button" onClick={() => download(kandidaten.filter((c) => gekozen.has(c.id)))} className="flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 hover:bg-white/20">
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => setGekozen(new Set())} aria-label="Selectie wissen" className="grid h-7 w-7 place-items-center rounded-md bg-white/10 hover:bg-white/20">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {peek && (
        <SnelPaneel c={peek} clients={clients} vacancies={vacancies} sluit={() => setPeekId(null)} />
      )}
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
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k !== "sollicitaties" && k !== "aangemaakt" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({
  c,
  clients,
  vacancies,
  sluit,
}: {
  c: KandidaatLijstRij;
  clients: PipelineClient[];
  vacancies: PipelineVacancy[];
  sluit: () => void;
}) {
  return (
    <aside
      aria-label={`Snel-paneel ${c.naam}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Avatar name={c.naam} src={c.foto} size="md" plain />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{c.naam}</h2>
          <p className="truncate text-[13px] text-ink-500">
            {[c.headline, c.discipline ? labelFor(DISCIPLINES, c.discipline) : null].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
        <Link href={`/kandidaten/${c.id}`} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        <PhoneButton phone={c.telefoon} name={c.naam} />
        {c.email && (
          <a href={`mailto:${c.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail className="h-4 w-4" /> Mailen
          </a>
        )}
        {c.inPipeline ? (
          <span className="flex h-8 items-center gap-1.5 rounded-md bg-violet-50 px-2.5 text-[12.5px] font-semibold text-violet-700">
            <Kanban className="h-4 w-4" /> In pipeline
          </span>
        ) : (
          <PipelineButton
            action={createDealFromCandidate}
            candidateId={c.id}
            candidateName={c.naam}
            clients={clients}
            vacancies={vacancies}
          />
        )}
        <Link href={`/kandidaten/${c.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Open <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* De drie statussen zijn hier direct te wijzigen (slaat zelf op). */}
        <div className="space-y-2">
          <p className="text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Status</p>
          <RatingSelect id={c.id} value={c.rating} className="w-full" />
          <AvailabilitySelect id={c.id} value={c.availability} className="w-full" />
          <InterviewSelect id={c.id} value={c.interviewStatus} className="w-full" />
          {c.availability === "BINNENKORT" && c.availableFrom && (
            <p className="text-[12.5px] text-ink-500">Beschikbaar vanaf {formatDate(c.availableFrom)}</p>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Gegevens</p>
          <Eigenschap icoon={<MapPin />} label="Plaats">{c.locatie}</Eigenschap>
          <Eigenschap icoon={<Mail />} label="E-mail">
            {c.email ? <a href={`mailto:${c.email}`} title={c.email} className="text-brand-700 hover:underline">{c.email}</a> : null}
          </Eigenschap>
          <Eigenschap icoon={<ExternalLink />} label="LinkedIn">
            {c.linkedin ? (
              <a href={c.linkedin} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">Profiel</a>
            ) : null}
          </Eigenschap>
          <Eigenschap icoon={<ClipboardList />} label="Bron">{labelFor(CANDIDATE_SOURCES, c.bron)}</Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="Toegevoegd">{formatDate(c.aangemaakt)}</Eigenschap>
        </div>

        <div>
          <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
            Cv
            <Link href={`/kandidaten/${c.id}/cv`} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
              Cv-mapje <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </p>
          <div className="flex items-center gap-2.5 rounded-[10px] border border-ink-200 px-3.5 py-3 text-[13px]">
            <FileText className="h-4 w-4 shrink-0 text-ink-400" />
            {c.cv ? (
              <CvPreviewButton
                src={`/api/cv/${c.id}`}
                name={`CV ${c.naam}`}
                mime=""
                label="Cv bekijken"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              />
            ) : (
              <span className="text-ink-500">Nog geen cv toegevoegd.</span>
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[14px] font-bold text-ink-900">
            Eerder bij <span className="font-semibold text-ink-400">{c.eerderBij.length}</span>
          </p>
          {c.eerderBij.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">
              Nog geen plaatsingen bekend.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
              {c.eerderBij.slice(0, 5).map((bedrijf) => (
                <li key={bedrijf} className="flex h-[38px] items-center gap-3 px-3 text-[13px]">
                  <Briefcase className="h-4 w-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{bedrijf}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
