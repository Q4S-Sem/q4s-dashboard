// ---------------------------------------------------------------------------
// De GRATIS, DETERMINISTISCHE matchlaag: hoe goed past een kandidaat bij een
// vacature op basis van discipline, trefwoorden en regio. Geen AI, geen
// database, geen netwerk — dus ook bruikbaar zonder AVG-veilige AI-sleutel en
// los te testen (tests/match-regels.test.ts).
//
// Deze regels stonden in src/lib/ai-match.ts en zijn hierheen gehaald zodat
// zowel de AI-ranking (die hierop terugvalt) als de voorzet op het scherm
// Beoordelen ("past bij vakgebied X, 2 open vacatures") dezelfde score gebruikt.
// Eén definitie van "past hierbij", op twee plekken zichtbaar.
// ---------------------------------------------------------------------------

import { labelFor, DISCIPLINES } from "./domain";

const STOP = new Set([
  "de", "het", "een", "en", "van", "voor", "met", "in", "op", "te", "bij", "of",
  "der", "aan", "naar", "per", "als", "die", "dat", "you", "and", "the", "for",
]);

/** De woorden van een tekst waarop we mogen vergelijken, zonder ruis. */
export function trefwoorden(s: string | null | undefined): Set<string> {
  if (!s) return new Set();
  return new Set(
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  );
}

/** Wat we van een vacature nodig hebben om te kunnen scoren. */
export type MatchVacature = {
  id: string;
  title: string;
  rawText: string;
  discipline: string | null;
  location: string | null;
  requirements: string | null;
  summary: string | null;
};

/** Wat we van een kandidaat nodig hebben om te kunnen scoren. */
export type MatchKandidaat = {
  id: string;
  discipline: string | null;
  headline: string | null;
  location: string | null;
  experienceSummary: string | null;
};

export type MatchUitkomst = {
  candidateId: string;
  /** 0..1 */
  score: number;
  reason: string;
};

/** Vanaf deze score noemen we het een match (ook de grens waarop ai-match bewaart). */
export const MATCH_DREMPEL = 0.3;

/**
 * De score: dezelfde discipline weegt het zwaarst (0,7), overeenkomende
 * trefwoorden tellen daarbovenop (max 0,3) en dezelfde regio geeft nog 0,1.
 * De reden is Nederlands en gaat zo het scherm in.
 */
export function regelScore(v: MatchVacature, c: MatchKandidaat): MatchUitkomst {
  let s = 0;
  const redenen: string[] = [];

  if (c.discipline && v.discipline && c.discipline === v.discipline) {
    s += 0.7;
    redenen.push(`zelfde discipline (${labelFor(DISCIPLINES, c.discipline)})`);
  }

  const vt = trefwoorden(`${v.title} ${v.requirements ?? ""} ${v.summary ?? ""} ${v.rawText}`);
  const ct = trefwoorden(`${c.headline ?? ""} ${c.discipline ?? ""} ${c.experienceSummary ?? ""}`);
  let overlap = 0;
  for (const w of ct) if (vt.has(w)) overlap++;
  if (overlap > 0) {
    s += Math.min(0.3, 0.06 * overlap);
    redenen.push(`${overlap} overeenkomend(e) trefwoord(en)`);
  }

  const vloc = trefwoorden(v.location);
  const cloc = trefwoorden(c.location);
  if (cloc.size && [...cloc].some((w) => vloc.has(w))) {
    s += 0.1;
    redenen.push("zelfde regio");
  }

  return {
    candidateId: c.id,
    score: Math.min(1, Math.round(s * 100) / 100),
    reason: redenen.join(", ") || "beperkte overeenkomst",
  };
}
