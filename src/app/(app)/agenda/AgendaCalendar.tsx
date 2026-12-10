"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Briefcase,
  Cake,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Coins,
  FileSignature,
  Hourglass,
  ListChecks,
  ListTodo,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plane,
  Plus,
  PartyPopper,
  Receipt,
  RotateCcw,
  Thermometer,
  Trash2,
  Trophy,
  User,
  UserCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn, formatDate, getISOWeek } from "@/lib/utils";
import { buttonVariants, BEWERK_ICOON, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { StatusBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { Eigenschap } from "@/components/ui/lijst";
import { EVENT_TYPES, EVENT_STATUSES, type BadgeColor } from "@/lib/domain";
import {
  AFSPRAAK_LAGEN,
  LAGEN,
  laagVan,
  perDag,
  tellingen,
  uitDagKey,
  type AgendaItem,
  type BronAfspraak,
  type IcoonNaam,
  type LaagId,
  type Venster,
} from "@/lib/agenda-lagen";
import { quickCreateEvent, setEventStatus, deleteEventStay } from "./actions";

// ---------------------------------------------------------------------------
// DE KALENDER van de agenda-pagina. Alles wat erin staat komt als één lijst
// `AgendaItem[]` binnen uit `src/lib/agenda-lagen.ts` — deze component beslist
// alleen hoe het eruitziet: Maand · Week · Lijst, de filterchips per laag
// (onthouden in localStorage), "Iedereen / Alleen ik" en de strook met wat er
// vandaag en deze week speelt.
//
// Klik op een item = het gedeelde snel-paneel (`ui/zij-paneel`); klik op een
// dagnummer = de dagplanning; klik op een lege plek in een dagvakje = snel een
// afspraak toevoegen (zoals het was).
// ---------------------------------------------------------------------------

/** Het icoon per laag-icoonnaam; de lagen zelf staan in `agenda-lagen.ts`. */
const ICOON: Record<IcoonNaam, LucideIcon> = {
  afspraak: CalendarDays,
  outlook: Mail,
  telefoon: Phone,
  bezoek: Briefcase,
  interview: UserCheck,
  tedoen: AlertTriangle,
  taak: ListTodo,
  afwezig: Plane,
  ziek: Thermometer,
  verjaardag: Cake,
  feestdag: PartyPopper,
  contract: FileSignature,
  proeftijd: Hourglass,
  certificaat: Award,
  plaatsing: Briefcase,
  evaluatie: ClipboardCheck,
  factuur: Receipt,
  betaaldag: Coins,
  urenstaat: Clock,
  jubileum: Trophy,
};

/** Kalenderbalk: bleke vulling met een gekleurde linkerrand. */
const BAR: Record<BadgeColor, string> = {
  slate: "bg-ink-50 text-ink-700 border-ink-400 hover:bg-ink-100",
  blue: "bg-blue-50 text-blue-800 border-blue-500 hover:bg-blue-100",
  green: "bg-emerald-50 text-emerald-800 border-emerald-500 hover:bg-emerald-100",
  amber: "bg-amber-50 text-amber-800 border-amber-500 hover:bg-amber-100",
  red: "bg-red-50 text-red-800 border-red-500 hover:bg-red-100",
  violet: "bg-violet-50 text-violet-800 border-violet-500 hover:bg-violet-100",
  cyan: "bg-cyan-50 text-cyan-800 border-cyan-500 hover:bg-cyan-100",
  orange: "bg-orange-50 text-orange-800 border-orange-500 hover:bg-orange-100",
};
const DOT: Record<BadgeColor, string> = {
  slate: "bg-ink-400",
  blue: "bg-blue-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
  cyan: "bg-cyan-500",
  orange: "bg-orange-500",
};
const VLAK: Record<BadgeColor, string> = {
  slate: "bg-ink-100 text-ink-600",
  blue: "bg-blue-100 text-blue-700",
  green: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  red: "bg-red-100 text-red-700",
  violet: "bg-violet-100 text-violet-700",
  cyan: "bg-cyan-100 text-cyan-700",
  orange: "bg-orange-100 text-orange-700",
};

const WEEKDAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];
// Tijd afgerond op het kwartier — geen native minuut-voor-minuut wheel.
const UREN = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTEN = ["00", "15", "30", "45"];
const dagKop = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long" });
const dagKort = new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short" });

/** "maandag 7 juli" voor een "YYYY-MM-DD"-sleutel. */
function dagLabel(dag: string): string {
  return dagKop.format(uitDagKey(dag));
}

/** Relatief label: "Vandaag" / "Morgen" / "Gisteren", of niets. */
function relatief(dag: string, vandaag: string): string | null {
  const verschil = Math.round((uitDagKey(dag).getTime() - uitDagKey(vandaag).getTime()) / 86_400_000);
  return verschil === 0 ? "Vandaag" : verschil === 1 ? "Morgen" : verschil === -1 ? "Gisteren" : null;
}

// --- Onthouden keuzes (de opslag kan geblokkeerd zijn: dan gewoon standaard) --

const SLEUTEL_UIT = "q4s-agenda-lagen-uit";
const SLEUTEL_WEERGAVE = "q4s-agenda-weergave";
const SLEUTEL_IK = "q4s-agenda-alleen-ik";

function lees(sleutel: string): string | null {
  try {
    return window.localStorage.getItem(sleutel);
  } catch {
    return null;
  }
}
function bewaar(sleutel: string, waarde: string) {
  try {
    window.localStorage.setItem(sleutel, waarde);
  } catch {
    // Privémodus: dan onthouden we het deze keer niet.
  }
}

export type Weergave = "maand" | "week" | "lijst";
const WEERGAVEN: { id: Weergave; label: string; icoon: LucideIcon }[] = [
  { id: "maand", label: "Maand", icoon: CalendarDays },
  { id: "week", label: "Week", icoon: ListChecks },
  { id: "lijst", label: "Lijst", icoon: ListTodo },
];

type Nieuw = { dag: string; rect: DOMRect };

export function AgendaCalendar({
  maandLabel,
  vorigeHref,
  volgendeHref,
  vandaagHref,
  weken,
  maandNummer,
  vandaag,
  items,
  afspraken,
  mij,
  lagen,
}: {
  maandLabel: string;
  vorigeHref: string;
  volgendeHref: string;
  vandaagHref: string;
  /** De dagsleutels van het zichtbare rooster, per week. */
  weken: string[][];
  /** 0-based maand, voor "hoort deze dag bij deze maand". */
  maandNummer: number;
  vandaag: string;
  items: AgendaItem[];
  /** De afspraken zelf, voor het snel-paneel (bewerken/afronden/verwijderen). */
  afspraken: BronAfspraak[];
  /** De medewerker achter de ingelogde gebruiker, of null als die er niet is. */
  mij: string | null;
  /** De lagen die deze gebruiker mag zien (uit zijn werkplek-rechten). */
  lagen: LaagId[];
}) {
  const [weergave, setWeergave] = React.useState<Weergave>("maand");
  const [uit, setUit] = React.useState<LaagId[]>([]);
  const [alleenIk, setAlleenIk] = React.useState(false);
  const [weekIndex, setWeekIndex] = React.useState(() =>
    Math.max(0, weken.findIndex((w) => w.includes(vandaag))),
  );
  const [open, setOpen] = React.useState<string | null>(null);
  const [nieuw, setNieuw] = React.useState<Nieuw | null>(null);

  // De keuzes pas ná de eerste render inlezen: de server weet niets van
  // localStorage, dus anders loopt de HTML uiteen met de browser.
  React.useEffect(() => {
    const w = lees(SLEUTEL_WEERGAVE);
    if (w === "maand" || w === "week" || w === "lijst") setWeergave(w);
    const u = lees(SLEUTEL_UIT);
    if (u) setUit(u.split(",").filter((x): x is LaagId => LAGEN.some((l) => l.id === x)));
    if (lees(SLEUTEL_IK) === "1") setAlleenIk(true);
  }, []);

  const kiesWeergave = (w: Weergave) => {
    setWeergave(w);
    bewaar(SLEUTEL_WEERGAVE, w);
  };
  const wisselLaag = (id: LaagId) => {
    setUit((oud) => {
      const nieuwUit = oud.includes(id) ? oud.filter((x) => x !== id) : [...oud, id];
      bewaar(SLEUTEL_UIT, nieuwUit.join(","));
      return nieuwUit;
    });
  };
  const alleenDeze = (ids: readonly LaagId[]) => {
    const nieuwUit = lagen.filter((l) => !ids.includes(l));
    setUit(nieuwUit);
    bewaar(SLEUTEL_UIT, nieuwUit.join(","));
    kiesWeergave("lijst");
  };
  const allesAan = () => {
    setUit([]);
    bewaar(SLEUTEL_UIT, "");
  };
  const kiesIk = (aan: boolean) => {
    setAlleenIk(aan);
    bewaar(SLEUTEL_IK, aan ? "1" : "0");
  };

  const mag = React.useMemo(() => new Set(lagen), [lagen]);
  // Wat de gebruiker mag zien (rechten), vóór de chips — zo blijven de
  // aantallen op de chips staan ook als een laag uit staat.
  const toegestaan = React.useMemo(
    () => items.filter((it) => mag.has(it.laag) && (!alleenIk || !mij || it.persoonId === null || it.persoonId === mij)),
    [items, mag, alleenIk, mij],
  );
  const zichtbaar = React.useMemo(() => toegestaan.filter((it) => !uit.includes(it.laag)), [toegestaan, uit]);

  const venster: Venster = React.useMemo(
    () => ({ van: weken[0][0], tot: weken[weken.length - 1][6] }),
    [weken],
  );
  const dagen = React.useMemo(() => perDag(zichtbaar, venster), [zichtbaar, venster]);
  const som = React.useMemo(() => tellingen(zichtbaar, vandaag), [zichtbaar, vandaag]);

  // Chips: alleen de lagen waar deze maand iets in zit.
  const chips = React.useMemo(() => {
    const telling = new Map<LaagId, number>();
    for (const it of toegestaan) telling.set(it.laag, (telling.get(it.laag) ?? 0) + 1);
    return LAGEN.filter((l) => mag.has(l.id) && telling.has(l.id)).map((l) => ({
      ...l,
      aantal: telling.get(l.id) ?? 0,
      aan: !uit.includes(l.id),
    }));
  }, [toegestaan, mag, uit]);

  const gekozen = zichtbaar.find((it) => it.sleutel === open) ?? null;
  const afspraakVan = (it: AgendaItem | null) =>
    it && it.laag === "afspraak" ? (afspraken.find((a) => `afspraak:${a.id}` === it.sleutel) ?? null) : null;

  const week = weken[Math.min(weekIndex, weken.length - 1)] ?? weken[0];

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-sm">
      <VandaagStrook som={som} vandaag={vandaag} alleenDeze={alleenDeze} />

      {/* Werkbalk: links navigatie + maand, rechts de weergave */}
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-4 py-3">
        <div className="flex items-center gap-1">
          <Link
            href={vorigeHref}
            aria-label="Vorige maand"
            className={buttonVariants({ variant: "ghost", size: "sm", className: "w-8 px-0" })}
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <Link href={vandaagHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Vandaag
          </Link>
          <Link
            href={volgendeHref}
            aria-label="Volgende maand"
            className={buttonVariants({ variant: "ghost", size: "sm", className: "w-8 px-0" })}
          >
            <ChevronRight className="h-5 w-5" />
          </Link>
          <h2 className="ml-2 text-base font-semibold capitalize text-ink-900">{maandLabel}</h2>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {/* Iedereen / Alleen ik — alleen zinvol als we weten wie je bent. */}
          {mij && (
            <div className={SEGMENT_GROEP}>
              <button type="button" onClick={() => kiesIk(false)} className={segmentVariants(!alleenIk)}>
                Iedereen
              </button>
              <button type="button" onClick={() => kiesIk(true)} className={segmentVariants(alleenIk)}>
                <User /> Alleen ik
              </button>
            </div>
          )}
          <div className={SEGMENT_GROEP}>
            {WEERGAVEN.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => kiesWeergave(w.id)}
                aria-pressed={weergave === w.id}
                className={segmentVariants(weergave === w.id)}
              >
                <w.icoon /> {w.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filterchips per laag */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-100 px-4 py-2.5">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => wisselLaag(c.id)}
              aria-pressed={c.aan}
              title={c.aan ? `${c.label} verbergen` : `${c.label} tonen`}
              className={cn(
                "inline-flex h-[26px] items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] font-semibold transition-colors",
                c.aan
                  ? "border-ink-200 bg-white text-ink-800 hover:border-ink-300"
                  : "border-transparent bg-ink-50 text-ink-400 hover:text-ink-600",
              )}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", c.aan ? DOT[c.kleur] : "bg-ink-300")} />
              {c.label}
              <span className="text-[11px] font-medium text-ink-400 tabular-nums">{c.aantal}</span>
            </button>
          ))}
          {uit.length > 0 && (
            <button
              type="button"
              onClick={allesAan}
              className="ml-1 text-[12.5px] font-semibold text-brand-700 hover:underline"
            >
              Alles tonen
            </button>
          )}
        </div>
      )}

      {weergave === "week" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-2.5">
          <span className="text-[12.5px] font-semibold text-ink-500">Week</span>
          <div className={SEGMENT_GROEP}>
            {weken.map((w, i) => (
              <button
                key={w[0]}
                type="button"
                onClick={() => setWeekIndex(i)}
                aria-pressed={i === Math.min(weekIndex, weken.length - 1)}
                className={segmentVariants(i === Math.min(weekIndex, weken.length - 1))}
              >
                {getISOWeek(uitDagKey(w[0]))}
              </button>
            ))}
          </div>
          <span className="text-[12.5px] text-ink-400">
            {dagKort.format(uitDagKey(week[0]))} – {dagKort.format(uitDagKey(week[6]))}
          </span>
        </div>
      )}

      {weergave === "maand" ? (
        <MaandRooster
          weken={weken}
          maandNummer={maandNummer}
          vandaag={vandaag}
          dagen={dagen}
          onItem={(it) => setOpen(it.sleutel)}
          onNieuw={(dag, el) => setNieuw({ dag, rect: el.getBoundingClientRect() })}
        />
      ) : weergave === "week" ? (
        <WeekRooster week={week} vandaag={vandaag} dagen={dagen} onItem={(it) => setOpen(it.sleutel)} />
      ) : (
        <AgendaLijst
          weken={weken}
          dagen={dagen}
          vandaag={vandaag}
          onItem={(it) => setOpen(it.sleutel)}
        />
      )}

      {/* Snel-paneel van het aangeklikte item */}
      {gekozen && (
        <ZijPaneel
          titel={gekozen.titel}
          sub={[relatief(gekozen.dag, vandaag) ?? dagLabel(gekozen.dag), gekozen.tijd].filter(Boolean).join(" · ")}
          icoon={<LaagVlak item={gekozen} />}
          volledigHref={gekozen.href}
          acties={<PaneelActies item={gekozen} afspraak={afspraakVan(gekozen)} sluit={() => setOpen(null)} />}
          sluit={() => setOpen(null)}
        >
          <PaneelInhoud item={gekozen} afspraak={afspraakVan(gekozen)} vandaag={vandaag} />
        </ZijPaneel>
      )}

      {/* Snel toevoegen op een dag */}
      {nieuw && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setNieuw(null)} aria-hidden />
          <div
            style={ankerStijl(nieuw.rect)}
            className="fixed z-50 w-80 max-w-[calc(100vw-1rem)] overflow-visible rounded-xl border border-ink-200 bg-white p-4 shadow-xl"
          >
            <NieuwPopover dag={nieuw.dag} sluit={() => setNieuw(null)} />
          </div>
        </>
      )}
    </div>
  );
}

