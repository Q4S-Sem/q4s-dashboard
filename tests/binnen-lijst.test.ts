import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, inWeergave, soortLabel, soortToon, binnenTijd, zoekTekst, opTijd, type BinnenRij,
} from "../src/lib/binnen-lijst";

const rij = (o: Partial<BinnenRij> = {}): BinnenRij => ({
  sleutel: "k1", kandidaatId: "k1", naam: "Piotr Nowak", foto: null, headline: "Pijpfitter",
  discipline: "FITTER", locatie: "Rotterdam", telefoon: "+31 6 12345678", email: "piotr@example.com",
  bron: "WEBSITE", rating: "ONBEKEND", buitenEu: false, soort: "cv", vacature: null,
  wanneer: "2026-12-08T09:30:00.000Z", applicationId: null, inPipeline: false, ...o,
});

test("weergaven: alles, cv's, sollicitaties en wat nog beoordeeld moet worden", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "cv", "sollicitaties", "beoordelen"]);

  const cv = rij();
  const sol = rij({ soort: "sollicitatie", vacature: "Lasser", applicationId: "a1" });
  const opnieuw = rij({ soort: "opnieuw", rating: null, applicationId: "a2" });
  const beoordeeld = rij({ rating: "GOED" });

  for (const r of [cv, sol, opnieuw, beoordeeld]) assert.equal(inWeergave(r, "alle"), true);
  assert.deepEqual([cv, sol, opnieuw].map((r) => inWeergave(r, "cv")), [true, false, false]);
  assert.deepEqual([cv, sol, opnieuw].map((r) => inWeergave(r, "sollicitaties")), [false, true, true]);
  assert.deepEqual([cv, beoordeeld, opnieuw].map((r) => inWeergave(r, "beoordelen")), [true, false, false]);
});

test("wat er gebeurde staat in één regel", () => {
  assert.equal(soortLabel(rij()), "Cv ingestuurd");
  assert.equal(soortLabel(rij({ soort: "sollicitatie", vacature: "Lasser" })), "Sollicitatie: Lasser");
  assert.equal(soortLabel(rij({ soort: "sollicitatie" })), "Open sollicitatie");
  assert.equal(soortLabel(rij({ soort: "opnieuw", vacature: "NDO-inspecteur" })), "Solliciteerde opnieuw: NDO-inspecteur");
  assert.equal(soortLabel(rij({ soort: "opnieuw" })), "Solliciteerde opnieuw");
  assert.equal(soortToon(rij()), "grijs");
  assert.equal(soortToon(rij({ soort: "sollicitatie" })), "amber");
});

test("tijdstempel: alleen de klok vandaag, 'gist.' erbij als het van gisteren is", () => {
  const nu = new Date("2026-12-08T15:30:00.000Z");
  // 10:30 Nederlandse tijd op dezelfde dag.
  assert.equal(binnenTijd("2026-12-08T09:30:00.000Z", nu), "10:30");
  assert.match(binnenTijd("2026-12-07T20:40:00.000Z", nu), /^gist\. \d{2}:\d{2}$/);
});

test("zoeken kijkt naar naam, functie, plaats, vacature en bron", () => {
  const t = zoekTekst(rij({ soort: "sollicitatie", vacature: "Lasser Rotterdam" }));
  assert.ok(t.includes("piotr nowak"));
  assert.ok(t.includes("pijpfitter"));
  assert.ok(t.includes("lasser rotterdam"));
  assert.ok(t.includes("website"));
  // Het telefoonnummer blijft uit de zoektekst (persoonsgegeven achter een knop).
  assert.ok(!t.includes("12345678"));
});

test("nieuwste bovenaan", () => {
  const oud = rij({ sleutel: "a", wanneer: "2026-12-08T08:00:00.000Z" });
  const nieuw = rij({ sleutel: "b", wanneer: "2026-12-08T12:00:00.000Z" });
  assert.deepEqual([oud, nieuw].sort(opTijd).map((r) => r.sleutel), ["b", "a"]);
});
