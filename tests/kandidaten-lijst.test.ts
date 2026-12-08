import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, weergaveVan, inWeergave, ratingPil, beschikbaarPil, interviewPil, ratingRang,
  beschikbaarRang, zoekTekst, naarCsv, type KandidaatLijstRij,
} from "../src/lib/kandidaten-lijst";

const rij = (o: Partial<KandidaatLijstRij> = {}): KandidaatLijstRij => ({
  id: "k1", naam: "Piotr Nowak", foto: null, headline: "Pijpfitter", discipline: "FITTER",
  locatie: "Rotterdam", telefoon: "+31 6 12345678", email: "piotr@example.com", linkedin: null,
  rating: "ONBEKEND", availability: "ONBEKEND", availableFrom: null, interviewStatus: "NONE",
  bron: "WEBSITE", herkomst: "EU", cv: false, sollicitaties: 0, eerderBij: [], inPipeline: false,
  aangemaakt: "2026-12-01T09:00:00.000Z", nieuw: false, ...o,
});

test("weergaven dekken de oude mappen van de talentpool", () => {
  assert.deepEqual(
    WEERGAVEN.map((w) => w.id),
    ["pool", "beoordelen", "goed", "beschikbaar", "binnenkort", "buiten"],
  );
  assert.equal(weergaveVan("beoordelen"), "beoordelen");
  assert.equal(weergaveVan(undefined), "pool");
  assert.equal(weergaveVan("bestaat-niet"), "pool");
});

test("buiten de EU valt uit elke andere weergave", () => {
  const buiten = rij({ herkomst: "BUITEN_EU", rating: "GOED", availability: "BESCHIKBAAR" });
  assert.equal(inWeergave(buiten, "buiten"), true);
  assert.equal(inWeergave(buiten, "pool"), false);
  assert.equal(inWeergave(buiten, "goed"), false);
  assert.equal(inWeergave(buiten, "beschikbaar"), false);
  // Onbekende herkomst blijft gewoon in de pool.
  assert.equal(inWeergave(rij({ herkomst: "ONBEKEND" }), "pool"), true);
  assert.equal(inWeergave(rij(), "buiten"), false);
});

test("weergaven filteren op beoordeling en beschikbaarheid", () => {
  assert.equal(inWeergave(rij(), "beoordelen"), true);
  assert.equal(inWeergave(rij({ rating: "GOED" }), "beoordelen"), false);
  assert.equal(inWeergave(rij({ rating: "GOED" }), "goed"), true);
  assert.equal(inWeergave(rij({ availability: "BESCHIKBAAR" }), "beschikbaar"), true);
  assert.equal(inWeergave(rij({ availability: "BINNENKORT" }), "binnenkort"), true);
  assert.equal(inWeergave(rij({ availability: "BINNENKORT" }), "beschikbaar"), false);
});

test("pillen: kleur per beoordeling, beschikbaarheid en interview", () => {
  assert.deepEqual(ratingPil("GOED"), { label: "Goed", toon: "groen" });
  assert.deepEqual(ratingPil("REDELIJK"), { label: "Redelijk", toon: "amber" });
  assert.equal(ratingPil("NIET_MEER").toon, "rood");
  assert.equal(ratingPil("ONBEKEND").toon, "grijs");
  assert.deepEqual(beschikbaarPil("BESCHIKBAAR"), { label: "Beschikbaar", toon: "groen" });
  assert.equal(beschikbaarPil("NIET_BESCHIKBAAR").toon, "rood");
  assert.deepEqual(interviewPil("DONE"), { label: "Op interview geweest", toon: "groen" });
  assert.equal(interviewPil("PLANNED").toon, "amber");
});

test("sorteren: beste beoordeling en wie nu beschikbaar is bovenaan", () => {
  assert.ok(ratingRang(rij({ rating: "GOED" })) < ratingRang(rij({ rating: "REDELIJK" })));
  assert.ok(ratingRang(rij({ rating: "ONBEKEND" })) < ratingRang(rij({ rating: "NIET_MEER" })));
  assert.ok(beschikbaarRang(rij({ availability: "BESCHIKBAAR" })) < beschikbaarRang(rij({ availability: "BINNENKORT" })));
});

test("zoeken kijkt naar naam, functie, locatie, discipline en eerdere bedrijven", () => {
  const t = zoekTekst(rij({ eerderBij: ["Hollandia Staalbouw"] }));
  assert.ok(t.includes("piotr nowak"));
  assert.ok(t.includes("pijpfitter"));
  assert.ok(t.includes("rotterdam"));
  assert.ok(t.includes("fitter"));
  assert.ok(t.includes("hollandia staalbouw"));
});

test("csv: labels in het Nederlands en géén telefoonnummer", () => {
  const csv = naarCsv([rij({ rating: "GOED", availability: "BINNENKORT", availableFrom: "2027-01-05T00:00:00.000Z", sollicitaties: 2 })]);
  const [kop, r] = csv.slice(1).split("\r\n");
  assert.ok(kop.startsWith('"Naam";"Functie";"Discipline"'));
  assert.ok(!kop.toLowerCase().includes("telefoon"));
  assert.ok(!r.includes("12345678"));
  assert.ok(r.includes('"Goed"'));
  assert.ok(r.includes('"Binnenkort beschikbaar"'));
  assert.ok(r.includes('"2027-01-05"'));
  assert.ok(r.includes('"nee"'));
});
