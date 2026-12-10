// ---------------------------------------------------------------------------
// Pure logica achter Recruitment → Overzicht: het "hoe staat alles ervoor"-scherm.
//
// Vijf dingen, alle vijf zonder database (dus client-importeerbaar en los te
// testen in tests/recruitment-overzicht.test.ts):
//   1. de TRECHTER — zes stappen van binnen tot geplaatst, met de aantallen;
//   2. NU DOEN — één wachtrij met wat vandaag actie vraagt, op urgentie;
//   3. de PIPELINE per fase als balkje;
//   4. de DOORLOOPTIJD (gemiddeld aantal dagen binnen → geplaatst);
//   5. de open VACATURES die kandidaten nodig hebben.
//
// De pagina haalt de rijen op en laat het rekenen hier; zo blijft het scherm dom
// en is elke telling getest.
//
// De flow van de eigenaar, in één richting:
//   binnen (gefilterd) → beoordelen → talentpool → match → pipeline → geplaatst
// ---------------------------------------------------------------------------

import { maandagVan } from "./factuur-periode";
import { workdaysExcludingHolidays } from "./holidays";
import { startVandaagNL } from "./vandaag";
import type { Herkomst } from "./eu-herkomst";
import type { Toon } from "./lijst";

const DAG = 86_400_000;

/** Wacht een cv langer dan dit aantal WERKDAGEN op een oordeel, dan is het rood. */
export const BEOORDEEL_ROOD_WERKDAGEN = 2;
/** Zoveel kalenderdagen zonder beweging = een stille pipeline-kaart. */
export const PIPELINE_STIL_DAGEN = 5;

// --- Wat het scherm aanlevert ----------------------------------------------

export type OverzichtKandidaat = {
  id: string;
  naam: string;
  /** CANDIDATE_RATINGS; ONBEKEND = wacht nog op een oordeel. */
  rating: string;
  /** Al bepaald met `herkomst()` — buiten de EU doet nergens mee. */
  herkomst: Herkomst;
  discipline: string | null;
  /** Wanneer het cv/de aanmelding binnenkwam — ISO. */
  binnen: string;
};

export type OverzichtKaart = {
  id: string;
  titel: string;
  bedrijf: string | null;
  kandidaat: string | null;
  faseId: string;
  faseNaam: string;
  /** Laatste beweging op de kaart — ISO. */
  beweging: string;
};

export type OverzichtVacature = {
  id: string;
  titel: string;
  bedrijf: string | null;
  discipline: string | null;
  /** Hoeveel kandidaten uit de pool al aan deze vacature gematcht zijn. */
  matches: number;
};

export type OverzichtInterview = {
  id: string;
  /** Met wie (of waarover) het gesprek is. */
  wat: string;
  /** Start van het gesprek — ISO. */
  wanneer: string;
  kandidaatId: string | null;
};

export type OverzichtPlaatsing = {
  id: string;
  /** Wanneer de kandidaat binnenkwam; null = onbekend (telt niet mee in de doorlooptijd). */
  binnen: string | null;
  /** Wanneer de plaatsing rond was — ISO. */
  geplaatst: string;
};

export type OverzichtFase = { id: string; naam: string; kleur: string };

export type OverzichtInvoer = {
  /** Alle kandidaten van beide sporen (de trechter kijkt naar het geheel). */
  kandidaten: OverzichtKandidaat[];
  /** Open pipeline-kaarten mét kandidaat. */
  kaarten: OverzichtKaart[];
  /** Vacatures die online staan. */
  vacatures: OverzichtVacature[];
  /** Gesprekken van vandaag en morgen. */
  interviews: OverzichtInterview[];
  /** Plaatsingen, voor "geplaatst deze maand" en de doorlooptijd. */
  plaatsingen: OverzichtPlaatsing[];
  fases: OverzichtFase[];
};

// --- Tijd ------------------------------------------------------------------

/** Hele perioden van 24 uur sinds een tijdstip (negatief = in de toekomst). */
export function dagenSinds(iso: string, nu: Date): number {
  return Math.floor((nu.getTime() - new Date(iso).getTime()) / DAG);
}

