// Pure logica achter de kandidatenlijst (v2): de mappen van de talentpool als
// weergaven, de pillen voor beoordeling/beschikbaarheid/interview en de
// sortering. Geen database, dus client-importeerbaar en testbaar.
//
// Er is bewust GEEN Excel/CSV-export van kandidaten: een bestand met
// persoonsgegevens hoort niet los van de app rond te gaan. Contactgegevens
// blijven in de app, het telefoonnummer achter een knop (PhoneButton).

import { type Toon } from "./lijst";
import {
  CANDIDATE_AVAILABILITY, CANDIDATE_AVAILABILITY_ORDER, CANDIDATE_INTERVIEW_STATUSES,
  CANDIDATE_RATINGS, CANDIDATE_RATING_ORDER, DISCIPLINES, labelFor,
} from "./domain";
import type { Herkomst } from "./eu-herkomst";

export type KandidaatLijstRij = {
  id: string;
  naam: string;
  /** URL van de pasfoto, of null (dan initialen). */
  foto: string | null;
  headline: string | null;
  discipline: string | null;
  locatie: string | null;
  /** Alleen voor de telefoonknop — het nummer komt pas na een klik in beeld. */
  telefoon: string | null;
  email: string | null;
  linkedin: string | null;
  rating: string;
  availability: string;
  availableFrom: string | null;
  interviewStatus: string;
  bron: string;
  /** EU / buiten de EU / onbekend — buiten de EU valt uit de pool. */
  herkomst: Herkomst;
  /** Hangt er een cv-bestand aan? */
  cv: boolean;
  sollicitaties: number;
  /** Bedrijven waar deze kandidaat eerder zat, nieuwste eerst. */
  eerderBij: string[];
  /** Staat hij al in een open pipeline-deal? */
  inPipeline: boolean;
  aangemaakt: string;
  /** Binnengekomen in de afgelopen 24 uur. */
  nieuw: boolean;
};

export const WEERGAVEN = [
  { id: "pool", label: "Alle" },
  { id: "beoordelen", label: "Ter beoordeling" },
  { id: "goed", label: "Goed beoordeeld" },
  { id: "beschikbaar", label: "Nu beschikbaar" },
  { id: "binnenkort", label: "Binnenkort" },
  { id: "niet", label: "Niet beschikbaar" },
  { id: "onbekend", label: "Overige" },
  { id: "buiten", label: "Buiten de EU" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Welke weergaven welk scherm laat zien: de talentpool kijkt naar beoordeling,
 *  het beschikbaarheidsscherm naar de vier beschikbaarheids-statussen. */
export const POOL_WEERGAVEN: readonly Weergave[] = ["pool", "beoordelen", "goed", "beschikbaar", "binnenkort", "buiten"];
export const BESCHIKBAAR_WEERGAVEN: readonly Weergave[] = ["beschikbaar", "binnenkort", "niet", "onbekend", "pool"];

export function weergaveVan(v: string | undefined): Weergave {
  return (WEERGAVEN.find((w) => w.id === v)?.id ?? "pool") as Weergave;
}

/** De oude tabs van /kandidaten/beschikbaar (?status=BESCHIKBAAR) als weergave,
 *  zodat bestaande links en bookmarks blijven kloppen. */
export function weergaveVanStatus(status: string | undefined): Weergave {
  const bij: Record<string, Weergave> = {
    BESCHIKBAAR: "beschikbaar",
    BINNENKORT: "binnenkort",
    NIET_BESCHIKBAAR: "niet",
    ONBEKEND: "onbekend",
  };
  return bij[status ?? ""] ?? "beschikbaar";
}

export function inWeergave(r: KandidaatLijstRij, w: Weergave): boolean {
  // Buiten de EU/EER valt automatisch af: eigen map, nergens anders te zien.
  if (w === "buiten") return r.herkomst === "BUITEN_EU";
  if (r.herkomst === "BUITEN_EU") return false;
  if (w === "beoordelen") return r.rating === "ONBEKEND";
  if (w === "goed") return r.rating === "GOED";
  if (w === "beschikbaar") return r.availability === "BESCHIKBAAR";
  if (w === "binnenkort") return r.availability === "BINNENKORT";
  if (w === "niet") return r.availability === "NIET_BESCHIKBAAR";
  // "Overige": onbekend én alles wat geen van de drie andere statussen heeft.
  if (w === "onbekend") return !["BESCHIKBAAR", "BINNENKORT", "NIET_BESCHIKBAAR"].includes(r.availability);
  return true;
}

const RATING_TOON: Record<string, Toon> = { GOED: "groen", REDELIJK: "amber", NIET_MEER: "rood", ONBEKEND: "grijs" };
const BESCHIKBAAR_TOON: Record<string, Toon> = {
  BESCHIKBAAR: "groen", BINNENKORT: "amber", NIET_BESCHIKBAAR: "rood", ONBEKEND: "grijs",
};
const INTERVIEW_TOON: Record<string, Toon> = { DONE: "groen", PLANNED: "amber", NONE: "grijs" };

export function ratingPil(rating: string): { label: string; toon: Toon } {
  return { label: labelFor(CANDIDATE_RATINGS, rating), toon: RATING_TOON[rating] ?? "grijs" };
}

export function beschikbaarPil(availability: string): { label: string; toon: Toon } {
  return { label: labelFor(CANDIDATE_AVAILABILITY, availability), toon: BESCHIKBAAR_TOON[availability] ?? "grijs" };
}

export function interviewPil(status: string): { label: string; toon: Toon } {
  return { label: labelFor(CANDIDATE_INTERVIEW_STATUSES, status), toon: INTERVIEW_TOON[status] ?? "grijs" };
}

/** Sorteerwaarde van een beoordeling: beste eerst (klein = beter). */
export function ratingRang(r: KandidaatLijstRij): number {
  return CANDIDATE_RATING_ORDER[r.rating] ?? 9;
}

/** Sorteerwaarde van de beschikbaarheid: nu beschikbaar eerst. */
export function beschikbaarRang(r: KandidaatLijstRij): number {
  return CANDIDATE_AVAILABILITY_ORDER[r.availability] ?? 9;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: KandidaatLijstRij): string {
  return [r.naam, r.headline, r.locatie, r.email, r.discipline ? labelFor(DISCIPLINES, r.discipline) : null, ...r.eerderBij]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
