import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAPPEN,
  afwijsBericht,
  beoordeelSpoorVan,
  binnenkomstLabel,
  dubbelMelding,
  kerngegevens,
  mapVan,
  mapVanRij,
  opWachttijd,
  voorzet,
  wachttijd,
  zoekTekst,
  type BeoordeelRij,
} from "../src/lib/beoordelen";
import { dubbelen } from "../src/lib/beoordelen-dubbel";
import type { MatchVacature } from "../src/lib/match-regels";

// Donderdag 10 december 2026, 11:00 in Nederland.
const NU = new Date("2026-12-10T10:00:00.000Z");

const rij = (p: Partial<BeoordeelRij> & { id: string }): BeoordeelRij => ({
  naam: `Kandidaat ${p.id}`,
  voornaam: "Jan",
  foto: null,
  headline: null,
  discipline: null,
  locatie: null,
  telefoon: null,
  email: null,
  bron: "WEBSITE",
  rating: "ONBEKEND",
  herkomst: "EU",
  beschikbaarheid: "ONBEKEND",
  beschikbaarVanaf: null,
  soort: "cv",
  vacature: null,
  inPipeline: false,
  cv: null,
  ervaring: null,
  binnen: "2026-12-10T08:00:00.000Z",
  spoor: "PROJECT",
  ...p,
});

// ===========================================================================
// 1) DE MAPPEN — het EU-filter staat vóór de wachtrij
// ===========================================================================

test("drie mappen: wachtrij, twijfel en buiten EU", () => {
  assert.deepEqual(MAPPEN.map((m) => m.id), ["wachtrij", "twijfel", "buiten-eu"]);
  assert.equal(mapVan(undefined), "wachtrij");
  assert.equal(mapVan("twijfel"), "twijfel");
  assert.equal(mapVan("bestaat-niet"), "wachtrij");
});

test("het spoor komt uit de URL, met Projecten als terugval", () => {
  assert.equal(beoordeelSpoorVan(undefined), "PROJECT");
  assert.equal(beoordeelSpoorVan("VAST"), "VAST");
  assert.equal(beoordeelSpoorVan("ALLES"), "ALLES");
  // Een onbekende of oude waarde mag nooit een lege lijst opleveren.
  assert.equal(beoordeelSpoorVan("vast"), "PROJECT");
  assert.equal(beoordeelSpoorVan("PROJECT"), "PROJECT");
});

test("buiten de EU gaat altijd naar de eigen map, ook met een oordeel erop", () => {
  assert.equal(mapVanRij(rij({ id: "a", herkomst: "BUITEN_EU" })), "buiten-eu");
  assert.equal(mapVanRij(rij({ id: "b", herkomst: "BUITEN_EU", rating: "REDELIJK" })), "buiten-eu");
});

test("onbekende herkomst blijft gewoon in de wachtrij", () => {
  assert.equal(mapVanRij(rij({ id: "a", herkomst: "ONBEKEND" })), "wachtrij");
});

test("twijfel krijgt zijn eigen map; goed en niet geschikt zijn hier klaar", () => {
  assert.equal(mapVanRij(rij({ id: "a", rating: "REDELIJK" })), "twijfel");
  assert.equal(mapVanRij(rij({ id: "b", rating: "GOED" })), null);
  assert.equal(mapVanRij(rij({ id: "c", rating: "NIET_MEER" })), null);
});

// ===========================================================================
// 2) VOLGORDE EN WACHTTIJD
// ===========================================================================

test("de oudste inzending staat bovenaan, daarna op naam", () => {
  const rijen = [
    rij({ id: "nieuw", naam: "Nieuw", binnen: "2026-12-10T08:00:00.000Z" }),
    rij({ id: "oud", naam: "Oud", binnen: "2026-12-01T08:00:00.000Z" }),
    rij({ id: "ook-oud", naam: "Aad", binnen: "2026-12-01T08:00:00.000Z" }),
  ].sort(opWachttijd);
  assert.deepEqual(rijen.map((r) => r.naam), ["Aad", "Oud", "Nieuw"]);
});