/** Vaste positie vlak bij het aangeklikte vakje, binnen het scherm geklemd. */
function ankerStijl(rect: DOMRect): React.CSSProperties {
  const B = 320;
  const H = 336;
  const left = Math.min(Math.max(rect.left, 8), Math.max(8, window.innerWidth - B - 8));
  const top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - H - 8));
  return { top, left };
}

// ===========================================================================
// De strook "Vandaag & deze week"
// ===========================================================================

function VandaagStrook({
  som,
  vandaag,
  alleenDeze,
}: {
  som: ReturnType<typeof tellingen>;
  vandaag: string;
  alleenDeze: (ids: readonly LaagId[]) => void;
}) {
  const cellen: { label: string; aantal: number; leeg: string; lagen: readonly LaagId[]; kleur: BadgeColor }[] = [
    { label: "Op te pakken", aantal: som.teDoen, leeg: "niets open", lagen: ["tedoen", "taak"], kleur: "red" },
    { label: "Afspraken vandaag", aantal: som.afspraken, leeg: "geen afspraken", lagen: AFSPRAAK_LAGEN, kleur: "blue" },
    { label: "Afwezig", aantal: som.weekAfwezig, leeg: "iedereen aanwezig", lagen: ["afwezig"], kleur: "green" },
    { label: "Jarig deze week", aantal: som.weekJarig, leeg: "niemand jarig", lagen: ["verjaardag"], kleur: "violet" },
    { label: "Vervalt deze week", aantal: som.weekVervalt, leeg: "niets vervalt", lagen: ["contract", "certificaat", "factuur", "betaaldag", "plaatsing", "evaluatie", "urenstaat", "interview", "feestdag", "jubileum"], kleur: "amber" },
  ];
  return (
    <div className="flex flex-wrap items-stretch gap-px bg-ink-100">
      <div className="flex min-w-[150px] flex-1 items-center gap-2 bg-white px-4 py-3">
        <Clock className="h-4 w-4 shrink-0 text-brand-600" />
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-ink-500">Vandaag</div>
          <div className="truncate text-[13.5px] font-bold capitalize text-ink-900">{dagLabel(vandaag)}</div>
        </div>
      </div>
      {cellen.map((c) => (
        <button
          key={c.label}
          type="button"
          onClick={() => alleenDeze(c.lagen)}
          title={`Alleen ${c.label.toLowerCase()} in de lijst`}
          className="min-w-[132px] flex-1 bg-white px-4 py-3 text-left transition-colors hover:bg-ink-50"
        >
          <div className="truncate text-[12px] font-semibold text-ink-500">{c.label}</div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", c.aantal > 0 ? DOT[c.kleur] : "bg-ink-200")} />
            <span
              className={cn(
                "truncate tabular-nums",
                c.aantal > 0 ? "text-[15px] font-bold text-ink-900" : "text-[12.5px] font-medium text-ink-400",
              )}
            >
              {c.aantal > 0 ? c.aantal : c.leeg}
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}

// ===========================================================================
// Maand
// ===========================================================================

function MaandRooster({
  weken,
  maandNummer,
  vandaag,
  dagen,
  onItem,
  onNieuw,
}: {
  weken: string[][];
  maandNummer: number;
  vandaag: string;
  dagen: Map<string, AgendaItem[]>;
  onItem: (it: AgendaItem) => void;
  onNieuw: (dag: string, el: HTMLElement) => void;
}) {
  const MAX = 3;
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-7 border-b border-ink-100 bg-ink-50 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-500">
        {WEEKDAGEN.map((w) => (
          <div key={w} className="py-2">
            {w}
          </div>
        ))}
      </div>
      <div className="divide-y divide-ink-100">
        {weken.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 divide-x divide-ink-100">
            {week.map((dag) => {
              const [, mm, dd] = dag.split("-").map(Number);
              const inMaand = mm - 1 === maandNummer;
              const isVandaag = dag === vandaag;
              const rij = dagen.get(dag) ?? [];
              const tonen = rij.slice(0, MAX);
              const rest = rij.length - tonen.length;
              return (
                <div key={dag} className={cn("group relative min-h-[132px]", inMaand ? "bg-white" : "bg-ink-50/60")}>
                  {/* Klik op lege ruimte → snel toevoegen */}
                  <button
                    type="button"
                    aria-label={`Snel afspraak toevoegen op ${dag}`}
                    onClick={(e) => onNieuw(dag, e.currentTarget)}
                    className="absolute inset-0 z-0 transition-colors hover:bg-ink-50"
                  />
                  <div className="pointer-events-none relative z-10 p-1.5">
                    <div className="flex items-center justify-between px-1">
                      <Plus className="h-3.5 w-3.5 text-ink-300 opacity-0 transition-opacity group-hover:opacity-100" />
                      <Link
                        href={`/agenda/dag/${dag}`}
                        aria-label={`Dagplanning ${dag}`}
                        className={cn(
                          "pointer-events-auto flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums transition-colors",
                          isVandaag
                            ? "bg-ink-900 text-white"
                            : inMaand
                              ? "text-ink-700 hover:bg-ink-100"
                              : "text-ink-400 hover:bg-ink-100",
                        )}
                      >
                        {dd}
                      </Link>
                    </div>

                    <div className="mt-1 space-y-1">
                      {tonen.map((it) => (
                        <Balk key={it.sleutel} item={it} onItem={onItem} />
                      ))}
                      {rest > 0 && (
                        <Link
                          href={`/agenda/dag/${dag}`}
                          className="pointer-events-auto block px-1.5 text-[11px] font-medium text-ink-400 hover:text-brand-700"
                        >
                          +{rest} meer
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Eén item als balkje in een dagvakje. */
function Balk({ item, onItem }: { item: AgendaItem; onItem: (it: AgendaItem) => void }) {
  const Icoon = ICOON[item.icoon];
  const kleur = item.telaat ? "red" : item.kleur;
  return (
    <button
      type="button"
      title={[item.titel, item.sub, item.tijd].filter(Boolean).join(" · ")}
      onClick={() => onItem(item)}
      className={cn(
        "pointer-events-auto flex w-full items-center gap-1 truncate rounded-sm border-l-2 px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors",
        BAR[kleur],
        item.gedaan && "line-through opacity-60",
      )}
    >
      <Icoon className="h-3 w-3 shrink-0" />
      {item.tijd && <span className="shrink-0 tabular-nums opacity-70">{item.tijd.slice(0, 5)}</span>}
      <span className="truncate">{item.titel}</span>
    </button>
  );
}

// ===========================================================================
// Week
// ===========================================================================

function WeekRooster({
  week,
  vandaag,
  dagen,
  onItem,
}: {
  week: string[];
  vandaag: string;
  dagen: Map<string, AgendaItem[]>;
  onItem: (it: AgendaItem) => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 divide-y divide-ink-100 sm:grid-cols-7 sm:divide-x sm:divide-y-0">
      {week.map((dag) => {
        const rij = dagen.get(dag) ?? [];
        const [, , dd] = dag.split("-").map(Number);
        const isVandaag = dag === vandaag;
        return (
          <div key={dag} className={cn("min-h-[220px] min-w-0 p-2", isVandaag && "bg-brand-50/40")}>
            <div className="mb-2 flex items-center gap-1.5 px-0.5">
              <span className="text-[11px] font-semibold uppercase text-ink-400">
                {WEEKDAGEN[(uitDagKey(dag).getDay() + 6) % 7]}
              </span>
              <Link
                href={`/agenda/dag/${dag}`}
                aria-label={`Dagplanning ${dag}`}
                className={cn(
                  "flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums transition-colors",
                  isVandaag ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-100",
                )}
              >
                {dd}
              </Link>
            </div>
            <div className="space-y-1">
              {rij.length === 0 ? (
                <p className="px-1 text-[11.5px] text-ink-300">—</p>
              ) : (
                rij.map((it) => <Balk key={it.sleutel} item={it} onItem={onItem} />)
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ===========================================================================
// Lijst
// ===========================================================================

function AgendaLijst({
  weken,
  dagen,
  vandaag,
  onItem,
}: {
  weken: string[][];
  dagen: Map<string, AgendaItem[]>;
  vandaag: string;
  onItem: (it: AgendaItem) => void;
}) {
  const rijen = weken
    .flat()
    .map((dag) => [dag, dagen.get(dag) ?? []] as const)
    .filter(([, rij]) => rij.length > 0);

  if (rijen.length === 0) {
    return <p className="px-4 py-16 text-center text-sm text-ink-400">Niets gepland in deze maand.</p>;
  }

  return (
    <div className="space-y-6 px-3 py-4 sm:px-5 sm:py-6">
      {rijen.map(([dag, rij]) => {
        const rel = relatief(dag, vandaag);
        return (
          <div key={dag}>
            <div className="mb-2 flex items-baseline gap-2 px-1 text-xs font-semibold uppercase tracking-wide">
              {rel && <span className={rel === "Vandaag" ? "text-brand-700" : "text-ink-700"}>{rel}</span>}
              <span className="capitalize text-ink-400">{dagLabel(dag)}</span>
            </div>
            <ul className="space-y-2">
              {rij.map((it) => {
                const Icoon = ICOON[it.icoon];
                const laag = laagVan(it.laag);
                return (
                  <li key={it.sleutel}>
                    <button
                      type="button"
                      onClick={() => onItem(it)}
                      className="flex w-full items-center gap-3 rounded-xl border border-ink-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:border-ink-300 hover:bg-ink-50"
                    >
                      <div className="w-16 shrink-0">
                        <div
                          className={cn(
                            "text-sm font-semibold tabular-nums",
                            it.telaat ? "text-red-600" : "text-ink-900",
                          )}
                        >
                          {it.tijd ?? (it.telaat ? "te laat" : "hele dag")}
                        </div>
                        {it.totDag !== it.dag && (
                          <div className="text-xs text-ink-400">t/m {formatDate(uitDagKey(it.totDag))}</div>
                        )}
                      </div>
                      <Icoon className={cn("h-4 w-4 shrink-0", it.telaat ? "text-red-600" : "text-ink-400")} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "truncate text-sm font-semibold text-ink-900",
                              it.gedaan && "text-ink-400 line-through",
                            )}
                          >
                            {it.titel}
                          </span>
                          <span
                            className={cn(
                              "inline-flex h-[20px] items-center rounded-full px-2 text-[11.5px] font-semibold",
                              VLAK[it.telaat ? "red" : it.kleur],
                            )}
                          >
                            {laag.label}
                          </span>
                        </div>
                        {it.sub && <div className="mt-0.5 truncate text-xs text-ink-500">{it.sub}</div>}
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-ink-300" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// ===========================================================================
// Het snel-paneel
// ===========================================================================

/** Het gekleurde vierkantje met het laag-icoon, links in de paneelkop. */
function LaagVlak({ item }: { item: AgendaItem }) {
  const Icoon = ICOON[item.icoon];
  return (
    <span
      aria-hidden
      className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[11px]", VLAK[item.telaat ? "red" : item.kleur])}
    >
      <Icoon className="h-5 w-5" />
    </span>
  );
}

function PaneelActies({
  item,
  afspraak,
  sluit,
}: {
  item: AgendaItem;
  afspraak: BronAfspraak | null;
  sluit: () => void;
}) {
  if (!afspraak) {
    return item.href ? (
      <Link href={item.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
        Openen
      </Link>
    ) : null;
  }
  const klaar = afspraak.status === "DONE";
  return (
    <>
      <Link href={`/agenda/${afspraak.id}/bewerken`} className={BEWERK_ICOON} title="Bewerken" aria-label="Bewerken">
        <Pencil className="h-4 w-4" />
      </Link>
      <form
        action={async (fd) => {
          await setEventStatus(fd);
          sluit();
        }}
      >
        <input type="hidden" name="id" value={afspraak.id} />
        <input type="hidden" name="status" value={klaar ? "PLANNED" : "DONE"} />
        <SubmitButton size="sm" variant={klaar ? "outline" : "success"} pendingLabel="…">
          {klaar ? (
            <>
              <RotateCcw className="h-4 w-4" /> Heropenen
            </>
          ) : (
            <>
              <Check className="h-4 w-4" /> Afgerond
            </>
          )}
        </SubmitButton>
      </form>
      <form
        action={async (fd) => {
          await deleteEventStay(fd);
          sluit();
        }}
        onSubmit={(e) => {
          if (!window.confirm(`Afspraak "${afspraak.titel}" verwijderen?`)) e.preventDefault();
        }}
        className="ml-auto"
      >
        <input type="hidden" name="id" value={afspraak.id} />
        <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label="Verwijderen">
          <Trash2 className="h-4 w-4" />
        </SubmitButton>
      </form>
    </>
  );
}

function PaneelInhoud({
  item,
  afspraak,
  vandaag,
}: {
  item: AgendaItem;
  afspraak: BronAfspraak | null;
  vandaag: string;
}) {
  const laag = laagVan(item.laag);
  return (
    <>
      <div className="@3xl:col-span-2">
        {item.telaat && (
          <p className="mb-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" /> Dit vraagt nu aandacht.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex h-[22px] items-center rounded-full px-2 text-[12px] font-semibold",
              VLAK[item.kleur],
            )}
          >
            {laag.label}
          </span>
          {afspraak && <StatusBadge options={EVENT_TYPES} value={afspraak.soort} />}
          {afspraak && afspraak.status !== "PLANNED" && (
            <StatusBadge options={EVENT_STATUSES} value={afspraak.status} />
          )}
        </div>
      </div>

      <div>
        <Eigenschap icoon={<CalendarDays />} label="Wanneer">
          {[relatief(item.dag, vandaag), formatDate(uitDagKey(item.dag))].filter(Boolean).join(" · ")}
        </Eigenschap>
        {item.totDag !== item.dag && (
          <Eigenschap icoon={<CalendarDays />} label="Tot en met">
            {formatDate(uitDagKey(item.totDag))}
          </Eigenschap>
        )}
        <Eigenschap icoon={<Clock />} label="Tijd">
          {item.tijd ?? "Hele dag"}
        </Eigenschap>
        {item.sub && (
          <Eigenschap icoon={<User />} label="Erbij">
            {item.sub}
          </Eigenschap>
        )}
        {afspraak?.locatie && (
          <Eigenschap icoon={<MapPin />} label="Waar">
            {afspraak.locatie}
          </Eigenschap>
        )}
        {afspraak?.toegewezen && (
          <Eigenschap icoon={<User />} label="Van">
            {afspraak.toegewezen}
          </Eigenschap>
        )}
      </div>

      {afspraak?.notitie ? (
        <div>
          <h3 className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink-400">Verslag</h3>
          <p className="whitespace-pre-wrap text-[13px] text-ink-700">{afspraak.notitie}</p>
        </div>
      ) : (
        <div>
          <h3 className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink-400">Waar komt dit uit</h3>
          <p className="text-[13px] text-ink-500">
            Laag <span className="font-semibold text-ink-700">{laag.label}</span> — deze dag volgt uit de gegevens
            zelf, er staat niets apart in de agenda.
          </p>
        </div>
      )}
    </>
  );
}

// ===========================================================================
// Snel een afspraak toevoegen
// ===========================================================================

function NieuwPopover({ dag, sluit }: { dag: string; sluit: () => void }) {
  const [uur, setUur] = React.useState("09");
  const [minuut, setMinuut] = React.useState("00");
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold capitalize text-ink-900">Nieuw op {dagLabel(dag)}</h3>
        <button
          type="button"
          onClick={sluit}
          aria-label="Sluiten"
          className="-mr-1 rounded-lg p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <form
        action={async (fd) => {
          await quickCreateEvent(fd);
          sluit();
        }}
        className="mt-3 space-y-3"
      >
        <input type="hidden" name="date" value={dag} />
        <input type="hidden" name="time" value={`${uur}:${minuut}`} />
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <Input name="title" placeholder="Titel — bijv. Bellen kandidaat" autoFocus required />

        <div>
          <label className="mb-1 block text-xs font-medium text-ink-500">Type</label>
          <Select name="type" defaultValue="MEETING" aria-label="Type" tintText>
            {EVENT_TYPES.map((o) => (
              <option key={o.value} value={o.value} data-color={o.color}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink-500">Tijd</label>
          <div className="flex items-center gap-2">
            <Select defaultValue={uur} onValueChange={setUur} aria-label="Uur" className="w-24">
              {UREN.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </Select>
            <span className="text-sm font-semibold text-ink-400">:</span>
            <Select defaultValue={minuut} onValueChange={setMinuut} aria-label="Minuten" className="w-24">
              {MINUTEN.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-ink-100 pt-3">
          <SubmitButton size="sm" pendingLabel="Opslaan…">
            <Plus className="h-4 w-4" /> Opslaan
          </SubmitButton>
          <Link href={`/agenda/nieuw?date=${dag}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Meer opties…
          </Link>
        </div>
      </form>
    </div>
  );
}