/**
 * Hoeveel WERKDAGEN een cv al op een oordeel wacht. De dag van binnenkomst telt
 * niet mee (wie vanmorgen binnenkwam wacht nul werkdagen) en weekend +
 * Nederlandse feestdagen tellen nooit mee: wie vrijdag binnenkwam wacht op
 * maandag één werkdag, niet drie dagen.
 */
export function werkdagenWachtend(binnen: string, nu: Date): number {
  const van = new Date(binnen);
  if (!(van.getTime() < nu.getTime())) return 0;
  // Tellen vanaf de dag ná binnenkomst, in Nederlandse dagen (de server draait
  // in UTC): middernacht in NL + een dag + een halve dag marge.
  const dagNa = new Date(startVandaagNL(van).getTime() + DAG + DAG / 2);
  return workdaysExcludingHolidays(dagNa, nu);
}

/** Maandag 00:00 (Nederlandse tijd) van de week waarin `nu` valt. */
export function begrenzingWeek(nu: Date): Date {
  // maandagVan geeft UTC-middernacht; in NL is dat al 01:00/02:00, dus pakken we
  // via de middag van die maandag de Nederlandse middernacht.
  return startVandaagNL(new Date(maandagVan(nu).getTime() + DAG / 2));
}

/** De eerste van de maand 00:00 (Nederlandse tijd) waarin `nu` valt. */
export function begrenzingMaand(nu: Date): Date {
  const [jaar, maand] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
  })
    .format(nu)
    .split("-")
    .map(Number);
  // De middag van de eerste is in élke zone nog dezelfde dag.
  return startVandaagNL(new Date(Date.UTC(jaar, maand - 1, 1, 12)));
}

// --- Wie wacht waar -------------------------------------------------------

/** Doet deze kandidaat mee in beoordelen/talentpool? Buiten de EU valt af. */
export function telMee(k: OverzichtKandidaat): boolean {
  return k.herkomst !== "BUITEN_EU";
}

/** De wachtrij van Beoordelen: nog geen oordeel, en niet buiten de EU. */
export function teBeoordelen(kandidaten: OverzichtKandidaat[]): OverzichtKandidaat[] {
  return kandidaten.filter((k) => telMee(k) && k.rating === "ONBEKEND");
}

// --- 1. De trechter -------------------------------------------------------

export type TrechterStap = "binnen" | "beoordelen" | "pool" | "gematcht" | "pipeline" | "geplaatst";

export type TrechterTegel = {
  id: TrechterStap;
  label: string;
  aantal: number;
  /** Eén regel onder het cijfer; mag leeg zijn. */
  hint: string;
  href: string;
};

/** De zes stappen van de flow, met de stand van vandaag. */
export function trechter(invoer: OverzichtInvoer, nu: Date): TrechterTegel[] {
  const week = begrenzingWeek(nu).getTime();
  const maand = begrenzingMaand(nu).getTime();
  const dezeWeek = invoer.kandidaten.filter((k) => new Date(k.binnen).getTime() >= week);
  const buitenEu = dezeWeek.filter((k) => !telMee(k)).length;
  const binnen = dezeWeek.length - buitenEu;
  const wacht = teBeoordelen(invoer.kandidaten).length;
  const goed = invoer.kandidaten.filter((k) => telMee(k) && k.rating === "GOED").length;
  const matches = invoer.vacatures.reduce((n, v) => n + v.matches, 0);
  const geplaatst = invoer.plaatsingen.filter((p) => new Date(p.geplaatst).getTime() >= maand).length;

  return [
    {
      id: "binnen",
      label: "Binnen deze week",
      aantal: binnen,
      hint: buitenEu > 0 ? `${buitenEu} buiten EU apart gezet` : "al door het EU-filter",
      href: "/kandidaten",
    },
    {
      id: "beoordelen",
      label: "Te beoordelen",
      aantal: wacht,
      hint: wacht === 0 ? "wachtrij is leeg" : "cv lezen en kiezen",
      href: "/kandidaten",
    },
    {
      id: "pool",
      label: "Talentpool",
      aantal: goed,
      hint: "goed beoordeeld",
      href: "/kandidaten/alle?map=goed",
    },
    {
      id: "gematcht",
      label: "Gematcht",
      aantal: matches,
      hint: `op ${invoer.vacatures.length} open ${invoer.vacatures.length === 1 ? "vacature" : "vacatures"}`,
      href: "/online/vacatures",
    },
    {
      id: "pipeline",
      label: "In pipeline",
      aantal: invoer.kaarten.length,
      hint: faseHint(invoer.kaarten, invoer.fases),
      href: "/crm",
    },
    {
      id: "geplaatst",
      label: "Geplaatst deze maand",
      aantal: geplaatst,
      hint: "naar plaatsing + contract",
      href: "/plaatsingen?weergave=actief",
    },
  ];
}

