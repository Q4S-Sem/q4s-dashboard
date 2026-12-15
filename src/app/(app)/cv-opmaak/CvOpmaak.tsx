"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Award, BriefcaseBusiness, CalendarClock, Check,
  EyeOff, FileDown, FileText, FileType2, Folder, Inbox, Info, Loader2, Lock, Mail,
  Pencil, Phone, Plus, Search, Trash2, Upload, UserRound, Users, X,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Eigenschap, Initiaal, Pil, Weergaven,
  LIJST_ICOON as ICOON, LIJST_TABEL, LIJST_TD as TD, LIJST_TH as TH,
} from "@/components/ui/lijst";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteCvProfile, profileFromCandidateCv } from "./actions";
import { sinds } from "@/lib/lijst";
import {
  CV_CONTACT, CV_WEERGAVEN, cvMappen, disciplineLabel, inMap, inWeergave, zoekTekst,
  type CvRij, type CvWeergave,
} from "@/lib/cv-layout";
import {
  CV_PROEF_ACCEPT, CV_PROEF_MAX_MB, CV_PROEF_MELDING, CV_PROEF_SLEUTEL, CV_PROEF_UITLEZEN_PAD,
  CV_PROEF_VELD, proefGrootteFout, proefSleutelWaarschuwing, type AiSleutels,
} from "@/lib/cv-proef";
import {
  EIGEN_MAP, LEGE_EIGEN_MAPPEN, cvMappenSleutel, eigenMapId, eigenMapVan, inEigenMap,
  leesEigenMappen, maakMap, mapAantal, mapNaam, mapVanCv, schrijfEigenMappen, verplaatsCv,
  verwijderMap, zonderVerdwenenCvs, type EigenMappen,
} from "@/lib/cv-mappen";

