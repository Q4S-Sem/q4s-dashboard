import { test } from "node:test";
import assert from "node:assert/strict";
import {
  kolomVan,
  letOp,
  magAiSchrijven,
  STAPPEN,
  TEKST_SECTIES,
  klaarAantal,
  standen,
  stapSocial,
  stapTekst,
  stapVacature,
  stapWebsite,
  websiteFase,
  zoekVelden,
  dossierTerug,
  type OnlineRij,
} from "../src/lib/online-flow";

/** Een vacature die nog nergens staat; per test zetten we één stap verder. */
function rij(extra: Partial<OnlineRij> = {}): OnlineRij {
  return {
    id: "d:1",
    functie: "NDO Inspecteur Level 2",
    discipline: "NDO",
    opdrachtgever: "Tata Steel",
    plaats: "IJmuiden",
    posities: 1,
    dealId: "1",
    vacatureId: null,
    slug: null,
    tekstGevuld: 0,
    websiteStatus: null,
    bekeken: 0,
    sollicitaties: 0,
    linkedinTekst: false,
    posts: [],
    start: null,
    bijgewerkt: "2026-12-01T10:00:00.000Z",
    ...extra,
  };
}

// --- Stap 1: de vacature ----------------------------------------------------

test("vacature is klaar met vakgebied, anders bezig; opdrachtgever telt niet mee", () => {
  assert.equal(stapVacature(rij()), "klaar");
  assert.equal(stapVacature(rij({ discipline: null })), "bezig");
  assert.equal(stapVacature(rij({ opdrachtgever: null })), "klaar");
  // Plaats weegt niet mee: een vacature zonder standplaats is uit te werken.
  assert.equal(stapVacature(rij({ plaats: null })), "klaar");
});

// --- Stap 2: de tekst -------------------------------------------------------

test("tekst loopt van leeg via bezig naar klaar bij alle drie de secties", () => {
  assert.equal(stapTekst(rij({ tekstGevuld: 0 })), "leeg");
  assert.equal(stapTekst(rij({ tekstGevuld: 1 })), "bezig");
  assert.equal(stapTekst(rij({ tekstGevuld: TEKST_SECTIES - 1 })), "bezig");
  assert.equal(stapTekst(rij({ tekstGevuld: TEKST_SECTIES })), "klaar");
});

// --- Stap 3: de website -----------------------------------------------------

test("website: PUBLISHED is online, IMPROVED/PAUSED staat klaar, CONCEPT is leeg", () => {
  assert.equal(stapWebsite(rij({ websiteStatus: null })), "leeg");
  assert.equal(stapWebsite(rij({ websiteStatus: "CONCEPT" })), "leeg");
  assert.equal(stapWebsite(rij({ websiteStatus: "IMPROVED" })), "bezig");
  // Offline gehaald: de tekst staat er nog, dus klaar om weer online te zetten.
  assert.equal(stapWebsite(rij({ websiteStatus: "PAUSED" })), "bezig");
  assert.equal(stapWebsite(rij({ websiteStatus: "PUBLISHED" })), "klaar");
});

test("websiteFase is dezelfde grens als op de mappenbalk van Vacatures", () => {
  assert.equal(websiteFase(null), "concept");
  assert.equal(websiteFase({ status: "CONCEPT" }), "concept");
  assert.equal(websiteFase({ status: "IMPROVED" }), "gereed");
  assert.equal(websiteFase({ status: "PUBLISHED" }), "online");
});

// --- Stap 4: social ---------------------------------------------------------

test("social is klaar bij een gepubliceerde LinkedIn-post", () => {
  assert.equal(stapSocial(rij()), "leeg");
  assert.equal(
    stapSocial(rij({ posts: [{ platform: "LINKEDIN", status: "PUBLISHED" }] })),
    "klaar",
  );
  assert.equal(stapSocial(rij({ posts: [{ platform: "LINKEDIN", status: "DRAFT" }] })), "bezig");
  // Tekst staat klaar in de studio, nog niet gepost.
  assert.equal(stapSocial(rij({ linkedinTekst: true })), "bezig");
  // Instagram en TikTok doen nog niet mee — die kanalen komen later.
  assert.equal(stapSocial(rij({ posts: [{ platform: "INSTAGRAM", status: "PUBLISHED" }] })), "leeg");
});

