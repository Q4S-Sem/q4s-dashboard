import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, POOL_WEERGAVEN, BESCHIKBAAR_WEERGAVEN, weergaveVan, weergaveVanStatus, inWeergave,
  ratingPil, beschikbaarPil, interviewPil, ratingRang, beschikbaarRang, zoekTekst,
  type KandidaatLijstRij,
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
    ["pool", "beoordelen", "goed", "beschikbaar", "binnenkort", "niet", "onbekend", "buiten"],
  );
  assert.equal(weergaveVan("beoordelen"), "beoordelen");
  assert.equal(weergaveVan(undefined), "pool");
  assert.equal(weergaveVan("bestaat-niet"), "pool");
});

test("elk scherm kiest zijn eigen weergaven uit dezelfde lijst", () => {
  const bekend = new Set(WEERGAVEN.map((w) => w.id));
  for (const id of [...POOL_WEERGAVEN, ...BESCHIKBAAR_WEERGAVEN]) assert.ok(bekend.has(id), id);
  assert.deepEqual(POOL_WEERGAVEN, ["pool", "beoordelen", "goed", "beschikbaar", "binnenkort", "buiten"]);
  assert.deepEqual(BESCHIKBAAR_WEERGAVEN, ["beschikbaar", "binnenkort", "niet", "onbekend", "pool"]);
});

test("de oude ?status=-tabs van /kandidaten/beschikbaar blijven werken", () => {
  assert.equal(weergaveVanStatus("BESCHIKBAAR"), "beschikbaar");
  assert.equal(weergaveVanStatus("BINNENKORT"), "binnenkort");
  assert.equal(weergaveVanStatus("NIET_BESCHIKBAAR"), "niet");
  assert.equal(weergaveVanStatus("ONBEKEND"), "onbekend");
  assert.equal(weergaveVanStatus(undefined), "beschikbaar");
  assert.equal(weergaveVanStatus("bestaat-niet"), "beschikbaar");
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
  assert.equal(inWeergave(rij({ availability: "NIET_BESCHIKBAAR" }), "niet"), true);
  // "Overige" vangt onbekend én een waarde die we niet kennen.
  assert.equal(inWeergave(rij({ availability: "ONBEKEND" }), "onbekend"), true);
  assert.equal(inWeergave(rij({ availability: "IETS_NIEUWS" }), "onbekend"), true);
  assert.equal(inWeergave(rij({ availability: "BESCHIKBAAR" }), "onbekend"), false);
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

// Privacy-besluit van de eigenaar: kandidaten kennen géén Excel/CSV-export, dus
// ook geen exportfunctie in `kandidaten-lijst.ts`. Deze test houdt dat vast.
test("geen export van kandidaten (privacy)", async () => {
  const mod = await import("../src/lib/kandidaten-lijst");
  assert.deepEqual(Object.keys(mod).filter((k) => /csv/i.test(k)), []);
});
