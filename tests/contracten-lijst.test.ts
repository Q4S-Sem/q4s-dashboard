import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, SOORT_LABEL, inWeergave, statusPil, periodePil, looptAf, compleet, dagenTot,
  dossierSignaal, ontbreekt, zoekTekst, periodeRang, totalen, type ContractRij,
} from "../src/lib/contracten-lijst";

const NU = new Date(2026, 11, 8, 15, 30); // di 8 dec 2026, middag
const iso = (jaar: number, maand: number, dag: number) => new Date(jaar, maand - 1, dag).toISOString();

const rij = (o: Partial<ContractRij> = {}): ContractRij => ({
  sleutel: "c1", contractId: "c1", href: "/contracten/c1", soort: "zzp", naam: "Piotr Nowak",
  sub: "Nowak Welding BV", kvk: "12345678", nummer: "Q4S-OVO-2026-001", status: "DRAFT",
  tarief: "€ 420", start: iso(2026, 1, 1), eind: iso(2027, 6, 1), duur: null, klant: "Shell Pernis",
  dossier: { contract: false, kvk: false, id: false }, bestanden: [], nieuwHref: null,
  uploadHref: null, laatsteWijziging: iso(2026, 12, 1), ...o,
});

test("weergaven volgen de statussen die de data heeft", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "concept", "tekenen", "getekend", "loopt", "zonder"]);

  const concept = rij();
  const definitief = rij({ status: "FINAL" });
  const verstuurd = rij({ status: "SENT" });
  const getekend = rij({ status: "SIGNED" });
  const zonder = rij({ contractId: null, status: null, nummer: null, eind: null });

  for (const r of [concept, definitief, verstuurd, getekend, zonder]) assert.equal(inWeergave(r, "alle", NU), true);
  assert.deepEqual(
    [concept, definitief, verstuurd, getekend, zonder].map((r) => inWeergave(r, "concept", NU)),
    [true, false, false, false, false],
  );
  assert.deepEqual(
    [concept, definitief, verstuurd, getekend, zonder].map((r) => inWeergave(r, "tekenen", NU)),
    [false, true, true, false, false],
  );
  assert.deepEqual(
    [concept, definitief, verstuurd, getekend, zonder].map((r) => inWeergave(r, "getekend", NU)),
    [false, false, false, true, false],
  );
  assert.deepEqual(
    [concept, getekend, zonder].map((r) => inWeergave(r, "zonder", NU)),
    [false, false, true],
  );
});

test("een geüpload contract telt net zo goed als getekend", () => {
  const geupload = rij({ contractId: null, status: null, dossier: { contract: true, kvk: false, id: false } });
  assert.equal(compleet(geupload), true);
  assert.equal(inWeergave(geupload, "getekend", NU), true);
  assert.equal(inWeergave(geupload, "zonder", NU), false);
  assert.deepEqual(statusPil(geupload), { label: "Geüpload", toon: "groen" });
});

test("statuspil: alleen getekend is groen, zonder contract grijs (amber bij eigen personeel)", () => {
  assert.deepEqual(statusPil(rij({ status: "SIGNED" })), { label: "Getekend", toon: "groen" });
  assert.deepEqual(statusPil(rij({ status: "DRAFT" })), { label: "Concept", toon: "amber" });
  assert.deepEqual(statusPil(rij({ status: "SENT" })), { label: "Verstuurd", toon: "amber" });
  assert.deepEqual(statusPil(rij({ status: null, contractId: null })), { label: "Nog op te stellen", toon: "grijs" });
  assert.deepEqual(
    statusPil(rij({ status: null, contractId: null, soort: "personeel" })),
    { label: "Contract ontbreekt", toon: "amber" },
  );
});

