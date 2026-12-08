// Pure logica achter de evaluatielijst (v2): de weergaven, de score-pil, de
// jaar/kwartaal-filters en de sortering. Geen database, dus client-importeerbaar
// en los te testen. De score-schaal zelf (1..4 → Slecht…Goed) blijft in
// src/lib/evaluaties.ts; hier staat alleen wat de lijst ervan maakt.

import { labelFor, EVALUATION_STATUSES } from "./domain";
import { scoreLabel } from "./evaluaties";
import { type Toon } from "./lijst";

export type EvaluatieRij = {
  id: string;
  /** De beoordeelde medewerker. */
  naam: string;
  /** Inlener/opdrachtgever waar het over gaat. */
  inlener: string | null;
  functie: string | null;
  werkplek: string | null;
  /** Vrije-tekst periode op het formulier ("week 12 t/m 20"). */
  periode: string | null;
  jaar: number;
  kwartaal: number;
  /** CONCEPT | DEFINITIEF. */
  status: string;
  /** Gemiddelde van de ingevulde scores (1..4), of null. */
  gemiddelde: number | null;
  /** Wie het formulier invulde. */
  evaluator: string | null;
  /** ISO-datum van de evaluatie, of null. */
  datum: string | null;
  bijgewerkt: string;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "concept", label: "Concept" },
  { id: "definitief", label: "Definitief" },
  { id: "aandacht", label: "Aandacht" },
  { id: "zonder", label: "Zonder score" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Tot en met deze score vraagt een evaluatie aandacht (Slecht of Matig). */
export const AANDACHT_SCORE = 2.5;

export function inWeergave(r: EvaluatieRij, w: Weergave): boolean {
  if (w === "concept") return r.status === "CONCEPT";
  if (w === "definitief") return r.status === "DEFINITIEF";
  if (w === "aandacht") return r.gemiddelde !== null && r.gemiddelde < AANDACHT_SCORE;
  if (w === "zonder") return r.gemiddelde === null;
  return true;
}

export type Pil = { label: string; toon: Toon };

/** De score als pil: 1–2 rood, 2–3 amber, daarboven groen. */
export function scorePil(gemiddelde: number | null): Pil {
  if (gemiddelde === null) return { label: "Geen score", toon: "grijs" };
  const toon: Toon = gemiddelde < 2 ? "rood" : gemiddelde < 3 ? "amber" : "groen";
  return { label: `${gemiddelde.toLocaleString("nl-NL")} · ${scoreLabel(Math.round(gemiddelde))}`, toon };
}

/** De status als pil: concept is nog niet klaar, definitief is af. */
export function statusPil(status: string): Pil {
  return {
    label: labelFor(EVALUATION_STATUSES, status),
    toon: status === "DEFINITIEF" ? "groen" : "amber",
  };
}

/** "Q3 · 2026" — de periode waar de evaluatie over gaat. */
export function periodeLabel(r: EvaluatieRij): string {
  return `Q${r.kwartaal} · ${r.jaar}`;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: EvaluatieRij): string {
  return [r.naam, r.inlener, r.functie, r.werkplek, r.periode, r.evaluator, periodeLabel(r), labelFor(EVALUATION_STATUSES, r.status)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** De jaren die in de lijst voorkomen, nieuwste eerst — voor de jaarkeuze. */
export function jaren(rijen: EvaluatieRij[]): number[] {
  return [...new Set(rijen.map((r) => r.jaar))].sort((a, b) => b - a);
}

/** De cijfers boven de lijst: hoeveel, gemiddeld en hoeveel definitief. */
export function totalen(rijen: EvaluatieRij[]) {
  const scores = rijen.map((r) => r.gemiddelde).filter((x): x is number => x !== null);
  return {
    aantal: rijen.length,
    gemiddelde: scores.length ? Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 10) / 10 : null,
    definitief: rijen.filter((r) => r.status === "DEFINITIEF").length,
    aandacht: rijen.filter((r) => inWeergave(r, "aandacht")).length,
  };
}

/** Nieuwste periode bovenaan: jaar, dan kwartaal, dan datum. */
export function opPeriode(a: EvaluatieRij, b: EvaluatieRij): number {
  return (
    b.jaar - a.jaar ||
    b.kwartaal - a.kwartaal ||
    (b.datum ?? "").localeCompare(a.datum ?? "") ||
    a.naam.localeCompare(b.naam, "nl")
  );
}