// --- De flow als geheel -----------------------------------------------------

const gepost = [{ platform: "LINKEDIN", status: "PUBLISHED" }];

test("elke vacature staat in één kolom van het werkbord", () => {
  assert.equal(kolomVan(rij()), "tekst");
  assert.equal(kolomVan(rij({ tekstGevuld: 3 })), "website");
  assert.equal(kolomVan(rij({ tekstGevuld: 3, websiteStatus: "PUBLISHED" })), "social");
  assert.equal(kolomVan(rij({ tekstGevuld: 3, websiteStatus: "PUBLISHED", posts: gepost })), "klaar");
  // Live met een gat in de tekst: niet terug naar schrijven, wel een melding op de kaart.
  const gat = rij({ tekstGevuld: 1, websiteStatus: "PUBLISHED" });
  assert.equal(kolomVan(gat), "social");
  assert.deepEqual(letOp(gat), ["Tekst 1 van 3 delen"]);
  assert.equal(klaarAantal(gat), 2);
});

test("de AI schrijft alleen concepten, nooit over uitgewerkte of live tekst", () => {
  assert.equal(magAiSchrijven(rij({ websiteStatus: null })), true);
  assert.equal(magAiSchrijven(rij({ websiteStatus: "CONCEPT" })), true);
  assert.equal(magAiSchrijven(rij({ websiteStatus: "IMPROVED" })), false);
  assert.equal(magAiSchrijven(rij({ websiteStatus: "PUBLISHED" })), false);
});

test("letOp meldt ontbrekend vakgebied en een startdatum die voorbij is", () => {
  const nu = new Date("2027-01-10");
  assert.deepEqual(letOp(rij({ discipline: null, start: "2027-01-05" }), nu), ["Vakgebied ontbreekt", "Startdatum voorbij"]);
  assert.deepEqual(letOp(rij({ start: "2027-02-01" }), nu), []);
});

test("de zoekbalk zoekt op functie, opdrachtgever, plaats en vakgebied", () => {
  assert.deepEqual(zoekVelden(rij()), ["NDO Inspecteur Level 2", "Tata Steel", "IJmuiden", "NDO"]);
});

// --- Terug naar het tabblad waar je stond ----------------------------------

const STANDAARD = "/vacatures/v1";

test("een knop in het dossier komt terug op zijn eigen tabblad", () => {
  assert.equal(dossierTerug("/online/vacatures/d1/website", STANDAARD), "/online/vacatures/d1/website");
  assert.equal(dossierTerug("/online/vacatures/d1/tekst", STANDAARD), "/online/vacatures/d1/tekst");
  // Zonder `terug` (of met iets anders dan tekst) gewoon de standaard.
  assert.equal(dossierTerug(null, STANDAARD), STANDAARD);
  assert.equal(dossierTerug(undefined, STANDAARD), STANDAARD);
  assert.equal(dossierTerug(new File([], "x"), STANDAARD), STANDAARD);
});

test("een meegestuurd pad komt nooit buiten het dossier uit", () => {
  // `terug` komt uit het formulier en is dus gebruikersinvoer.
  for (const kwaad of [
    "https://ergens.nl",
    // Protocol-relatief: hier leest een browser "ergens.nl" als host.
    "//ergens.nl",
    "/online/vacatures//ergens.nl",
    "/online/vacatures/\\ergens.nl",
    "/instellingen",
    "/online/vacaturesd1/website",
    "/online/vacatures/",
    "",
    " /online/vacatures/d1",
  ]) {
    assert.equal(dossierTerug(kwaad, STANDAARD), STANDAARD, kwaad);
  }
});
