"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search, Plus, ArrowRight, ArrowDown, ArrowUp, FileText, ExternalLink, Printer, AlertTriangle,
  Upload, Hash, Building2, CalendarDays, CalendarClock, Wallet, Briefcase, FilePlus2, Landmark,
  Percent, Files, Receipt, Users, Archive, FolderInput, type LucideIcon,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Initiaal, Pil, Weergaven, Eigenschap,
  LIJST_ICOON as ICOON, LIJST_TABEL, LIJST_TD as TD, LIJST_TH as TH,
} from "@/components/ui/lijst";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { sinds } from "@/lib/lijst";
import {
  WEERGAVEN, MAPPEN, SOORT_LABEL, SOORT_BADGE, inWeergave, statusPil, vervalPil, dossierSignaal,
  ontbreekt, zoekTekst, vervalRang, totalen, mapVan, mapTellers, vervalTellers, groepVan, tariefLabel,
  dekkingPil, plaatsingGaten, type ContractMap, type ContractRij, type PlaatsingDekking, type Weergave,
} from "@/lib/contracten-lijst";

type Sleutel = "naam" | "nummer" | "status" | "vervalt" | "laatsteWijziging";

/** Het aantal kolommen — de groepskop loopt er in één cel onderdoor. */
const KOLOMMEN = 10;

/** Het icoon per map: waar het stuk hoort, niet wat voor soort het is. */
const MAP_ICOON: Record<ContractMap, LucideIcon> = {
  personen: Users,
  bedrijven: Building2,
  offertes: Receipt,
  archief: Archive,
};

function waarde(r: ContractRij, k: Sleutel, nu: Date): string | number {
  if (k === "vervalt") return vervalRang(r, nu);
  if (k === "status") return statusPil(r).label;
  return r[k] ?? "";
}

/**
 * Contractenlijst v2: bovenaan de mappen per soort document (overeenkomsten van
 * opdracht, offertes, arbeidsovereenkomsten) met hun verval-tellertjes, daaronder
 * één regel per document plus een regel voor wie er nog géén heeft ("Nog op te
 * stellen"). Weergaven, zoeken met "/", sorteren, klik = snel-paneel met de
 * dossierstukken, dubbelklik = het document zelf. Binnen een map staan de regels
 * gebundeld per bedrijf (overeenkomsten/offertes) of per persoon
 * (arbeidsovereenkomsten); in "Alles" is de lijst vlak.
 */
