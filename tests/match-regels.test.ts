import { test } from "node:test";
import assert from "node:assert/strict";
import { MATCH_DREMPEL, regelScore, trefwoorden, type MatchVacature } from "../src/lib/match-regels";

// De gratis, deterministische matchlaag (zonder AI): discipline 0,7 +
// trefwoorden max 0,3 + zelfde regio 0,1. Dezelfde score gebruikt de
// AI-ranking als terugval én de voorzet op het scherm Beoordelen.

const vacature = (p: Partial<MatchVacature> = {}): MatchVacature => ({
  id: "v1",
  title: "Lasser",
  rawText: "",
  discipline: "LASSEN",
  location: "Schiedam",
  requirements: null,
  summary: null,
  ...p,
});

test("trefwoorden laten ruis liggen: korte woorden, stopwoorden en tekens", () => {
  assert.deepEqual([...trefwoorden("De lasser bij een werf, in Schiedam!")], ["lasser", "werf", "schiedam"]);
  // Accenten worden platgeslagen, zodat "géén" en "geen" hetzelfde woord zijn.
  assert.ok(trefwoorden("Méétapparatuur").has("meetapparatuur"));
  assert.deepEqual([...trefwoorden(null)], []);
  assert.deepEqual([...trefwoorden("")], []);
});

test("dezelfde discipline weegt het zwaarst en staat in de reden", () => {
  const m = regelScore(vacature(), { id: "c1", discipline: "LASSEN", headline: null, location: null, experienceSummary: null });
  assert.equal(m.candidateId, "c1");
  assert.equal(m.score, 0.7);
  assert.equal(m.reason, "zelfde discipline (Lassen / Welding)");
  assert.ok(m.score >= MATCH_DREMPEL);
});

test("trefwoorden tellen mee tot 0,3 en de regio geeft 0,1", () => {
  const v = vacature({ requirements: "Ervaring met pijpwerk, TIG en orbitaal lassen" });
  const een = regelScore(v, { id: "c", discipline: null, headline: "Pijpwerk", location: null, experienceSummary: null });
  assert.equal(een.score, 0.06);
  assert.equal(een.reason, "1 overeenkomend(e) trefwoord(en)");

  // Zes of meer treffers zitten tegen het plafond van 0,3 aan.
  const veel = regelScore(v, {
    id: "c",
    discipline: null,
    headline: "Pijpwerk TIG orbitaal lassen ervaring lasser",
    location: null,
    experienceSummary: "pijpwerk orbitaal",
  });
  assert.equal(veel.score, 0.3);

  const regio = regelScore(v, { id: "c", discipline: null, headline: null, location: "Schiedam", experienceSummary: null });
  assert.equal(regio.score, 0.1);
  assert.equal(regio.reason, "zelfde regio");
});

test("alles bij elkaar blijft tussen 0 en 1, en zonder overlap is er een nette reden", () => {
  const vol = regelScore(vacature({ requirements: "pijpwerk orbitaal TIG lassen certificaat ervaring staalbouw" }), {
    id: "c",
    discipline: "LASSEN",
    headline: "Lasser pijpwerk orbitaal TIG",
    location: "Schiedam",
    experienceSummary: "certificaat ervaring staalbouw lassen",
  });
  assert.equal(vol.score, 1);

  const niets = regelScore(vacature({ discipline: "QA_QC", location: null }), {
    id: "c",
    discipline: "NDO",
    headline: "Inspecteur",
    location: "Groningen",
    experienceSummary: null,
  });
  assert.equal(niets.score, 0);
  assert.equal(niets.reason, "beperkte overeenkomst");
  assert.ok(niets.score < MATCH_DREMPEL);
});