/**
 * De pagina "CV opmaak": bovenaan een CV erin zetten, daaronder alles wat al is
 * opgemaakt — links in mappen, rechts als lijst met snel-paneel.
 *
 * TWEE WEGEN NAAR DE EDITOR, met opzet verschillend:
 *  - Een bestand hiernaast neerleggen gaat langs POST /api/cv-opmaak/uitlezen,
 *    dat het CV in het geheugen uitleest en teruggeeft. Het resultaat gaat naar
 *    sessionStorage en opent in `/cv-opmaak/nieuw` — proefmodus, dus niets in de
 *    database (eigenaar akkoord 2026-12-13; zie ALLEEN_LEZEN in src/proxy.ts).
 *  - "Opmaken" bij een kandidaat gebruikt het CV dat al in zijn dossier ligt en
 *    slaat er mét `profileFromCandidateCv` een profiel van op; dat hoort bij die
 *    kandidaat te blijven staan.
 *
 * TWEE SOORTEN MAPPEN IN DE BOOM LINKS, en het verschil staat er ook bij:
 *  - AFGELEID (Vakgebied, Bijgewerkt, Bijzonder): volgen de gegevens zelf, zie
 *    `cvMappen` in cv-layout.ts. Daar valt niets in te verplaatsen.
 *  - EIGEN MAPPEN: zelf aanmaken en CV's erin zetten (slepen, of rechts in het
 *    snel-paneel kiezen). Model CvProfile heeft geen mapveld, dus die indeling
 *    staat per gebruiker in `localStorage` van deze browser — zie cv-mappen.ts.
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
  sleutels,
  beginMap,
  beginZoek,
  beginWeergave,
  gebruiker,
  fout,
}: {
  rijen: CvRij[];
  bronnen: KandidaatBron[];
  nu: string;
  /** Welke AI-sleutels er zijn — bepaalt wat de uploadzone kan uitlezen. */
  sleutels: AiSleutels;
  beginMap: string;
  beginZoek: string;
  beginWeergave: CvWeergave;
  /**
   * Wie er is ingelogd (null in de open dev-modus). Alleen om de eigen mappen in
   * `localStorage` per gebruiker te scheiden — zie `cvMappenSleutel`.
   */
  gebruiker: string | null;
  /** Ging "Opmaken" bij een kandidaat mis, dan staat hier waarom. */
  fout?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [map, setMap] = useState(beginMap);
  const [weergave, setWeergave] = useState<CvWeergave>(beginWeergave);
  const [q, setQ] = useState(beginZoek);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "bijgewerkt", op: false });
  const [peek, setPeek] = useState<string | null>(null);
  const [eigen, setEigen] = useState<EigenMappen>(LEGE_EIGEN_MAPPEN);
  /** Welk CV sleep je nu, en boven welke map hangt het? Alleen voor de opmaak. */
  const [sleepCv, setSleepCv] = useState<string | null>(null);
  const [sleepMap, setSleepMap] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);
  const nu = useMemo(() => new Date(nuIso), [nuIso]);
  const sleutel = cvMappenSleutel(gebruiker);

  // De eigen mappen pas ná de eerste render inlezen: de server weet niets van
  // localStorage, dus anders loopt de HTML uiteen met wat de browser tekent.
  // Meteen opschonen: een CV dat intussen verwijderd is, vult geen map meer.
  useEffect(() => {
    let opgeslagen: string | null = null;
    try {
      opgeslagen = window.localStorage.getItem(sleutel);
    } catch {
      return; // Privémodus of opslag uit: dan gewoon geen eigen mappen.
    }
    const gelezen = zonderVerdwenenCvs(
      leesEigenMappen(opgeslagen),
      rijen.map((r) => r.id),
    );
    setEigen(gelezen);
    // Een gedeelde link (?map=eigen:…) naar een map die déze browser niet kent,
    // zou anders een lege lijst tonen zonder uit te leggen waarom.
    const gevraagd = eigenMapVan(map);
    if (gevraagd && !gelezen.mappen.some((m) => m.id === gevraagd)) setMap("alle");
    // Alleen bij het openen van de pagina (en bij wisselen van gebruiker): de
    // lijst `rijen` verandert bij elke revalidatie, en opnieuw inlezen zou een
    // net gemaakte map overschrijven.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);

  /** Eén plek voor "wijzig de indeling en schrijf hem weg". */
  const [opslagFout, setOpslagFout] = useState(false);
  function pasMappen(f: (st: EigenMappen) => EigenMappen) {
    const nieuw = f(eigen);
    if (nieuw === eigen) return;
    try {
      window.localStorage.setItem(sleutel, schrijfEigenMappen(nieuw));
      setOpslagFout(false);
    } catch {
      setOpslagFout(true);
    }
    setEigen(nieuw);
  }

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

  /**
   * Zit dit CV in de gekozen map? Een eigen map weet dat uit de indeling in deze
   * browser, de afgeleide mappen uit het CV zelf (`inMap`) — die hoeven van
   * elkaars bestaan niets te weten.
   */
  const inDezeMap = useCallback(
    (r: CvRij, id: string) =>
      eigenMapVan(id) !== null ? inEigenMap(eigen, r.id, id) : inMap(r, id),
    [eigen],
  );

  const zichtbaar = useMemo(() => {
    const r = rijen.filter(
      (x) => inDezeMap(x, map) && inWeergave(x, weergave, nu) && (!term || zoekTekst(x).includes(term)),
    );
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      return p !== 0 ? p * dir : a.naam.localeCompare(b.naam, "nl");
    });
  }, [rijen, map, weergave, term, sort, nu, inDezeMap]);

  const open = rijen.find((r) => r.id === peek) ?? null;
  const mapLabel =
    mapNaam(eigen, eigenMapVan(map)) ??
    groepen.flatMap((g) => g.mappen).find((m) => m.id === map)?.label ??
    "Alle CV's";

  /** Een CV in een eigen map zetten (slepen of kiezen) — of eruit halen. */
  const verplaats = (cvId: string, mapId: string | null) =>
    pasMappen((st) => verplaatsCv(st, cvId, mapId));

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
      <div className="space-y-3 px-6 pb-4">
        {fout && (
          <p className="flex items-start gap-2 rounded-sm border border-red-300 bg-red-50 px-3 py-2 text-[12.5px] text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {fout}
          </p>
        )}
        <Uploadzone bronnen={bronnen} sleutels={sleutels} />
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={CV_WEERGAVEN.map((w) => ({
            ...w,
            aantal: rijen.filter((r) => inDezeMap(r, map) && inWeergave(r, w.id, nu)).length,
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

          {/* De mappen die je zelf maakt. Staan onderaan: de afgeleide mappen
              kloppen altijd, deze zijn van jou en van deze browser. */}
          {opslagFout && <p role="alert" className="text-sm text-red-700">Opslag geblokkeerd of vol. Je mapwijzigingen verdwijnen als je deze pagina sluit.</p>}
          <EigenMappenGroep
            eigen={eigen}
            rijen={rijen}
            map={map}
            setMap={setMap}
            pasMappen={pasMappen}
            sleepCv={sleepCv}
            sleepMap={sleepMap}
            setSleepMap={setSleepMap}
            verplaats={verplaats}
          />

          <p className="flex items-start gap-1.5 px-2 text-[11.5px] text-ink-400">
            <Lock className="mt-px h-3 w-3 shrink-0" />
            Vakgebied, Bijgewerkt en Bijzonder volgen de gegevens; daar valt niets in te verplaatsen.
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
                    eigenMap={mapNaam(eigen, mapVanCv(eigen, r.id))}
                    sleept={sleepCv === r.id}
                    // Slepen naar een eigen map links; het paneel rechts doet
                    // hetzelfde met het toetsenbord.
                    sleepStart={() => setSleepCv(r.id)}
                    sleepEinde={() => {
                      setSleepCv(null);
                      setSleepMap(null);
                    }}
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
            {zichtbaar.length} van {rijen.length} · {mapLabel.toLowerCase()} · dubbelklik opent de
            editor{eigen.mappen.length > 0 && " · sleep een rij naar een eigen map"}
          </div>
        </div>
      </div>

      {open && (
        <SnelPaneel
          r={open}
          sluit={() => setPeek(null)}
          eigen={eigen}
          verplaats={(mapId) => verplaats(open.id, mapId)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Eigen mappen: zelf indelen
// ---------------------------------------------------------------------------

/**
 * De eigen mappen onder de afgeleide boom: aanmaken, erin slepen, weghalen.
 *
 * De indeling zit in `localStorage` (zie cv-mappen.ts) en dat staat er met zoveel
 * woorden bij — anders denkt een recruiter dat een collega zijn shortlist ziet,
 * of dat hij hem morgen op kantoor terugvindt. De CV's zelf raken nooit iets:
 * een map weghalen haalt alleen de indeling weg.
 */
function EigenMappenGroep({
  eigen,
  rijen,
  map,
  setMap,
  pasMappen,
  sleepCv,
  sleepMap,
  setSleepMap,
  verplaats,
}: {
  eigen: EigenMappen;
  rijen: CvRij[];
  map: string;
  setMap: (id: string) => void;
  pasMappen: (f: (st: EigenMappen) => EigenMappen) => void;
  /** Het CV dat nu gesleept wordt (null = niets) — dan lichten de mappen op. */
  sleepCv: string | null;
  sleepMap: string | null;
  setSleepMap: (id: string | null) => void;
  verplaats: (cvId: string, mapId: string | null) => void;
}) {
  const [nieuw, setNieuw] = useState(false);
  const [naam, setNaam] = useState("");
  const [melding, setMelding] = useState<string | null>(null);
  const ids = useMemo(() => rijen.map((r) => r.id), [rijen]);
  const vol = eigen.mappen.length >= EIGEN_MAP.maxMappen;

  const maak = () => {
    const schoon = naam.trim();
    if (!schoon) {
      setNieuw(false);
      setMelding(null);
      return;
    }
    // `maakMap` weigert een dubbele naam stilletjes; zonder dit regeltje zou de
    // knop dan niets lijken te doen.
    if (eigen.mappen.some((m) => m.naam.toLowerCase() === schoon.toLowerCase())) {
      setMelding(`Je hebt al een map “${schoon}”.`);
      return;
    }
    pasMappen((st) => maakMap(st, schoon));
    setNaam("");
    setMelding(null);
    setNieuw(false);
  };

  return (
    <div>
      <div className="mb-1 flex items-center gap-1 px-2">
        <p className="min-w-0 flex-1 truncate text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">
          Eigen mappen
        </p>
        <button
          type="button"
          onClick={() => setNieuw((v) => !v)}
          disabled={vol}
          title={
            vol
              ? `Meer dan ${EIGEN_MAP.maxMappen} eigen mappen bewaren we niet.`
              : "Een eigen map maken (staat alleen in deze browser)"
          }
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink-400 hover:bg-ink-900 hover:text-white disabled:pointer-events-none disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {nieuw && (
        <div className="mb-1 flex items-center gap-1 px-1">
          <input
            autoFocus
            value={naam}
            onChange={(e) => {
              setNaam(e.target.value);
              setMelding(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                maak();
              }
              if (e.key === "Escape") {
                setNaam("");
                setMelding(null);
                setNieuw(false);
              }
            }}
            maxLength={EIGEN_MAP.maxNaam}
            placeholder="Naam van de map…"
            aria-label="Naam van de nieuwe map"
            className="h-7 min-w-0 flex-1 rounded-md border border-ink-200 px-2 text-[12.5px] text-ink-900 outline-none focus:border-ink-400 placeholder:text-ink-400"
          />
          <button
            type="button"
            onClick={maak}
            title="Map maken"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink-500 hover:bg-ink-900 hover:text-white"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {melding && (
        <p role="alert" className="mb-1 px-2 text-[11.5px] text-amber-700">
          {melding}
        </p>
      )}

      <ul>
        {eigen.mappen.map((m) => {
          const id = eigenMapId(m.id);
          const actief = id === map;
          const doel = sleepMap === m.id;
          return (
            <li key={m.id} className="group/map flex items-center">
              <button
                type="button"
                onClick={() => setMap(id)}
                onDragOver={(e) => {
                  if (!sleepCv) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (!doel) setSleepMap(m.id);
                }}
                onDragLeave={() => doel && setSleepMap(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  const cvId = e.dataTransfer.getData("text/cv-id") || sleepCv;
                  setSleepMap(null);
                  if (cvId) verplaats(cvId, m.id);
                }}
                aria-current={actief ? "true" : undefined}
                title={`${m.naam} — sleep er CV's in, of kies de map in het snel-paneel`}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-[5px] text-left text-[13px]",
                  actief
                    ? "bg-ink-900 font-semibold text-white"
                    : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                  doel && !actief && "bg-brand-50 text-brand-700 ring-1 ring-brand-400",
                  doel && actief && "ring-1 ring-brand-400",
                )}
              >
                <Folder className={cn("h-[15px] w-[15px] shrink-0", actief ? "text-white" : "text-ink-400")} />
                <span className="min-w-0 flex-1 truncate">{m.naam}</span>
                <span className={cn("text-[11.5px] tabular-nums", actief ? "text-white/70" : "text-ink-400")}>
                  {mapAantal(eigen, m.id, ids)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (actief) setMap("alle");
                  pasMappen((st) => verwijderMap(st, m.id));
                }}
                title={`Map “${m.naam}” weghalen — de CV's erin blijven gewoon staan`}
                className="ml-0.5 grid h-5 w-5 shrink-0 place-items-center rounded text-ink-300 opacity-0 group-hover/map:opacity-100 hover:bg-red-600 hover:text-white focus:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          );
        })}
      </ul>

      {eigen.mappen.length === 0 && !nieuw && (
        <button
          type="button"
          onClick={() => setNieuw(true)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-[5px] text-left text-[12.5px] text-ink-500 hover:bg-ink-100 hover:text-ink-900"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-ink-400" /> Map maken
        </button>
      )}

      <p className="mt-1.5 flex items-start gap-1.5 px-2 text-[11.5px] text-ink-400"
      >
        <Info className="mt-px h-3 w-3 shrink-0" />
        Alleen in deze browser en alleen voor jou — een collega ziet je eigen mappen niet, en er wordt
        niets over opgeslagen op de server.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bovenaan: een CV erin zetten
// ---------------------------------------------------------------------------

/**
 * De uploadzone plus de kandidaat-kiezer.
 *
 * De zone werkt: het bestand gaat naar POST /api/cv-opmaak/uitlezen, het
 * antwoord (het CV-JSON) gaat in sessionStorage en de editor opent op
 * `/cv-opmaak/nieuw`. Niets ervan wordt bewaard — vandaar de proefmodus-regel
 * eronder. De kandidaat-kiezer ernaast werkt anders: "Opmaken" leest het CV uit
 * het dossier en slaat er mét `profileFromCandidateCv` wél een profiel van op.
 */
function Uploadzone({ bronnen, sleutels }: { bronnen: KandidaatBron[]; sleutels: AiSleutels }) {
  const router = useRouter();
  const [alleenBinnen, setAlleenBinnen] = useState(false);
  const [zoek, setZoek] = useState("");
  const [bezig, setBezig] = useState(false);
  const [sleep, setSleep] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const term = zoek.trim().toLowerCase();

  const waarschuwing = proefSleutelWaarschuwing(sleutels);
  /** Zonder énige sleutel valt er niets uit te lezen; dan is de zone dood. */
  const kan = sleutels.vision || sleutels.tekst;

  async function uitlezen(bestand: File) {
    const teGroot = proefGrootteFout(bestand.size);
    if (teGroot) {
      setFout(teGroot);
      return;
    }
    setBezig(true);
    setFout(null);
    try {
      const body = new FormData();
      body.append(CV_PROEF_VELD, bestand);
      const res = await fetch(CV_PROEF_UITLEZEN_PAD, { method: "POST", body });
      if (res.status === 401) {
        setFout("Je bent niet (meer) ingelogd. Log opnieuw in en probeer het nog een keer.");
        return;
      }
      const antwoord: unknown = await res.json().catch(() => null);
      const json = antwoord as { ok?: boolean; fout?: string; cv?: unknown; bron?: string; uitgelezen?: string } | null;
      if (!res.ok || !json?.ok || !json.cv) {
        setFout(json?.fout ?? "Het CV kon niet uitgelezen worden. Probeer het opnieuw.");
        return;
      }
      // Het uitgelezen CV gaat naar dit ene tabblad en nergens anders heen.
      window.sessionStorage.setItem(
        CV_PROEF_SLEUTEL,
        JSON.stringify({ cv: json.cv, bron: json.bron ?? bestand.name, uitgelezen: json.uitgelezen }),
      );
      router.push("/cv-opmaak/nieuw");
    } catch {
      setFout("Geen verbinding met de server. Controleer je netwerk en probeer het opnieuw.");
    } finally {
      setBezig(false);
    }
  }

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
      {/* De zone zelf: slepen of klikken. Het bestandsveld zit erin, zodat
          klikken, Tab en Enter allemaal hetzelfde doen.

          Bewust niet <Dropzone> (components/ui/dropzone.tsx): die vult een
          verborgen veld voor een <form> met een eigen verzendknop, en heeft de
          oude gestreepte vormgeving. Hier gaat het bestand meteen weg en moet
          de zone in de nieuwe stijl van deze pagina passen. */}
      <div className="min-w-0">
        <label
          onDragOver={(e) => {
            if (!kan || bezig) return;
            e.preventDefault();
            setSleep(true);
          }}
          onDragLeave={() => setSleep(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSleep(false);
            if (!kan || bezig) return;
            const bestand = e.dataTransfer.files?.[0];
            if (bestand) void uitlezen(bestand);
          }}
          className={cn(
            // focus-within: het bestandsveld erin is sr-only, dus de rand van de
            // zone is wat een toetsenbordgebruiker ziet oplichten.
            "flex flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed px-6 py-9 text-center transition-colors focus-within:ring-2 focus-within:ring-brand-400",
            !kan
              ? "cursor-not-allowed border-ink-200 bg-ink-50/60"
              : bezig
                ? "cursor-wait border-ink-300 bg-ink-50"
                : sleep
                  ? "cursor-copy border-brand-600 bg-brand-50"
                  : "cursor-pointer border-ink-200 bg-ink-50/60 hover:border-ink-400 hover:bg-ink-50",
          )}
        >
          <input
            type="file"
            accept={CV_PROEF_ACCEPT}
            disabled={!kan || bezig}
            onChange={(e) => {
              const bestand = e.target.files?.[0];
              // Leegmaken, anders doet hetzelfde bestand opnieuw kiezen niets.
              e.target.value = "";
              if (bestand) void uitlezen(bestand);
            }}
            className="sr-only"
          />
          <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-white text-ink-400 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--color-ink-200)]">
            {bezig ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          </span>
          <p className="text-[14px] font-semibold text-ink-700">
            {bezig ? "Het CV wordt uitgelezen…" : "Sleep een CV hierheen"}
          </p>
          <p className="max-w-[46ch] text-[12.5px] text-ink-400">
            {bezig ? (
              "De AI leest het hele CV; dat duurt meestal tien tot dertig seconden. Blijf even op deze pagina."
            ) : (
              <>
                PDF, Word (.docx) of een foto/scan · max {CV_PROEF_MAX_MB} MB. Q4S maakt er een eigen CV
                van: kort, met een profieltekst bovenaan en {CV_CONTACT.naam} als contactpersoon.
              </>
            )}
          </p>
          {!bezig && kan && (
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11.5px] font-semibold text-amber-800">
              <Lock className="h-3 w-3" /> {CV_PROEF_MELDING}
            </span>
          )}
        </label>
        {fout && (
          <p
            role="alert"
            className="mt-2 flex items-start gap-2 rounded-sm border border-red-300 bg-red-50 px-3 py-2 text-[12.5px] text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fout}</span>
          </p>
        )}
        {waarschuwing && (
          <p className="mt-2 flex items-start gap-2 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {waarschuwing}{" "}
              <Link href="/gebruikers/api-sleutels" className="font-semibold underline underline-offset-2">
                API-sleutels
              </Link>
            </span>
          </p>
        )}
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
                // Het CV dat al bij de kandidaat staat door de uitlezer halen; je
                // hoeft dus niets opnieuw te uploaden. Komt uit in de editor.
                <form action={profileFromCandidateCv}>
                  <input type="hidden" name="candidateId" value={b.id} />
                  <input type="hidden" name="terug" value="/cv-opmaak" />
                  <SubmitButton variant="outline" size="sm" pendingLabel="Uitlezen…">
                    Opmaken
                  </SubmitButton>
                </form>
              )}
            </li>
          ))}
          {gevonden.length === 0 && (
            <li className="px-3 py-6 text-center text-[12.5px] text-ink-500">
              {term ? `Niemand gevonden voor “${zoek}”.` : "Nog geen kandidaten met een CV in het dossier."}
            </li>
          )}
        </ul>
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
  eigenMap,
  sleept,
  sleepStart,
  sleepEinde,
}: {
  r: CvRij;
  gekozen: boolean;
  kies: () => void;
  openen: () => void;
  /** De naam van de eigen map waar dit CV in zit, of null. */
  eigenMap: string | null;
  sleept: boolean;
  sleepStart: () => void;
  sleepEinde: () => void;
}) {
  const vak = disciplineLabel(r.discipline);
  return (
    <tr
      onClick={kies}
      onDoubleClick={openen}
      // Slepen naar een eigen map links. De id gaat óók in dataTransfer mee, zodat
      // een drop aankomt als de state onderweg al is opgeruimd.
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/cv-id", r.id);
        e.dataTransfer.effectAllowed = "move";
        sleepStart();
      }}
      onDragEnd={sleepEinde}
      className={cn(
        "group cursor-pointer",
        gekozen ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50",
        sleept && "opacity-50",
      )}
    >
      <td className={cn(TD, "pl-6")}>
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.naam} />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-semibold text-ink-900">{r.naam}</span>
              {eigenMap && (
                <span
                  title={`Staat in je eigen map “${eigenMap}” (alleen in deze browser)`}
                  className="inline-flex max-w-[110px] shrink-0 items-center gap-1 rounded-full bg-ink-100 px-1.5 text-[11px] font-semibold text-ink-500"
                >
                  <Folder className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{eigenMap}</span>
                </span>
              )}
            </div>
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
          <ConfirmSubmit
            action={deleteCvProfile}
            id={r.id}
            message={`Het Q4S-CV van ${r.naam} verwijderen?`}
            description="Alleen de opmaak gaat weg. Het bron-CV van de kandidaat blijft staan."
            trigger="icon"
            iconClassName={cn(ICOON, "hover:text-red-700")}
          >
            Verwijderen
          </ConfirmSubmit>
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