export function ContractenTable({
  rijen,
  nu: nuIso,
  salarisVerborgen,
  magImporteren,
  beginZoek,
  beginMap,
  beginWeergave,
}: {
  rijen: ContractRij[];
  nu: string;
  /** Geen beheerder: het salaris van eigen personeel blijft afgeschermd. */
  salarisVerborgen: boolean;
  /** Alleen een beheerder mag bestaande mappen importeren. */
  magImporteren: boolean;
  /** ?q= uit de URL als beginstand, zodat oude links blijven werken. */
  beginZoek: string;
  /** ?map= uit de URL: de gekozen map, zodat de link deelbaar is. */
  beginMap: ContractMap | null;
  /** ?weergave= uit de URL — zo landt de melding "Contract vervalt" goed. */
  beginWeergave: Weergave;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [map, setMap] = useState<ContractMap | null>(beginMap);
  const [weergave, setWeergave] = useState<Weergave>(beginWeergave);
  const [q, setQ] = useState(beginZoek);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "laatsteWijziging", op: false });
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
  // `history.replaceState` werkt samen met de router: geen herlaad, geen
  // nieuwe stap in de geschiedenis bij elke klik op een map.
  useEffect(() => {
    const p = new URLSearchParams();
    if (map) p.set("map", map);
    if (weergave !== "alle") p.set("weergave", weergave);
    if (q.trim()) p.set("q", q.trim());
    const s = p.toString();
    window.history.replaceState(null, "", s ? `${pathname}?${s}` : pathname);
  }, [map, weergave, q, pathname]);

  const term = q.trim().toLowerCase();
  const inMap = (r: ContractRij) => !map || mapVan(r, nu) === map;
  const zichtbaar = useMemo(() => {
    const r = rijen.filter((x) => inMap(x) && inWeergave(x, weergave, nu) && (!term || zoekTekst(x).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k, nu);
      const vb = waarde(b, sort.k, nu);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Op naam, zodat dezelfde persoon bij elkaar blijft staan.
      return p !== 0 ? p * dir : a.naam.localeCompare(b.naam, "nl");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rijen, map, weergave, term, sort, nu]);

  // In een map bundelen we per bedrijf of per persoon. De groepen staan in de
  // volgorde waarin hun eerste regel langskomt, dus ze volgen de sortering mee:
  // sorteer je op Vervalt, dan staat het bedrijf met de eerste vervaldatum boven.
  const groepen = useMemo(() => {
    if (!map) return null;
    const uit: { naam: string; rijen: ContractRij[] }[] = [];
    for (const r of zichtbaar) {
      const naam = groepVan(r, nu);
      const bestaand = uit.find((g) => g.naam === naam);
      if (bestaand) bestaand.rijen.push(r);
      else uit.push({ naam, rijen: [r] });
    }
    return uit;
  }, [zichtbaar, map, nu]);

  const open = rijen.find((r) => r.sleutel === peek) ?? null;
  const som = useMemo(() => totalen(rijen, nu), [rijen, nu]);
  const tellers = useMemo(() => mapTellers(rijen, nu), [rijen, nu]);
  const naamKop =
    map === "bedrijven" ? "Bedrijf" : map === "offertes" ? "Offerte" : map === "personen" ? "Persoon" : "Naam";

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Contracten <span className="font-semibold text-ink-300">{som.documenten}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Alle stukken op één plek — overeenkomsten van opdracht, offertes en arbeidsovereenkomsten
            {som.tekenen > 0 && <> · <span className="font-semibold text-amber-700">{som.tekenen} te tekenen</span></>}
            {som.zonder > 0 && <> · <span className="font-semibold text-amber-700">{som.zonder} zonder contract</span></>}
            {" · klik op een rij voor het snel-paneel."}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {magImporteren && (
            <Link href="/contracten/import" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FolderInput className="h-4 w-4" /> Importeren
            </Link>
          )}
          <Link href="/contracten/timesheet" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> Urenstaat
          </Link>
          <Link href="/contracten/blanco" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> Blanco
          </Link>
          <Link href="/contracten/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Contract
          </Link>
        </div>
      </div>

      {/* Wat binnen een maand vervalt (of al voorbij is) staat bovenaan de pagina. */}
      {(som.verlopen > 0 || som.binnenkort > 0) && (
        <div className="px-6 pb-3">
          <button
            type="button"
            // Verlopen stukken staan in het archief: eerst terug naar "Alles",
            // anders kijk je in een map waar ze niet meer in zitten.
            onClick={() => {
              setMap(null);
              setWeergave("vervalt");
            }}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-left text-[13px] font-semibold",
              som.verlopen > 0
                ? "border-red-200 bg-red-50/70 text-red-800 hover:bg-red-50"
                : "border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-50",
            )}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">
              {som.verlopen > 0
                ? `${som.verlopen} ${som.verlopen === 1 ? "contract is" : "contracten zijn"} verlopen, maar ${som.verlopen === 1 ? "staat" : "staan"} nog als geldend`
                : `${som.binnenkort} ${som.binnenkort === 1 ? "contract vervalt" : "contracten vervallen"} binnen een maand`}
              {som.verlopen > 0 && som.binnenkort > 0 && ` · en ${som.binnenkort} vervalt binnen een maand`}
            </span>
            <span className="flex shrink-0 items-center gap-1 underline">
              Bekijk <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* De mappen: per soort document, met aantal en wat er (bijna) verlopen is. */}
      <div className="flex flex-wrap gap-2 px-6 pb-3.5">
        <MapTegel
          icoon={Files}
          label="Alles"
          uitleg="Alle soorten door elkaar"
          aantal={rijen.length}
          actief={map === null}
          kies={() => setMap(null)}
        />
        {MAPPEN.map((m) => (
          <MapTegel
            key={m.id}
            icoon={MAP_ICOON[m.id]}
            label={m.label}
            uitleg={m.uitleg}
            aantal={tellers[m.id].aantal}
            binnenkort={tellers[m.id].binnenkort}
            verlopen={tellers[m.id].verlopen}
            actief={map === m.id}
            kies={() => setMap(m.id)}
          />
        ))}
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({
            ...w,
            aantal: rijen.filter((r) => inMap(r) && inWeergave(r, w.id, nu)).length,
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
            placeholder="Zoek op naam, bedrijf, KvK of klant…"
            aria-label="Zoek contract"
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
        <table className={cn(LIJST_TABEL, "q4s-cards")}>
          <thead>
            <tr>
              <SortKop k="naam" label={naamKop} pl6 sort={sort} setSort={setSort} />
              <SortKop k="nummer" label="Nummer" sort={sort} setSort={setSort} />
              <th className={TH}>Klant / project</th>
              <th className={TH}>Plaatsingen</th>
              <th className={cn(TH, "text-right")}>Tarief</th>
              <SortKop k="status" label="Status" sort={sort} setSort={setSort} />
              <SortKop k="vervalt" label="Vervalt" sort={sort} setSort={setSort} />
              <th className={TH}>Dossier</th>
              <SortKop k="laatsteWijziging" label="Laatste wijziging" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {groepen
              ? groepen.map((g) => (
                  <Groep key={g.naam} naam={g.naam} rijen={g.rijen} nu={nu}>
                    {g.rijen.map((r) => (
                      <Rij
                        key={r.sleutel}
                        r={r}
                        nu={nu}
                        salarisVerborgen={salarisVerborgen}
                        gekozen={peek === r.sleutel}
                        kies={() => setPeek(r.sleutel)}
                        openen={() => router.push(r.href)}
                      />
                    ))}
                  </Groep>
                ))
              : zichtbaar.map((r) => (
                  <Rij
                    key={r.sleutel}
                    r={r}
                    nu={nu}
                    salarisVerborgen={salarisVerborgen}
                    gekozen={peek === r.sleutel}
                    kies={() => setPeek(r.sleutel)}
                    openen={() => router.push(r.href)}
                  />
                ))}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            Niets in deze map of weergave{term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length}
        {groepen && ` · ${groepen.length} ${groepen.length === 1 ? "groep" : "groepen"}`}
        <span className="max-md:hidden"> · dubbelklik op een rij opent het document</span>
      </div>

      {open && <SnelPaneel r={open} nu={nu} salarisVerborgen={salarisVerborgen} sluit={() => setPeek(null)} />}
    </div>
  );
}