/** De drukste fases in één regel: "Lead 3 · Voorgesteld 2". */
export function faseHint(kaarten: OverzichtKaart[], fases: OverzichtFase[]): string {
  const balken = faseBalken(kaarten, fases).filter((b) => b.aantal > 0);
  if (balken.length === 0) return "nog niemand in de pipeline";
  return balken
    .slice(0, 3)
    .map((b) => `${b.naam} ${b.aantal}`)
    .join(" · ");
}

// --- 2. Nu doen -----------------------------------------------------------

export type NuDoenSoort = "beoordelen" | "stil" | "zonder-match" | "interview";

export type NuDoenRij = {
  /** Uniek per regel (soort + bron-id), zodat React-sleutels nooit botsen. */
  id: string;
  soort: NuDoenSoort;
  /** De vette regel: wie of wat het is. */
  wat: string;
  /** Eén regel eronder: waarom dit nu actie vraagt. */
  waarom: string;
  /** Waar de knop naartoe gaat. */
  href: string;
  /** Het label op die knop. */
  knop: string;
  toon: Toon;
  /** Alleen om te sorteren: hoger = eerder in de lijst. */
  urgentie: number;
};

// De volgorde van de eigenaar: eerst de cv's die te lang wachten, dan de stille
// pipeline-kaarten, dan de vacatures zonder kandidaat, dan de gesprekken. De
// basisgetallen liggen 100 uit elkaar en het staartje binnen een groep is
// afgetopt, zodat groepen elkaar nooit kunnen overlappen.
const BASIS: Record<NuDoenSoort, number> = {
  beoordelen: 400,
  stil: 300,
  "zonder-match": 200,
  interview: 100,
};
const STAART = 99;

const klem = (n: number) => Math.min(n, STAART);

/** Alles wat vandaag actie vraagt, urgentste eerst. */
export function nuDoen(invoer: OverzichtInvoer, nu: Date): NuDoenRij[] {
  const dag0 = startVandaagNL(nu).getTime();
  const rijen: NuDoenRij[] = [];

  // Cv's die langer dan twee werkdagen op een oordeel wachten.
  for (const k of teBeoordelen(invoer.kandidaten)) {
    const werkdagen = werkdagenWachtend(k.binnen, nu);
    if (werkdagen <= BEOORDEEL_ROOD_WERKDAGEN) continue;
    rijen.push({
      id: `beoordelen:${k.id}`,
      soort: "beoordelen",
      wat: k.naam,
      waarom: `wacht ${werkdagen} werkdagen op een oordeel`,
      href: "/kandidaten",
      knop: "Beoordelen",
      toon: "rood",
      urgentie: BASIS.beoordelen + klem(werkdagen),
    });
  }

  // Pipeline-kaarten zonder beweging.
  for (const kaart of invoer.kaarten) {
    const dagen = dagenSinds(kaart.beweging, nu);
    if (dagen <= PIPELINE_STIL_DAGEN) continue;
    rijen.push({
      id: `stil:${kaart.id}`,
      soort: "stil",
      wat: kaart.kandidaat ?? kaart.titel,
      waarom: `${kaart.faseNaam} · ${dagen} dagen geen beweging`,
      href: `/crm/deals/${kaart.id}`,
      knop: "Openen",
      toon: "amber",
      urgentie: BASIS.stil + klem(dagen),
    });
  }

  // Open vacatures waar nog geen enkele kandidaat aan hangt.
  for (const v of invoer.vacatures) {
    if (v.matches > 0) continue;
    rijen.push({
      id: `zonder-match:${v.id}`,
      soort: "zonder-match",
      wat: v.titel,
      waarom: v.bedrijf ? `${v.bedrijf} · nog geen kandidaat gematcht` : "nog geen kandidaat gematcht",
      href: `/vacatures/${v.id}`,
      knop: "Zoek kandidaten",
      toon: "amber",
      urgentie: BASIS["zonder-match"],
    });
  }

  // Gesprekken van vandaag en morgen.
  for (const i of invoer.interviews) {
    const t = new Date(i.wanneer).getTime();
    if (t >= dag0 + 2 * DAG) continue;
    const vandaag = t < dag0 + DAG;
    rijen.push({
      id: `interview:${i.id}`,
      soort: "interview",
      wat: i.wat,
      waarom: `gesprek ${vandaag ? "vandaag" : "morgen"} om ${klokNL(i.wanneer)}`,
      href: i.kandidaatId ? `/kandidaten/${i.kandidaatId}` : "/agenda",
      knop: i.kandidaatId ? "Dossier" : "Agenda",
      toon: vandaag ? "rood" : "grijs",
      urgentie: BASIS.interview + (vandaag ? 1 : 0),
    });
  }

  return rijen.sort((a, b) => b.urgentie - a.urgentie || a.wat.localeCompare(b.wat, "nl"));
}

