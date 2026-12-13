"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDown, ArrowRight, ArrowUp, Award, BriefcaseBusiness, CalendarClock, EyeOff, FileDown,
  FileText, FileType2, Folder, Inbox, Lock, Mail, Pencil, Phone, Search, Trash2, Upload, UserRound,
  Users,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Eigenschap, Initiaal, Pil, Weergaven,
  LIJST_ICOON as ICOON, LIJST_TABEL, LIJST_TD as TD, LIJST_TH as TH,
} from "@/components/ui/lijst";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { sinds } from "@/lib/lijst";
import {
  CV_CONTACT, CV_WEERGAVEN, cvMappen, disciplineLabel, inMap, inWeergave, zoekTekst,
  type CvRij, type CvWeergave,
} from "@/lib/cv-layout";

/**
 * De pagina "CV opmaak": bovenaan een CV erin zetten, daaronder alles wat al is
 * opgemaakt — links in mappen, rechts als lijst met snel-paneel.
 *
 * WAT HIER NIET KAN (v2 is alleen-lezen, zie ALLEEN_LEZEN in src/proxy.ts): een
 * CV uitlezen schrijft een CvProfile in de database, en elke POST wordt door de
 * proxy met een 403 beantwoord. De uploadzone en de kandidaat-kiezer staan er
 * dus wél (dit ís de pagina), maar dood — met uitleg waarom. Downloaden,
 * bekijken en bewerken zijn GET en werken gewoon.
 */

/** Een kandidaat met een CV in het dossier: bron voor een nieuw Q4S-CV. */
export type KandidaatBron = {
  id: string;
  naam: string;
  functie: string | null;
  discipline: string | null;
  /** Binnengekomen via de website of cv@q4s.nl (de oude pagina "Inkomende CV's"). */
  binnengekomen: boolean;
  binnen: string;
  bestand: string | null;
  /** Er is al een Q4S-CV van deze kandidaat. */
  profielId: string | null;
};

type Sleutel = "naam" | "functie" | "kandidaat" | "bijgewerkt";

/** Het aantal kolommen van de lijst — de lege-regel loopt er onderdoor. */
const KOLOMMEN = 7;

function waarde(r: CvRij, k: Sleutel): string | number {
  if (k === "kandidaat") return r.kandidaatNaam ?? "";
  if (k === "bijgewerkt") return new Date(r.bijgewerkt).getTime();
  if (k === "functie") return r.functie ?? "";
  return r.naam;
}