/** Eén maptegel: icoon in een zacht vierkant, naam, aantal en de verval-tellers. */
function MapTegel({
  icoon: Icon,
  label,
  uitleg,
  aantal,
  binnenkort = 0,
  verlopen = 0,
  actief,
  kies,
}: {
  icoon: LucideIcon;
  label: string;
  uitleg: string;
  aantal: number;
  binnenkort?: number;
  verlopen?: number;
  actief: boolean;
  kies: () => void;
}) {
  return (
    <button
      type="button"
      onClick={kies}
      aria-pressed={actief}
      title={uitleg}
      className={cn(
        "flex min-w-[196px] flex-1 items-center gap-2.5 rounded-[10px] border bg-white px-3 py-2.5 text-left transition-colors",
        actief ? "border-ink-900 bg-ink-50/60" : "border-ink-200 hover:border-ink-400",
      )}
    >
      <span
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-lg [&_svg]:h-4 [&_svg]:w-4",
          actief ? "bg-ink-900 text-white" : "bg-ink-100 text-ink-600",
        )}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className="truncate text-[13px] font-semibold text-ink-900">{label}</span>
          <span className="text-[12px] font-semibold text-ink-400 tabular-nums">{aantal}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px]">
          {verlopen > 0 && <span className="font-semibold text-red-700">{verlopen} verlopen</span>}
          {binnenkort > 0 && <span className="font-semibold text-amber-700">{binnenkort} ≤ 30 d</span>}
          {verlopen === 0 && binnenkort === 0 && <span className="truncate text-ink-400">{uitleg}</span>}
        </span>
      </span>
    </button>
  );
}