function SnelPaneel({
  r,
  sluit,
  eigen,
  verplaats,
}: {
  r: CvRij;
  sluit: () => void;
  eigen: EigenMappen;
  /** Dit CV in een eigen map zetten (of eruit halen met `null`). */
  verplaats: (mapId: string | null) => void;
}) {
  const huidige = mapVanCv(eigen, r.id);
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

      {/* Verplaatsen zonder muis: dezelfde eigen mappen als in de boom links. */}
      <div className="@3xl:col-span-2">
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">
          Eigen map
        </p>
        {eigen.mappen.length > 0 ? (
          <>
            <Select
              key={`${r.id}-${huidige ?? ""}`}
              defaultValue={huidige ?? ""}
              onValueChange={(v) => verplaats(v || null)}
              aria-label="In welke eigen map staat dit CV?"
              className="max-w-[260px]"
            >
              <option value="">Geen eigen map</option>
              {eigen.mappen.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.naam}
                </option>
              ))}
            </Select>
            <p className="mt-1.5 text-[11.5px] text-ink-400">
              Alleen in deze browser en alleen voor jou — slepen in de lijst doet hetzelfde.
            </p>
          </>
        ) : (
          <p className="text-[12.5px] text-ink-500">
            Nog geen eigen mappen. Maak er links een met{" "}
            <Plus className="inline h-3.5 w-3.5 align-text-bottom text-ink-400" />; die staat dan
            alleen in deze browser.
          </p>
        )}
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