export function CvOpmaak({
  rijen,
  bronnen,
  nu: nuIso,
  aiKlaar,
  alleenPdf,
  beginMap,
  beginZoek,
  beginWeergave,
}: {
  rijen: CvRij[];
  bronnen: KandidaatBron[];
  nu: string;
  /** Is er überhaupt een AI-sleutel om CV's mee uit te lezen? */
  aiKlaar: boolean;
  /** Geen vision-sleutel: dan kunnen alleen Word-bestanden uitgelezen worden. */
  alleenPdf: boolean;
  beginMap: string;
  beginZoek: string;
  beginWeergave: CvWeergave;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [map, setMap] = useState(beginMap);
  const [weergave, setWeergave] = useState<CvWeergave>(beginWeergave);
  const [q, setQ] = useState(beginZoek);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "bijgewerkt", op: false });
  const [peek, setPeek] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);
  const nu = useMemo(() => new Date(nuIso), [nuIso]);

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

  // Map, weergave en zoekterm in de adresbalk, zodat je de link kunt delen.
  useEffect(() => {
    const p = new URLSearchParams();
    if (map !== "alle") p.set("map", map);
    if (weergave !== "alle") p.set("weergave", weergave);
    if (q.trim()) p.set("q", q.trim());
    const s = p.toString();
    window.history.replaceState(null, "", s ? `${pathname}?${s}` : pathname);
  }, [map, weergave, q, pathname]);

  const term = q.trim().toLowerCase();
  const groepen = useMemo(() => cvMappen(rijen), [rijen]);
  const zichtbaar = useMemo(() => {
    const r = rijen.filter(
      (x) => inMap(x, map) && inWeergave(x, weergave, nu) && (!term || zoekTekst(x).includes(term)),
    );
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      return p !== 0 ? p * dir : a.naam.localeCompare(b.naam, "nl");
    });
  }, [rijen, map, weergave, term, sort, nu]);

  const open = rijen.find((r) => r.id === peek) ?? null;
  const mapLabel = groepen.flatMap((g) => g.mappen).find((m) => m.id === map)?.label ?? "Alle CV's";

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            CV opmaak <span className="font-semibold text-ink-300">{rijen.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Zet een CV erin, Q4S maakt er een eigen CV van — kort, met een profieltekst en{" "}
            {CV_CONTACT.naam.split(" ")[0]} als contactpersoon. Klik op een rij voor het snel-paneel.
          </p>
        </div>
      </div>

      {/* Het begin van de pagina: een CV erin zetten. */}
      <div className="px-6 pb-4">
        <Uploadzone bronnen={bronnen} aiKlaar={aiKlaar} alleenPdf={alleenPdf} />
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={CV_WEERGAVEN.map((w) => ({
            ...w,
            aantal: rijen.filter((r) => inMap(r, map) && inWeergave(r, w.id, nu)).length,
          }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-72">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, functie of vakgebied…"
            aria-label="Zoek in de opgemaakte CV's"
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

      {/* Links de mappen, rechts de lijst. */}
      <div className="grid lg:grid-cols-[228px_minmax(0,1fr)]">
        <nav
          aria-label="Mappen"
          className="space-y-4 border-b border-ink-100 px-4 py-4 lg:border-r lg:border-b-0"
        >
          {groepen.map((g) => (
            <div key={g.kop}>
              <p className="mb-1 px-2 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">
                {g.kop}
              </p>
              <ul>
                {g.mappen.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => setMap(m.id)}
                      aria-current={m.id === map ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-[5px] text-left text-[13px]",
                        m.id === map
                          ? "bg-ink-900 font-semibold text-white"
                          : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                      )}
                    >
                      <Folder className={cn("h-[15px] w-[15px] shrink-0", m.id === map ? "text-white" : "text-ink-400")} />
                      <span className="min-w-0 flex-1 truncate">{m.label}</span>
                      <span className={cn("text-[11.5px] tabular-nums", m.id === map ? "text-white/70" : "text-ink-400")}>
                        {m.aantal}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {/* Echte mappen vragen een status-/mapveld in het schema → pas bij livegang. */}
          <p
            title="Mappen aanmaken en CV's verplaatsen vraagt een nieuw veld in de database — dat kan pas bij livegang. Deze mappen zijn afgeleid uit de gegevens die er al zijn."
            className="flex items-start gap-1.5 px-2 text-[11.5px] text-ink-400"
          >
            <Lock className="mt-px h-3 w-3 shrink-0" />
            Mappen volgen de gegevens; zelf indelen kan later.
          </p>
        </nav>

        <div className="min-w-0">
          <div className="overflow-x-auto">
            <table className={LIJST_TABEL}>
              <thead>
                <tr>
                  <SortKop k="naam" label="Naam" pl6 sort={sort} setSort={setSort} />
                  <SortKop k="functie" label="Functietitel" sort={sort} setSort={setSort} />
                  <SortKop k="kandidaat" label="Kandidaat" sort={sort} setSort={setSort} />
                  <th className={TH}>Anoniem</th>
                  <th className={cn(TH, "hidden xl:table-cell")}>Contactpersoon</th>
                  <SortKop k="bijgewerkt" label="Bijgewerkt" sort={sort} setSort={setSort} />
                  <th className={cn(TH, "pr-6")} />
                </tr>
              </thead>
              <tbody>
                {zichtbaar.map((r) => (
                  <Rij
                    key={r.id}
                    r={r}
                    gekozen={peek === r.id}
                    kies={() => setPeek(r.id)}
                    openen={() => router.push(`/cv-opmaak/${r.id}`)}
                  />
                ))}
                {zichtbaar.length === 0 && (
                  <tr>
                    <td colSpan={KOLOMMEN} className="px-6 py-10 text-center text-[13.5px] text-ink-500">
                      Niets in {mapLabel.toLowerCase()}
                      {term && ` voor “${q}”`}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
            {zichtbaar.length} van {rijen.length} · {mapLabel.toLowerCase()} · dubbelklik opent de editor
          </div>
        </div>
      </div>

      {open && <SnelPaneel r={open} sluit={() => setPeek(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bovenaan: een CV erin zetten
// ---------------------------------------------------------------------------

/**
 * De uploadzone plus de kandidaat-kiezer. Allebei dood in v2 (schrijven), maar
 * wél in beeld: dit is waar de pagina over gaat, en een lege pagina met alleen
 * een lijst vertelt niet wat je hier doet.
 */
function Uploadzone({
  bronnen,
  aiKlaar,
  alleenPdf,
}: {
  bronnen: KandidaatBron[];
  aiKlaar: boolean;
  alleenPdf: boolean;
}) {
  const [alleenBinnen, setAlleenBinnen] = useState(false);
  const [zoek, setZoek] = useState("");
  const term = zoek.trim().toLowerCase();

  const gevonden = useMemo(() => {
    const basis = bronnen.filter((b) => !alleenBinnen || b.binnengekomen);
    if (!term) return basis;
    return basis.filter((b) =>
      `${b.naam} ${b.functie ?? ""} ${b.bestand ?? ""}`.toLowerCase().includes(term),
    );
  }, [bronnen, alleenBinnen, term]);

  const binnenAantal = bronnen.filter((b) => b.binnengekomen).length;

  return (
    <div className="grid gap-3 rounded-[12px] border border-ink-200 bg-white p-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* De zone zelf: groot, rustig, en in v2 bewust dood. */}
      <div
        aria-disabled="true"
        title="Een CV uitlezen slaat een profiel op in de database. Het nieuwe dashboard (v2) is nog alleen-lezen, dus dit kan pas bij livegang."
        className="flex cursor-not-allowed flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-ink-200 bg-ink-50/60 px-6 py-9 text-center"
      >
        <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-white text-ink-400 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--color-ink-200)]">
          <Upload className="h-5 w-5" />
        </span>
        <p className="text-[14px] font-semibold text-ink-700">Sleep een CV hierheen</p>
        <p className="max-w-[46ch] text-[12.5px] text-ink-400">
          PDF, Word (.docx) of een foto/scan · max 15 MB. Q4S maakt er een eigen CV van: kort, met een
          profieltekst bovenaan en {CV_CONTACT.naam} als contactpersoon.
        </p>
        <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11.5px] font-semibold text-amber-800">
          <Lock className="h-3 w-3" /> Uitlezen kan pas bij livegang (v2 is alleen-lezen)
        </span>
      </div>

      {/* Of: een CV dat al in een dossier zit. */}
      <div className="flex min-w-0 flex-col rounded-[10px] border border-ink-200">
        <div className="flex items-center gap-2 border-b border-ink-100 px-3 py-2">
          <Users className="h-4 w-4 shrink-0 text-ink-400" />
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink-900">
            Of kies een kandidaat
          </span>
          {binnenAantal > 0 && (
            <button
              type="button"
              onClick={() => setAlleenBinnen((v) => !v)}
              aria-pressed={alleenBinnen}
              title="Alleen CV's die via de website of cv@q4s.nl zijn binnengekomen"
              className={cn(
                "flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[11.5px] font-semibold",
                alleenBinnen ? "bg-ink-900 text-white" : "bg-ink-100 text-ink-600 hover:text-ink-900",
              )}
            >
              <Inbox className="h-3 w-3" /> Binnengekomen {binnenAantal}
            </button>
          )}
        </div>
        <label className="flex h-9 items-center gap-1.5 border-b border-ink-100 px-3 text-ink-400 focus-within:text-ink-600">
          <Search className="h-4 w-4 shrink-0" />
          <input
            value={zoek}
            onChange={(e) => setZoek(e.target.value)}
            placeholder="Typ een naam…"
            aria-label="Kandidaat met CV zoeken"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
        </label>
        <ul className="max-h-[152px] min-h-[118px] flex-1 divide-y divide-ink-100 overflow-y-auto overscroll-contain">
          {gevonden.map((b) => (
            <li key={b.id} className="flex items-center gap-2.5 px-3 py-[7px]">
              <Initiaal naam={b.naam} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink-900">{b.naam}</p>
                <p className="truncate text-[11.5px] text-ink-400">
                  {b.functie || b.bestand || "CV in dossier"}
                  {b.binnengekomen && " · binnengekomen"}
                </p>
              </div>
              {b.profielId ? (
                <Link
                  href={`/cv-opmaak/${b.profielId}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Openen
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  title="Het CV uitlezen slaat een profiel op — dat kan pas bij livegang (v2 is alleen-lezen)."
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}
                >
                  Opmaken
                </span>
              )}
            </li>
          ))}
          {gevonden.length === 0 && (
            <li className="px-3 py-6 text-center text-[12.5px] text-ink-500">
              {term ? `Niemand gevonden voor “${zoek}”.` : "Nog geen kandidaten met een CV in het dossier."}
            </li>
          )}
        </ul>
        {!aiKlaar && (
          <p className="border-t border-ink-100 px-3 py-2 text-[11.5px] text-amber-800">
            Er is nog geen AI-sleutel ingesteld, dus CV&apos;s kunnen niet uitgelezen worden.
          </p>
        )}
        {aiKlaar && alleenPdf && (
          <p className="border-t border-ink-100 px-3 py-2 text-[11.5px] text-ink-400">
            Zonder Gemini- of Anthropic-sleutel kunnen alleen Word-bestanden (.docx) uitgelezen worden.
          </p>
        )}
        {/* De binnengekomen CV's zelf (mailbox cv@q4s.nl, EU-archief) en een
            stapel in één keer inlezen: geen eigen menu-item meer, wel hiervandaan. */}
        <div className="flex items-center gap-3 border-t border-ink-100 px-3 py-2 text-[11.5px]">
          <Link href="/website/cv-inbox" className="font-semibold text-ink-500 hover:text-ink-900">
            Alle binnengekomen CV&apos;s
          </Link>
          <Link href="/website/cv-inbox/importeren" className="font-semibold text-ink-500 hover:text-ink-900">
            Stapel inlezen
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// De lijst
// ---------------------------------------------------------------------------

function Rij({
  r,
  gekozen,
  kies,
  openen,
}: {
  r: CvRij;
  gekozen: boolean;
  kies: () => void;
  openen: () => void;
}) {
  const vak = disciplineLabel(r.discipline);
  return (
    <tr
      onClick={kies}
      onDoubleClick={openen}
      className={cn("group cursor-pointer", gekozen ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
    >
      <td className={cn(TD, "pl-6")}>
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.naam} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.naam}</div>
            {vak && <div className="truncate text-[12px] font-medium text-ink-400">{vak}</div>}
          </div>
        </div>
      </td>
      <td className={cn(TD, "max-w-[220px] truncate text-ink-700")}>
        {r.functie ?? <span className="text-ink-300">—</span>}
      </td>
      <td className={TD} onClick={(e) => e.stopPropagation()}>
        {r.kandidaatId ? (
          <Link href={`/kandidaten/${r.kandidaatId}`} className="text-ink-700 hover:text-brand-700">
            {r.kandidaatNaam}
          </Link>
        ) : (
          <span className="text-ink-300">Los CV</span>
        )}
      </td>
      <td className={TD}>
        {r.anoniem ? (
          <Pil toon="groen">Ja</Pil>
        ) : (
          <Pil toon="amber">Nee — op naam</Pil>
        )}
      </td>
      <td className={cn(TD, "hidden text-ink-700 xl:table-cell")}>{CV_CONTACT.naam}</td>
      <td className={cn(TD, "text-ink-500")} title={formatDate(r.bijgewerkt)}>
        {sinds(r.bijgewerkt)}
      </td>
      <td className={cn(TD, "w-[132px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
        {/* Vaste plekken: een actie die niet kan, blijft als lege/dode cel staan. */}
        <span className="inline-grid grid-cols-4 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Link href={`/cv-opmaak/${r.id}`} title="Bewerken" className={ICOON}>
            <Pencil />
          </Link>
          <a
            href={`/cv-opmaak/${r.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            title="PDF openen"
            className={ICOON}
          >
            <FileDown />
          </a>
          <a
            href={`/cv-opmaak/${r.id}/docx`}
            target="_blank"
            rel="noopener noreferrer"
            title="Word downloaden"
            className={ICOON}
          >
            <FileType2 />
          </a>
          <span
            aria-disabled="true"
            title="Verwijderen kan pas bij livegang — het nieuwe dashboard (v2) is alleen-lezen."
            className={cn(ICOON, "pointer-events-none opacity-40")}
          >
            <Trash2 />
          </span>
        </span>
      </td>
    </tr>
  );
}

function SortKop({
  k, label, pl6, sort, setSort,
}: {
  k: Sleutel;
  label: string;
  pl6?: boolean;
  sort: { k: Sleutel; op: boolean };
  setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort.k === k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, pl6 && "pl-6")} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k !== "bijgewerkt" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

// ---------------------------------------------------------------------------
// Het snel-paneel: hoe ziet dit CV eruit?
// ---------------------------------------------------------------------------

function SnelPaneel({ r, sluit }: { r: CvRij; sluit: () => void }) {
  return (
    <ZijPaneel
      titel={r.naam}
      sub={[r.functie, disciplineLabel(r.discipline)].filter(Boolean).join(" · ")}
      icoon={<Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />}
      volledigHref={`/cv-opmaak/${r.id}`}
      sluit={sluit}
      acties={
        <>
          <a
            href={`/cv-opmaak/${r.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <FileDown className="h-4 w-4" /> PDF
          </a>
          <a
            href={`/cv-opmaak/${r.id}/docx`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <FileType2 className="h-4 w-4" /> Word
          </a>
          <Link href={`/cv-opmaak/${r.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            Openen in editor <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 @3xl:col-span-2">
        {r.anoniem ? (
          <Pil toon="groen">
            <EyeOff className="h-3 w-3" /> Anoniem
          </Pil>
        ) : (
          <Pil toon="amber">Op naam</Pil>
        )}
        <Pil toon="grijs">
          {r.functies} {r.functies === 1 ? "functie" : "functies"}
        </Pil>
        <Pil toon="grijs">
          {r.certificaten} {r.certificaten === 1 ? "certificaat" : "certificaten"}
        </Pil>
      </div>

      <div>
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Het CV</p>
        <Eigenschap icoon={<UserRound />} label="Naam op het CV">{r.naam}</Eigenschap>
        <Eigenschap icoon={<BriefcaseBusiness />} label="Functietitel">{r.functie}</Eigenschap>
        <Eigenschap icoon={<Award />} label="Vakgebied">{disciplineLabel(r.discipline) || null}</Eigenschap>
        <Eigenschap icoon={<FileText />} label="Bronbestand">{r.bron}</Eigenschap>
        <Eigenschap icoon={<CalendarClock />} label="Bijgewerkt">{formatDate(r.bijgewerkt)}</Eigenschap>
      </div>

      <div>
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">
          Contactpersoon op het CV
        </p>
        <Eigenschap icoon={<UserRound />} label="Recruiter">{`${CV_CONTACT.naam} · ${CV_CONTACT.functie}`}</Eigenschap>
        <Eigenschap icoon={<Phone />} label="Telefoon">{CV_CONTACT.telefoon}</Eigenschap>
        <Eigenschap icoon={<Mail />} label="E-mail">{CV_CONTACT.email}</Eigenschap>
        <Eigenschap icoon={<Mail />} label="Algemeen">{CV_CONTACT.algemeen}</Eigenschap>
      </div>

      {/* Zien wat eruit rolt zonder door te klikken: het echte vel, op schaal. */}
      <div className="@3xl:col-span-2">
        <p className="mb-2 text-[14px] font-bold text-ink-900">Zo ziet het eruit</p>
        <iframe
          src={`/cv-opmaak/${r.id}/pdf#toolbar=0&navpanes=0&view=FitH`}
          title={`Voorbeeld van het Q4S-CV van ${r.naam}`}
          className="h-[520px] w-full rounded-[10px] border border-ink-200 bg-white"
        />
        <p className="mt-1.5 text-[11.5px] text-ink-400">
          Dit is de PDF zelf — scroll erin voor de volgende pagina.
        </p>
      </div>
    </ZijPaneel>
  );
}
