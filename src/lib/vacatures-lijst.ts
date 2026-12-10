// ---------------------------------------------------------------------------
// DE VACATURELIJST van de werkplek Online: één regel per vacature, of die nu in
// de werving staat (een `Deal` zonder kandidaat), al in de pipeline zit (met
// kandidaat) of alleen als website-vacature bestaat (`Vacancy`, bv. zelf geplakt
// of uit de vacaturehub opgepakt).
//
// Pure laag: welke rij in welke weergave hoort, wat de filters (vakgebied /
// opdrachtgever) mogen aanbieden en waarop de zoekbalk zoekt. Geen database en
// geen React, dus ook los te testen.
//
// De websitefase komt uit `websiteFase` in online-flow.ts, zodat deze lijst, de
// mappenbalk en het overzicht dezelfde grens gebruiken.
// ---------------------------------------------------------------------------

import { websiteFase } from "./online-flow";

export type VacatureRij = {
  /** De id waarmee het dossier opengaat: de deal, of anders de website-vacature. */
  id: string;
  /** De vacature-deal in de werving, als die er is. */
  dealId: string | null;
  /** De website-vacature (Vacancy), als die er al is. */
  vacatureId: string | null;
  functie: string;
  discipline: string | null;
  opdrachtgever: string | null;
  /** Voor het filter: de klant achter de opdrachtgever (vrije tekst heeft die niet). */
  klantId: string | null;
  plaats: string | null;
  posities: number;
  /** De gekoppelde kandidaat; gevuld = de vacature zit in de pipeline. */
  kandidaat: string | null;
  /** Naam van de pipelinefase (`CrmStage.name`) van die kandidaat. */
  fase: string | null;
  /** Verwachte startdatum (ISO), van de deal. */
  start: string | null;
  /** CONCEPT | IMPROVED | PAUSED | PUBLISHED — null = nog geen website-vacature. */
  websiteStatus: string | null;
  /** Hoeveel van de drie website-secties gevuld zijn. */
  tekstGevuld: number;
  bekeken: number;
  sollicitaties: number;
  /** Waar de vacature vandaan komt (VMS-naam), als dat niet de opdrachtgever is. */
  bron: string | null;
  /** ISO-datum van de laatste wijziging (deal of vacature, de nieuwste). */
  bijgewerkt: string;
};

/** Zit deze vacature al in de pipeline (een kandidaat eraan gekoppeld)? */
export function inPipeline(r: VacatureRij): boolean {
  return Boolean(r.kandidaat);
}

/** De websitefase van deze rij: concept → gereed → online. */
export function fase(r: VacatureRij): "concept" | "gereed" | "online" {
  return websiteFase(r.websiteStatus ? { status: r.websiteStatus } : null);
}

/**
 * De weergaven: eerst de werving (waar de vacaturelijst in Recruitment over
 * ging), dan de drie website-fases (waar de pagina Website over gaat). Elke
 * vacature zit in precies één van beide reeksen, dus de tellers kloppen apart.
 */
export const VACATURE_WEERGAVEN = [
  { id: "alles", label: "Alles" },
  { id: "open", label: "Openstaand" },
  { id: "pipeline", label: "In pipeline" },
  { id: "concept", label: "Concept" },
  { id: "gereed", label: "Gereed" },
  { id: "online", label: "Online" },
] as const;

export type VacatureWeergave = (typeof VACATURE_WEERGAVEN)[number]["id"];

export function inVacatureWeergave(r: VacatureRij, w: VacatureWeergave): boolean {
  if (w === "alles") return true;
  if (w === "open") return !inPipeline(r);
  if (w === "pipeline") return inPipeline(r);
  return fase(r) === w;
}

/** Is de verwachte startdatum verstreken? Dan moet er haast gemaakt worden. */
export function teLaat(r: VacatureRij, nu: Date = new Date()): boolean {
  return Boolean(r.start && !inPipeline(r) && new Date(r.start).getTime() < nu.getTime());
}

/** Waarop de zoekbalk zoekt. */
export function zoekVelden(r: VacatureRij): (string | null)[] {
  return [r.functie, r.opdrachtgever, r.plaats, r.discipline, r.kandidaat, r.bron];
}

export type VacatureFilter = {
  /** Vakgebied (`Deal.discipline`), "" = alle. */
  vak: string;
  /** Opdrachtgever: een klant-id, of "vrij:<naam>" voor een losse bedrijfsnaam. */
  klant: string;
};

export const GEEN_FILTER: VacatureFilter = { vak: "", klant: "" };

/** De sleutel waarop het opdrachtgever-filter een rij herkent. */
export function klantSleutel(r: VacatureRij): string | null {
  if (r.klantId) return r.klantId;
  return r.opdrachtgever ? `vrij:${r.opdrachtgever}` : null;
}

export function gefilterd(f: VacatureFilter): boolean {
  return Boolean(f.vak || f.klant);
}

/** De rijen die bij dit filter horen (de weergave en het zoeken komen daarna). */
export function pasFilterToe(rijen: VacatureRij[], f: VacatureFilter): VacatureRij[] {
  return rijen.filter((r) => {
    if (f.vak && r.discipline !== f.vak) return false;
    if (f.klant && klantSleutel(r) !== f.klant) return false;
    return true;
  });
}

/**
 * Wat er in de twee filterlijsten komt te staan: alleen vakgebieden en
 * opdrachtgevers die ook echt in de lijst voorkomen, alfabetisch.
 */
export function filterOpties(
  rijen: VacatureRij[],
  label: (discipline: string) => string,
): { vakken: { id: string; label: string }[]; klanten: { id: string; label: string }[] } {
  const vakken = new Map<string, string>();
  const klanten = new Map<string, string>();
  for (const r of rijen) {
    if (r.discipline) vakken.set(r.discipline, label(r.discipline));
    const sleutel = klantSleutel(r);
    if (sleutel && r.opdrachtgever) klanten.set(sleutel, r.opdrachtgever);
  }
  const opLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "nl");
  return {
    vakken: [...vakken].map(([id, label]) => ({ id, label })).sort(opLabel),
    klanten: [...klanten].map(([id, label]) => ({ id, label })).sort(opLabel),
  };
}
