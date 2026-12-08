// Pure logica achter de kandidatenlijst (v2): de mappen van de talentpool als
// weergaven, de pillen voor beoordeling/beschikbaarheid/interview, de sortering
// en de Excel/CSV-export. Geen database, dus client-importeerbaar en testbaar.
//
// Telefoonnummers staan bewust NIET in de export: die zitten in de app achter
// een knop (PhoneButton/PhoneReveal) omdat het persoonsgegevens zijn.

import { csvGetal, naarCsv as csv, type Toon } from "./lijst";
import {
  CANDIDATE_AVAILABILITY, CANDIDATE_AVAILABILITY_ORDER, CANDIDATE_INTERVIEW_STATUSES,
  CANDIDATE_RATINGS, CANDIDATE_RATING_ORDER, CANDIDATE_SOURCES, DISCIPLINES, labelFor,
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
  { id: "buiten", label: "Buiten de EU" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

export function weergaveVan(v: string | undefined): Weergave {
  return (WEERGAVEN.find((w) => w.id === v)?.id ?? "pool") as Weergave;
}

export function inWeergave(r: KandidaatLijstRij, w: Weergave): boolean {
  // Buiten de EU/EER valt automatisch af: eigen map, nergens anders te zien.
  if (w === "buiten") return r.herkomst === "BUITEN_EU";
  if (r.herkomst === "BUITEN_EU") return false;
  if (w === "beoordelen") return r.rating === "ONBEKEND";
  if (w === "goed") return r.rating === "GOED";
  if (w === "beschikbaar") return r.availability === "BESCHIKBAAR";
  if (w === "binnenkort") return r.availability === "BINNENKORT";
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

/** Excel-export van de zichtbare (of geselecteerde) kandidaten. Zonder telefoon. */
export function naarCsv(rijen: KandidaatLijstRij[]): string {
  return csv(
    [
      "Naam", "Functie", "Discipline", "Locatie", "E-mail", "Beoordeling", "Beschikbaarheid",
      "Beschikbaar vanaf", "Interview", "Bron", "Sollicitaties", "Eerder bij", "In pipeline", "Toegevoegd",
    ],
    rijen.map((r) => [
      r.naam,
      r.headline,
      r.discipline ? labelFor(DISCIPLINES, r.discipline) : "",
      r.locatie,
      r.email,
      labelFor(CANDIDATE_RATINGS, r.rating),
      labelFor(CANDIDATE_AVAILABILITY, r.availability),
      r.availableFrom?.slice(0, 10) ?? "",
      labelFor(CANDIDATE_INTERVIEW_STATUSES, r.interviewStatus),
      labelFor(CANDIDATE_SOURCES, r.bron),
      csvGetal(r.sollicitaties),
      r.eerderBij.join(", "),
      r.inPipeline ? "ja" : "nee",
      r.aangemaakt.slice(0, 10),
    ]),
  );
}