test("periode: over 12 d loopt af, erna 'afgelopen', zonder einddatum de vrije duur", () => {
  assert.equal(dagenTot(iso(2026, 12, 20), NU), 12);
  assert.deepEqual(periodePil(rij({ eind: iso(2026, 12, 20) }), NU), { label: "over 12 d", toon: "amber" });
  assert.deepEqual(periodePil(rij({ eind: iso(2026, 12, 1) }), NU), { label: "7 d afgelopen", toon: "grijs" });
  assert.deepEqual(periodePil(rij({ eind: iso(2027, 6, 1) }), NU), { label: "over 6 mnd", toon: "groen" });
  assert.deepEqual(periodePil(rij({ eind: null, duur: "4 maanden met verlenging" }), NU), {
    label: "4 maanden met verlenging",
    toon: "grijs",
  });
  assert.deepEqual(periodePil(rij({ eind: null, duur: "  " }), NU), { label: "Geen einddatum", toon: "grijs" });

  assert.equal(looptAf(rij({ eind: iso(2026, 12, 20) }), NU), true);
  assert.equal(looptAf(rij({ eind: iso(2026, 12, 1) }), NU), false); // al voorbij
  assert.equal(looptAf(rij({ eind: iso(2027, 6, 1) }), NU), false);
  assert.equal(looptAf(rij({ eind: null }), NU), false);
  assert.equal(inWeergave(rij({ eind: iso(2026, 12, 20) }), "loopt", NU), true);
});

test("dossiersignaal: drie stukken bij ZZP, alleen het contract bij eigen personeel", () => {
  assert.deepEqual(dossierSignaal(rij()), { label: "0 van 3", toon: "amber" });
  assert.deepEqual(dossierSignaal(rij({ status: "SIGNED" })), { label: "1 van 3", toon: "amber" });
  assert.deepEqual(
    dossierSignaal(rij({ status: "SIGNED", dossier: { contract: true, kvk: true, id: true } })),
    { label: "3 van 3", toon: "groen" },
  );
  assert.deepEqual(
    dossierSignaal(rij({ soort: "personeel", status: null, dossier: { contract: true, kvk: false, id: false } })),
    { label: "Contract", toon: "groen" },
  );

  assert.deepEqual(ontbreekt(rij()), ["Getekend contract", "KvK-uittreksel", "ID"]);
  assert.deepEqual(ontbreekt(rij({ status: "SIGNED", dossier: { contract: false, kvk: true, id: true } })), []);
  assert.deepEqual(ontbreekt(rij({ soort: "personeel", status: null })), ["Contract"]);
});

test("zoeken kijkt naar persoon, bedrijf, KvK, nummer, klant, soort en status", () => {
  const t = zoekTekst(rij());
  assert.ok(t.includes("piotr nowak"));
  assert.ok(t.includes("nowak welding bv"));
  assert.ok(t.includes("12345678"));
  assert.ok(t.includes("q4s-ovo-2026-001"));
  assert.ok(t.includes("shell pernis"));
  assert.ok(t.includes("zzp / gedetacheerd"));
  assert.ok(t.includes("concept"));
  assert.equal(SOORT_LABEL.los, "Nieuw persoon");
});

test("sorteren op periode: wat het eerst afloopt bovenaan, zonder einddatum onderaan", () => {
  const snel = rij({ sleutel: "a", eind: iso(2026, 12, 20) });
  const laat = rij({ sleutel: "b", eind: iso(2027, 6, 1) });
  const geen = rij({ sleutel: "c", eind: null });
  assert.deepEqual(
    [laat, geen, snel].sort((x, y) => periodeRang(x, NU) - periodeRang(y, NU)).map((r) => r.sleutel),
    ["a", "b", "c"],
  );
});

test("totalen: opgestelde contracten, wat nog getekend moet en wie er geen heeft", () => {
  const rijen = [rij(), rij({ sleutel: "b", status: "SENT" }), rij({ sleutel: "c", contractId: null, status: null })];
  assert.deepEqual(totalen(rijen, NU), { contracten: 2, tekenen: 1, zonder: 1 });
});