/** Het tijdstip in Nederlandse tijd, ook als de server elders staat. */
export function klokNL(iso: string): string {
  return new Date(iso).toLocaleTimeString("nl-NL", {
    timeZone: "Europe/Amsterdam",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// --- 3. De pipeline per fase ----------------------------------------------

export type FaseBalk = {
  id: string;
  naam: string;
  kleur: string;
  aantal: number;
  /** 0..1 ten opzichte van de drukste fase — de lengte van het balkje. */
  deel: number;
};

/** Hoeveel kaarten er per fase staan, in de volgorde van het bord. */
export function faseBalken(kaarten: OverzichtKaart[], fases: OverzichtFase[]): FaseBalk[] {
  const per = new Map<string, number>();
  for (const k of kaarten) per.set(k.faseId, (per.get(k.faseId) ?? 0) + 1);
  const hoogste = Math.max(0, ...fases.map((f) => per.get(f.id) ?? 0));
  return fases.map((f) => {
    const aantal = per.get(f.id) ?? 0;
    return { ...f, aantal, deel: hoogste > 0 ? aantal / hoogste : 0 };
  });
}

// --- 4. De doorlooptijd ---------------------------------------------------

export type Doorlooptijd = {
  /** Gemiddeld aantal dagen van binnenkomst tot plaatsing; null = nog niets te meten. */
  dagen: number | null;
  /** Over hoeveel plaatsingen dat gemiddelde gaat. */
  aantal: number;
};

/**
 * Gemiddeld aantal dagen binnen → geplaatst. Alleen plaatsingen waarvan we weten
 * wanneer de kandidaat binnenkwam tellen mee; een plaatsing die vóór de
 * binnenkomst zou liggen (geïmporteerde gegevens) laten we buiten het gemiddelde.
 */
export function doorlooptijd(plaatsingen: OverzichtPlaatsing[]): Doorlooptijd {
  const dagen = plaatsingen
    .filter((p) => p.binnen !== null)
    .map((p) => (new Date(p.geplaatst).getTime() - new Date(p.binnen!).getTime()) / DAG)
    .filter((d) => d >= 0);
  if (dagen.length === 0) return { dagen: null, aantal: 0 };
  return {
    dagen: Math.round(dagen.reduce((a, b) => a + b, 0) / dagen.length),
    aantal: dagen.length,
  };
}

// --- 5. Vacatures die kandidaten nodig hebben -----------------------------

/** De open vacatures met het minste aanbod eerst — daar is werk te doen. */
export function vacaturesDieKandidatenNodigHebben(vacatures: OverzichtVacature[]): OverzichtVacature[] {
  return [...vacatures].sort((a, b) => a.matches - b.matches || a.titel.localeCompare(b.titel, "nl"));
}
