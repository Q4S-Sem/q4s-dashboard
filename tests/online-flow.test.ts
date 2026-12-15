import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STAPPEN,
  TEKST_SECTIES,
  inWeergave,
  klaarAantal,
  standen,
  stapSocial,
  stapTekst,
  stapTellers,
  stapVacature,
  stapWebsite,
  wachtStap,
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

test("wachtStap wijst de eerste onafgeronde stap aan", () => {
  assert.equal(wachtStap(rij({ discipline: null })), "vacature");
  assert.equal(wachtStap(rij()), "tekst");
  assert.equal(wachtStap(rij({ tekstGevuld: 3 })), "website");
  assert.equal(wachtStap(rij({ tekstGevuld: 3, websiteStatus: "PUBLISHED" })), "social");
  assert.equal(
    wachtStap(
      rij({
        tekstGevuld: 3,
        websiteStatus: "PUBLISHED",
        posts: [{ platform: "LINKEDIN", status: "PUBLISHED" }],
      }),
    ),
    null,
  );
});

test("een latere stap die al klaar is maakt de eerdere niet af", () => {
  // Online op q4s.nl, maar de secties zijn niet alle drie gevuld: de vacature
  // wacht dan nog bij Tekst — de bolletjes laten dat ook zo zien.
  const r = rij({ tekstGevuld: 1, websiteStatus: "PUBLISHED" });
  assert.equal(wachtStap(r), "tekst");
  assert.deepEqual(standen(r), {
    vacature: "klaar",
    tekst: "bezig",
    website: "klaar",
    social: "leeg",
  });
  assert.equal(klaarAantal(r), 2);
});

test("elke vacature staat in precies één stap-weergave", () => {
  const rijen = [
    rij({ id: "a", discipline: null }),
    rij({ id: "b" }),
    rij({ id: "c", tekstGevuld: 3 }),
    rij({ id: "d", tekstGevuld: 3, websiteStatus: "PUBLISHED" }),
    rij({
      id: "e",
      tekstGevuld: 3,
      websiteStatus: "PUBLISHED",
      posts: [{ platform: "LINKEDIN", status: "PUBLISHED" }],
    }),
  ];
  for (const r of rijen) {
    const treffers = STAPPEN.filter((s) => inWeergave(r, s));
    const af = inWeergave(r, "klaar");
    assert.equal(treffers.length + (af ? 1 : 0), 1, `${r.id} staat in ${treffers.join("+")}`);
    assert.equal(inWeergave(r, "alles"), true);
  }
});

test("de tegels tellen op tot het totaal en melden wat al klaar is", () => {
  const rijen = [
    rij({ id: "a", discipline: null }),
    rij({ id: "b" }),
    rij({ id: "c", tekstGevuld: 3 }),
    rij({ id: "d", tekstGevuld: 3, websiteStatus: "PUBLISHED" }),
    rij({
      id: "e",
      tekstGevuld: 3,
      websiteStatus: "PUBLISHED",
      posts: [{ platform: "LINKEDIN", status: "PUBLISHED" }],
    }),
  ];
  const t = stapTellers(rijen);
  assert.deepEqual(
    STAPPEN.map((s) => t[s].wacht),
    [1, 1, 1, 1],
  );
  // Eén staat helemaal online, dus 4 van de 5 wachten nog ergens.
  assert.equal(STAPPEN.reduce((s, k) => s + t[k].wacht, 0), rijen.length - 1);
  assert.equal(t.vacature.klaar, 4);
  assert.equal(t.tekst.klaar, 3);
  assert.equal(t.website.klaar, 2);
  assert.equal(t.social.klaar, 1);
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