test("de wachttijd is in werkdagen en wordt rood boven de drempel", () => {
  const w = (binnen: string) => wachttijd(rij({ id: "x", binnen }), NU);
  assert.deepEqual(w("2026-12-10T08:00:00.000Z"), { werkdagen: 0, label: "vandaag", toon: "grijs" });
  assert.deepEqual(w("2026-12-09T08:00:00.000Z"), { werkdagen: 1, label: "1 werkdag", toon: "grijs" });
  // Precies op de drempel: vandaag aan de beurt.
  assert.deepEqual(w("2026-12-08T08:00:00.000Z"), { werkdagen: 2, label: "2 werkdagen", toon: "amber" });
  // Erboven: blijft te lang liggen.
  assert.deepEqual(w("2026-12-07T08:00:00.000Z"), { werkdagen: 3, label: "3 werkdagen", toon: "rood" });
});

// ===========================================================================
// 3) ZOEKEN EN DE KERNGEGEVENS
// ===========================================================================

test("de zoekbalk kijkt naar naam, functie, plaats, e-mail, vacature, vakgebied en bron", () => {
  const tekst = zoekTekst(
    rij({
      id: "a",
      naam: "Piet de Lasser",
      headline: "Lasser MIG/MAG",
      locatie: "Schiedam",
      email: "Piet@Example.NL",
      vacature: "Lasser bij HSM",
      discipline: "LASSEN",
      bron: "EMAIL",
    }),
  );
  for (const woord of ["piet de lasser", "mig/mag", "schiedam", "piet@example.nl", "hsm", "lassen / welding", "cv@q4s.nl"]) {
    assert.ok(tekst.includes(woord), `mist "${woord}" in: ${tekst}`);
  }
});

test("binnengekomen als: een cv of een sollicitatie op een vacature", () => {
  assert.equal(binnenkomstLabel(rij({ id: "a" })), "Cv ingestuurd");
  assert.equal(binnenkomstLabel(rij({ id: "b", soort: "sollicitatie", vacature: "Lasser" })), "Sollicitatie: Lasser");
  assert.equal(binnenkomstLabel(rij({ id: "c", soort: "sollicitatie" })), "Open sollicitatie");
});

test("de kerngegevens staan in één vaste volgorde en verzinnen geen waarden", () => {
  const leeg = kerngegevens(rij({ id: "a" }));
  assert.deepEqual(leeg.map((k) => k.label), ["Vakgebied", "Plaats", "Beschikbaarheid", "Bron", "Binnengekomen als"]);
  assert.equal(leeg[0].waarde, null);
  assert.equal(leeg[1].waarde, null);
  const gevuld = kerngegevens(rij({ id: "b", discipline: "NDO", locatie: "Rotterdam", beschikbaarheid: "BESCHIKBAAR" }));
  assert.deepEqual(
    gevuld.map((k) => k.waarde),
    ["NDO / NDT", "Rotterdam", "Beschikbaar", "Website", "Cv ingestuurd"],
  );
});

// ===========================================================================
// 4) DE DUBBEL-MELDING — nooit samenvoegen, alleen melden
// ===========================================================================

test("dezelfde kandidaat wordt herkend op e-mail, en het oudste dossier wint", () => {
  const nieuw = rij({ id: "nieuw", email: "Jan@Example.nl", telefoon: "06-12345678" });
  const treffers = dubbelen(
    [nieuw],
    [
      { id: "nieuw", naam: "Jan Nieuw", email: "jan@example.nl", phone: "0612345678", binnen: "2026-12-10T08:00:00.000Z" },
      { id: "jonger", naam: "Jan Jonger", email: "jan@example.nl", phone: null, binnen: "2026-06-01T08:00:00.000Z" },
      { id: "oudste", naam: "Jan Jansen", email: "jan@example.nl", phone: null, binnen: "2025-01-01T08:00:00.000Z" },
    ],
  );
  assert.deepEqual(treffers.nieuw, { id: "oudste", naam: "Jan Jansen", waarop: "email" });
  assert.equal(dubbelMelding(treffers.nieuw), "Lijkt op Jan Jansen — zelfde e-mailadres, die staat al in de pool.");
});

test("zonder e-mail mag het telefoonnummer de treffer zijn, in elke notatie", () => {
  const treffers = dubbelen(
    [rij({ id: "nieuw", telefoon: "+31 6 1234 5678" })],
    [{ id: "bekend", naam: "Jan Jansen", email: null, phone: "0612345678", binnen: "2025-01-01T08:00:00.000Z" }],
  );
  assert.deepEqual(treffers.nieuw, { id: "bekend", naam: "Jan Jansen", waarop: "phone" });
  assert.equal(dubbelMelding(treffers.nieuw), "Lijkt op Jan Jansen — zelfde telefoonnummer, die staat al in de pool.");
});