/** De groepskop binnen een map, met het aantal en wat er (bijna) verloopt. */
function Groep({
  naam,
  rijen,
  nu,
  children,
}: {
  naam: string;
  rijen: ContractRij[];
  nu: Date;
  children: React.ReactNode;
}) {
  const { binnenkort, verlopen } = vervalTellers(rijen, nu);
  return (
    <>
      <tr>
        <th scope="colgroup" colSpan={KOLOMMEN} className="border-b border-ink-100 bg-ink-50 px-6 py-1.5 text-left">
          <span className="flex items-center gap-2 text-[12.5px] font-bold text-ink-700">
            <span className="truncate">{naam}</span>
            <span className="font-semibold text-ink-400 tabular-nums">{rijen.length}</span>
            {verlopen > 0 && <span className="font-semibold text-red-700">{verlopen} verlopen</span>}
            {binnenkort > 0 && <span className="font-semibold text-amber-700">{binnenkort} ≤ 30 d</span>}
          </span>
        </th>
      </tr>
      {children}
    </>
  );
}

/** Eén regel in de lijst. */
function Rij({
  r,
  nu,
  salarisVerborgen,
  gekozen,
  kies,
  openen,
}: {
  r: ContractRij;
  nu: Date;
  salarisVerborgen: boolean;
  gekozen: boolean;
  kies: () => void;
  openen: () => void;
}) {
  const st = statusPil(r);
  const ver = vervalPil(r, nu);
  const dos = dossierSignaal(r);
  const mist = ontbreekt(r);
  const badge = SOORT_BADGE[r.soort];
  const tarief = verborgen(r, salarisVerborgen) ? "••••" : r.tarief;
  return (
    <tr
      onClick={kies}
      onDoubleClick={openen}
      className={cn("group cursor-pointer", gekozen ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
    >
      <td data-label="Contract" className={cn(TD, "pl-6")}>
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.naam} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-ink-900">{r.naam}</span>
              {badge && (
                <span className="shrink-0 rounded bg-ink-100 px-1.5 text-[9.5px] font-bold tracking-wide text-ink-500 uppercase">
                  {badge}
                </span>
              )}
            </div>
            {r.sub && <div className="truncate text-[12px] font-medium text-ink-400">{r.sub}</div>}
          </div>
        </div>
      </td>
      <td data-label="Nummer" className={cn(TD, "text-ink-700")}>{r.nummer ?? <span className="text-ink-300">—</span>}</td>
      <td data-label="Klant / project" className={cn(TD, "max-w-[200px] truncate text-ink-700")}>
        {r.klant ?? <span className="text-ink-300">—</span>}
      </td>
      <td data-label="Plaatsingen" className={TD}>
        <Dekking plaatsingen={r.plaatsingen} />
      </td>
      <td data-label="Tarief" className={cn(TD, "text-right tabular-nums")}>{tarief ?? <span className="text-ink-300">—</span>}</td>
      <td data-label="Status" className={TD}>
        <Pil toon={st.toon}>{st.label}</Pil>
      </td>
      {/* Vervalt: de einddatum zelf en ernaast hoe lang het nog duurt. */}
      <td data-label="Vervalt" className={TD} title={r.start ? `Vanaf ${formatDate(r.start)}` : undefined}>
        <span className="flex items-center gap-2">
          {r.eind && <span className="text-ink-700 tabular-nums">{formatDate(r.eind)}</span>}
          <Pil toon={ver.toon}>{ver.label}</Pil>
        </span>
      </td>
      <td data-label="Dossier" className={TD} title={mist.length > 0 ? `Ontbreekt: ${mist.join(", ")}` : "Dossier is compleet"}>
        <Pil toon={dos.toon}>{dos.label}</Pil>
      </td>
      <td data-label="Laatste wijziging" className={cn(TD, "text-ink-500")}>{sinds(r.laatsteWijziging)}</td>
      <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
        {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
        <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {r.contractId ? (
            <Link href={`/contracten/${r.contractId}/print`} target="_blank" title="Printen" className={ICOON}>
              <Printer />
            </Link>
          ) : (
            <span />
          )}
          {r.nieuwHref ? (
            <Link href={r.nieuwHref} title="Nieuw contract, al ingevuld met zijn gegevens" className={ICOON}>
              <FilePlus2 />
            </Link>
          ) : (
            <span />
          )}
          <Link href={r.href} title={r.contractId ? "Contract openen" : "Openen"} className={ICOON}>
            <ArrowRight />
          </Link>
        </span>
      </td>
    </tr>
  );
}

/**
 * Per lopende plaatsing twee tekens: P = de overeenkomst MET de persoon, K = die
 * VAN de klant. Allebei nodig, dus allebei zichtbaar — ook bij iemand die bij
 * twee klanten zit.
 */
function Dekking({ plaatsingen }: { plaatsingen: PlaatsingDekking[] }) {
  if (plaatsingen.length === 0) return <span className="text-ink-300">—</span>;
  const gaten = plaatsingGaten(plaatsingen);
  return (
    <span className="flex items-center gap-1.5">
      {plaatsingen.slice(0, 2).map((p) => {
        const persoon = dekkingPil(p.persoon);
        const klantstuk = dekkingPil(p.klantstuk);
        return (
          <span
            key={p.id}
            className="flex items-center gap-0.5"
            title={`${p.titel}${p.klant ? ` bij ${p.klant}` : ""} — overeenkomst met de persoon: ${persoon.label} · overeenkomst met de klant: ${klantstuk.label}`}
          >
            <Pil toon={persoon.toon}>P</Pil>
            <Pil toon={klantstuk.toon}>K</Pil>
          </span>
        );
      })}
      {plaatsingen.length > 2 && (
        <span className="text-[11.5px] font-semibold text-ink-400">+{plaatsingen.length - 2}</span>
      )}
      {gaten > 0 && <span className="text-[11.5px] font-semibold text-amber-700">{gaten} open</span>}
    </span>
  );
}

/** Het salaris van loondienst blijft afgeschermd voor wie geen beheerder is. */
function verborgen(r: ContractRij, salarisVerborgen: boolean): boolean {
  return salarisVerborgen && (r.soort === "personeel" || r.soort === "arbeid");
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
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k !== "laatsteWijziging" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({
  r,
  nu,
  salarisVerborgen,
  sluit,
}: {
  r: ContractRij;
  nu: Date;
  salarisVerborgen: boolean;
  sluit: () => void;
}) {
  const st = statusPil(r);
  const ver = vervalPil(r, nu);
  const mist = ontbreekt(r);
  const tarief = verborgen(r, salarisVerborgen) ? "••••" : r.tarief;
  return (
    <ZijPaneel
      titel={r.naam}
      sub={[r.sub, SOORT_LABEL[r.soort]].filter(Boolean).join(" · ")}
      icoon={<Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />}
      volledigHref={r.href}
      sluit={sluit}
      acties={
        <>
          {r.contractId && (
            <Link href={`/contracten/${r.contractId}/print`} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Printer className="h-4 w-4" /> Printen
            </Link>
          )}
          {r.nieuwHref && (
            <Link href={r.nieuwHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FilePlus2 className="h-4 w-4" /> Nieuw contract
            </Link>
          )}
          <Link href={r.href} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            {r.contractId ? "Open contract" : "Openen"} <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 @3xl:col-span-2">
        <Pil toon={st.toon}>{st.label}</Pil>
        <Pil toon={ver.toon}>{ver.label}</Pil>
      </div>

      <div>
        <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">
          {SOORT_LABEL[r.soort]}
        </p>
        <Eigenschap icoon={<Hash />} label="Nummer">{r.nummer}</Eigenschap>
        <Eigenschap icoon={<Briefcase />} label="Klant / project">{r.klant}</Eigenschap>
        <Eigenschap icoon={<Wallet />} label={tariefLabel(r.soort)}>{tarief}</Eigenschap>
        <Eigenschap icoon={<CalendarDays />} label="Start">{r.start ? formatDate(r.start) : null}</Eigenschap>
        <Eigenschap icoon={<CalendarClock />} label="Vervalt">
          {r.eind ? `${formatDate(r.eind)} · ${ver.label}` : r.duur?.trim() || null}
        </Eigenschap>
      </div>

      {r.plaatsingen.length > 0 && (
        <div className="@3xl:col-span-2">
          <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
            Lopende plaatsingen
            <span className="font-semibold text-ink-400">{r.plaatsingen.length}</span>
          </p>
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
            {r.plaatsingen.map((p) => {
              const persoon = dekkingPil(p.persoon);
              const klantstuk = dekkingPil(p.klantstuk);
              return (
                <li key={p.id} className="px-3 py-2 text-[13px]">
                  <div className="truncate font-semibold text-ink-900">
                    {p.titel}
                    {p.klant && <span className="font-medium text-ink-400"> · {p.klant}</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-500">
                    <span className="flex items-center gap-1.5">
                      Met de persoon <Pil toon={persoon.toon}>{persoon.label}</Pil>
                    </span>
                    <span className="flex items-center gap-1.5">
                      Met de klant <Pil toon={klantstuk.toon}>{klantstuk.label}</Pil>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {(r.soort === "zzp" || r.soort === "los") && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Opdrachtnemer</p>
          <Eigenschap icoon={<Building2 />} label="Bedrijf">{r.sub}</Eigenschap>
          <Eigenschap icoon={<Landmark />} label="KvK">{r.kvk}</Eigenschap>
          <Eigenschap icoon={<Percent />} label="Soort">{SOORT_LABEL[r.soort]}</Eigenschap>
        </div>
      )}

      {/* De stukken van het dossier krijgen in breed formaat de volle breedte. */}
      <div className="@3xl:col-span-2">
        <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
          Dossierstukken
          {mist.length > 0 ? (
            <span className="font-semibold text-amber-700">{mist.length} ontbreekt</span>
          ) : (
            <span className="font-semibold text-emerald-700">compleet</span>
          )}
        </p>
        {mist.length > 0 && (
          <p className="mb-2 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] text-ink-700">
            Nog nodig: {mist.join(" · ")}
          </p>
        )}
        {r.bestanden.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">
            Nog niets geüpload.
          </p>
        ) : (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
            {r.bestanden.map((b) => (
              <li key={b.id}>
                <a
                  href={b.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50"
                >
                  <FileText className="h-4 w-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{b.titel}</span>
                  <span className="text-[11.5px] text-ink-400">{b.soort}</span>
                  <span className="text-ink-400 tabular-nums">{formatDate(b.wanneer)}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                </a>
              </li>
            ))}
          </ul>
        )}
        {r.uploadHref && (
          <Link
            href={r.uploadHref}
            className={buttonVariants({ variant: "outline", size: "sm", className: "mt-2" })}
          >
            <Upload className="h-4 w-4" /> Bestand uploaden
          </Link>
        )}
      </div>
    </ZijPaneel>
  );
}