test("zonder bruikbare gegevens is er geen melding, en niemand lijkt op zichzelf", () => {
  assert.deepEqual(
    dubbelen(
      [rij({ id: "alleen", email: "-", telefoon: "onbekend" })],
      [{ id: "alleen", naam: "Zelf", email: "-", phone: "onbekend", binnen: "2025-01-01T08:00:00.000Z" }],
    ),
    {},
  );
  assert.deepEqual(
    dubbelen(
      [rij({ id: "zelf", email: "jan@example.nl" })],
      [{ id: "zelf", naam: "Zelf", email: "jan@example.nl", phone: null, binnen: "2025-01-01T08:00:00.000Z" }],
    ),
    {},
  );
});

// ===========================================================================
// 5) DE VOORZET — hulp bij het lezen, nooit een oordeel
// ===========================================================================

const vacature = (p: Partial<MatchVacature> & { id: string; title: string } & { bedrijf?: string | null }) => ({
  rawText: "",
  discipline: "LASSEN",
  location: null,
  requirements: null,
  summary: null,
  bedrijf: null,
  ...p,
});

test("de voorzet noemt het vakgebied, het aantal passende vacatures en de beste", () => {
  const v = voorzet(rij({ id: "a", discipline: "LASSEN" }), [
    vacature({ id: "v1", title: "Lasser", bedrijf: "HSM" }),
    vacature({ id: "v2", title: "Pijpfitter", discipline: "LASSEN" }),
    vacature({ id: "v3", title: "Inspecteur", discipline: "NDO" }),
  ]);
  assert.equal(v.regel, "Past bij Lassen / Welding · 2 open vacatures · beste: Lasser bij HSM (70%)");
  assert.deepEqual(v.vacatures.map((x) => x.id), ["v1", "v2"]);
});

test("geen passende vacature, en zonder vakgebied een vraag in plaats van een gok", () => {
  assert.equal(
    voorzet(rij({ id: "a", discipline: "LASSEN" }), [vacature({ id: "v", title: "Inspecteur", discipline: "NDO" })]).regel,
    "Vakgebied Lassen / Welding · geen open vacature die hierbij past",
  );
  assert.equal(
    voorzet(rij({ id: "b" }), [vacature({ id: "v", title: "Lasser" })]).regel,
    "Vakgebied nog onbekend · vul het in het dossier aan voor een voorzet",
  );
  assert.deepEqual(voorzet(rij({ id: "c", discipline: "LASSEN" }), []).vacatures, []);
});

test("de voorzet noemt er maximaal drie, beste eerst", () => {
  const v = voorzet(rij({ id: "a", discipline: "LASSEN", locatie: "Schiedam" }), [
    vacature({ id: "v1", title: "Lasser" }),
    vacature({ id: "v2", title: "Lasser 2" }),
    vacature({ id: "v3", title: "Lasser 3" }),
    vacature({ id: "beste", title: "Lasser Schiedam", location: "Schiedam" }),
  ]);
  assert.equal(v.vacatures.length, 3);
  assert.equal(v.vacatures[0].id, "beste");
  assert.ok(v.vacatures[0].score > v.vacatures[1].score);
});

// ===========================================================================
// 6) HET CONCEPT-AFWIJSBERICHT — kopiëren, nooit automatisch sturen
// ===========================================================================

test("het afwijsbericht is een concept met naam, vacature en vakgebied erin", () => {
  const c = afwijsBericht(rij({ id: "a", voornaam: "Piet", discipline: "NDO", vacature: "Inspecteur NDO" }));
  assert.equal(c.onderwerp, "Je sollicitatie bij Q4S");
  assert.ok(c.tekst.startsWith("Beste Piet,"));
  assert.ok(c.tekst.includes("voor de functie Inspecteur NDO"));
  assert.ok(c.tekst.includes("in NDO / NDT"));
  assert.ok(c.tekst.trimEnd().endsWith("Q4S Project Partners"));
});

test("zonder vacature of vakgebied blijft het bericht kloppen", () => {
  const c = afwijsBericht(rij({ id: "a", voornaam: "", naam: "Onbekende kandidaat" }));
  assert.ok(c.tekst.startsWith("Beste Onbekende kandidaat,"));
  assert.ok(!c.tekst.includes("voor de functie"));
  assert.ok(!c.tekst.includes("undefined"));
  assert.ok(!c.tekst.includes("null"));
});
