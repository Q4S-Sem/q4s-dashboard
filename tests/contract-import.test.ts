import { test } from "node:test";
import assert from "node:assert/strict";
import {
  IMPORT_GROEPEN, MAX_IMPORT_BESTAND_BYTES, REDEN_UITLEG,
  leesInventaris, padDelen, padSuffix, uitPad, isImportGroep, zoekDoel, dedupeSleutel,
  dossierCategorie, maakPlan, geplandeRegels,
  type ImportBestand, type ImportDoel, type InventarisRegel,
} from "../src/lib/contract-import";

test("Mapbewijs of een afwijkende hash vereist controle", () => {
  const file = bestand("Data/Personen/Piotr Nowak/contract.pdf", { sha256: "abcd" });
  for (const row of [inv({ reason: "Alleen map · Tekst bekeken" }), inv({ sha256: "1234" })]) {
    assert.equal(maakPlan([file], [row], DOELEN)[0].gekozen, false);
  }
});

const DOELEN: ImportDoel[] = [
  { soort: "consultant", id: "c1", naam: "Piotr Nowak" },
  { soort: "consultant", id: "c2", naam: "Michał Wójcik" },
  { soort: "employee", id: "e1", naam: "Sem de Snoo" },
  { soort: "client", id: "k1", naam: "Boskalis Nederland B.V." },
  { soort: "client", id: "k2", naam: "Shell Pernis" },
];

const bestand = (path: string, o: Partial<ImportBestand> = {}): ImportBestand => ({
  path,
  naam: path.split("/").pop() ?? path,
  grootte: 1024,
  ...o,
});

const inv = (o: Partial<InventarisRegel> = {}): InventarisRegel => ({
  path: "Data/Personen/Piotr Nowak/contract.pdf",
  group: "Personen",
  owner: "Piotr Nowak",
  kind: "contract",
  reason: "",
  sha256: "",
  ...o,
});

// ---------------------------------------------------------------------------
// De inventaris lezen
// ---------------------------------------------------------------------------

test("de inventaris wordt alleen gelezen als hij precies de afgesproken vorm heeft", () => {
  const goed = leesInventaris(JSON.stringify([inv(), inv({ path: "Data/Bedrijven/Shell Pernis/raam.pdf" })]));
  assert.equal(goed?.length, 2);
  assert.equal(goed?.[0].owner, "Piotr Nowak");
  // sha256 mag leeg zijn, en ontbrekende tekstvelden vallen naar "".
  assert.equal(leesInventaris('[{"path":"a/b.pdf"}]')?.[0].sha256, "");

  assert.equal(leesInventaris("{"), null);
  assert.equal(leesInventaris('{"path":"a"}'), null); // geen array
  assert.equal(leesInventaris('["a/b.pdf"]'), null); // geen objecten
  assert.equal(leesInventaris('[{"group":"Personen"}]'), null); // pad verplicht
  assert.equal(leesInventaris('[{"path":"a/b.pdf","owner":7}]'), null); // verkeerd type
  assert.deepEqual(leesInventaris("[]"), []);
});

// ---------------------------------------------------------------------------
// Pad en mapnaam
// ---------------------------------------------------------------------------

test("paden worden per segment vergeleken, niet als losse tekst", () => {
  assert.deepEqual(padDelen("Data\\Personen\\Piotr Nowak\\a.pdf"), ["Data", "Personen", "Piotr Nowak", "a.pdf"]);
  assert.equal(padSuffix(["Data", "Personen", "a.pdf"], ["Personen", "a.pdf"]), true);
  assert.equal(padSuffix(["Data", "Personen", "a.pdf"], ["PERSONEN", "A.PDF"]), true);
  // "nen/a.pdf" is wel een tekst-achtervoegsel van ".../Personen/a.pdf", geen pad-achtervoegsel.
  assert.equal(padSuffix(["Data", "Personen", "a.pdf"], ["nen", "a.pdf"]), false);
  assert.equal(padSuffix(["a.pdf"], ["Data", "a.pdf"]), false);
  assert.equal(padSuffix(["a.pdf"], []), false);
});

test("groep en eigenaar komen uit het pad, ook zonder inventaris", () => {
  assert.deepEqual(uitPad("Data/Personen/Piotr Nowak/contract.pdf"), {
    groep: "Personen",
    eigenaar: "Piotr Nowak",
  });
  assert.deepEqual(uitPad("Bedrijven/Shell Pernis/2026/raam.pdf"), {
    groep: "Bedrijven",
    eigenaar: "Shell Pernis",
  });
  assert.deepEqual(uitPad("Offertes en orders/Boskalis/of-1.pdf").groep, "Offertes en orders");
  assert.deepEqual(uitPad("Van alles/los.pdf"), { groep: null, eigenaar: null });
  // Een map zonder bestand eronder levert geen eigenaar op.
  assert.deepEqual(uitPad("Data/Personen/los.pdf"), { groep: "Personen", eigenaar: null });

  assert.deepEqual([...IMPORT_GROEPEN], ["Personen", "Bedrijven", "Controle", "Archief", "Offertes en orders"]);
  assert.equal(isImportGroep("personen"), true);
  assert.equal(isImportGroep("Dossiers"), false);
});

test("een dossier wordt alleen gekoppeld bij exact één naamgenoot", () => {
  assert.deepEqual(zoekDoel(DOELEN, "Personen", "piotr nowak"), { doel: DOELEN[0], aantal: 1 });
  // Diakrieten en strepen door de letter heen mogen verschillen (Michal/Michał).
  assert.deepEqual(zoekDoel(DOELEN, "Personen", "Michal Wojcik"), { doel: DOELEN[1], aantal: 1 });
  // Rechtsvorm telt niet mee bij een bedrijf.
  assert.deepEqual(zoekDoel(DOELEN, "Bedrijven", "Boskalis Nederland"), { doel: DOELEN[3], aantal: 1 });
  // Bijna is niet goed genoeg: geen deelmatches.
  assert.deepEqual(zoekDoel(DOELEN, "Personen", "P. Nowak"), { doel: null, aantal: 0 });
  assert.deepEqual(zoekDoel(DOELEN, "Personen", "Shell Pernis"), { doel: null, aantal: 0 });
  assert.deepEqual(zoekDoel(DOELEN, "Bedrijven", "Piotr Nowak"), { doel: null, aantal: 0 });
  assert.deepEqual(zoekDoel(DOELEN, "Personen", "  "), { doel: null, aantal: 0 });

  const tweeling: ImportDoel[] = [
    { soort: "consultant", id: "a", naam: "Jan Jansen" },
    { soort: "employee", id: "b", naam: "Jan Jansen" },
  ];
  assert.deepEqual(zoekDoel(tweeling, "Personen", "Jan Jansen"), { doel: null, aantal: 2 });
});

// ---------------------------------------------------------------------------
// Het plan
// ---------------------------------------------------------------------------

test("een eenduidig pad met één naamgenoot staat voorgevinkt", () => {
  const plan = maakPlan([bestand("Data/Personen/Piotr Nowak/contract.pdf")], [inv()], DOELEN);
  assert.deepEqual(
    plan.map((r) => [r.reden, r.gekozen, r.doel?.id, r.groep]),
    [["gekozen", true, "c1", "Personen"]],
  );
  assert.equal(geplandeRegels(plan).length, 1);
});

test("de bovenliggende map óf een submap kiezen geeft dezelfde koppeling", () => {
  const inventaris = [inv()];
  // Submap gekozen: het pad van de browser is korter dan dat van de inventaris.
  const submap = maakPlan([bestand("Piotr Nowak/contract.pdf")], inventaris, DOELEN);
  assert.equal(submap[0].reden, "gekozen");
  assert.equal(submap[0].doel?.id, "c1");
  // Een map hóger gekozen: nu is het pad van de browser langer.
  const hoger = maakPlan([bestand("D:/Q4S/Data/Personen/Piotr Nowak/contract.pdf")], inventaris, DOELEN);
  assert.equal(hoger[0].reden, "gekozen");
  assert.equal(hoger[0].doel?.id, "c1");
});

test("zonder inventaris koppelt de import op de mappenstructuur zelf", () => {
  const plan = maakPlan(
    [bestand("Data/Personen/Sem de Snoo/arbeidsovereenkomst.pdf"), bestand("Data/Bedrijven/Shell Pernis/raam.pdf")],
    null,
    DOELEN,
  );
  assert.deepEqual(plan.map((r) => [r.reden, r.doel?.id]), [["gekozen", "e1"], ["gekozen", "k2"]]);
});

test("alles wat niet eenduidig is blijft ongevinkt, met een reden", () => {
  const inventaris = [
    inv(),
    inv({ path: "Data/Archief/Piotr Nowak/oud.pdf", group: "Archief" }),
    inv({ path: "Offertes en orders/Boskalis Nederland/of-1.pdf", group: "Offertes en orders", owner: "Boskalis Nederland" }),
    inv({ path: "Data/Controle/Shell Pernis/factuur.pdf", group: "Controle", owner: "Shell Pernis" }),
    inv({ path: "Data/Personen/Jan Onbekend/contract.pdf", owner: "Jan Onbekend" }),
    inv({ path: "Data/Personen/Hans Hermans/contract.pdf", owner: "Piet Pieters" }),
  ];
  const plan = maakPlan(
    [
      bestand("Data/Archief/Piotr Nowak/oud.pdf"),
      bestand("Offertes en orders/Boskalis Nederland/of-1.pdf"),
      bestand("Data/Controle/Shell Pernis/factuur.pdf"),
      bestand("Data/Personen/Jan Onbekend/contract.pdf"),
      bestand("Data/Personen/Hans Hermans/contract.pdf"),
      bestand("Data/Personen/Piotr Nowak/niet-in-de-lijst.pdf"),
    ],
    inventaris,
    DOELEN,
  );
  assert.deepEqual(plan.map((r) => r.reden), [
    "archief",
    "offerte",
    "controle",
    "geen-naam",
    "naam-wijkt-af",
    "onbekend",
  ]);
  assert.equal(plan.some((r) => r.gekozen), false);
  // Ook een geweigerde regel laat zien waar hij vandaan kwam, voor het nakijken.
  assert.equal(plan[0].eigenaar, "Piotr Nowak");
  assert.equal(plan[0].groep, "Archief");
});

test("twee dossiers met dezelfde naam koppelen we niet", () => {
  const tweeling = [...DOELEN, { soort: "employee" as const, id: "e9", naam: "Piotr Nowak" }];
  const plan = maakPlan([bestand("Data/Personen/Piotr Nowak/contract.pdf")], [inv()], tweeling);
  assert.deepEqual(plan.map((r) => [r.reden, r.gekozen, r.doel]), [["dubbele-naam", false, null]]);
});

test("een pad dat bij meerdere regels past is een conflict, beide kanten op", () => {
  // Twee inventarisregels passen bij één bestand.
  const tweeRegels = maakPlan(
    [bestand("Personen/Piotr Nowak/contract.pdf")],
    [inv(), inv({ path: "Archief/Personen/Piotr Nowak/contract.pdf", group: "Archief" })],
    DOELEN,
  );
  assert.equal(tweeRegels[0].reden, "pad-conflict");

  // En één inventarisregel die bij twee gekozen bestanden past.
  const tweeBestanden = maakPlan(
    [
      bestand("Data/Personen/Piotr Nowak/contract.pdf"),
      bestand("Backup/Data/Personen/Piotr Nowak/contract.pdf"),
    ],
    [inv()],
    DOELEN,
  );
  assert.deepEqual(tweeBestanden.map((r) => r.reden), ["pad-conflict", "pad-conflict"]);
});

test("dubbele bestanden: binnen de keuze, en bij opnieuw importeren", () => {
  const twee = maakPlan(
    [
      bestand("Data/Personen/Piotr Nowak/contract.pdf"),
      bestand("Data/Personen/Piotr Nowak/kopie/contract.pdf"),
    ],
    null,
    DOELEN,
  );
  assert.deepEqual(twee.map((r) => r.reden), ["gekozen", "dubbel"]);

  // Dezelfde map nog eens importeren: alles ligt er al.
  const eerste = maakPlan([bestand("Data/Personen/Piotr Nowak/contract.pdf")], null, DOELEN);
  const sleutels = geplandeRegels(eerste).map((r) => dedupeSleutel(r.doel!, r.naam, r.grootte));
  const nogmaals = maakPlan([bestand("Data/Personen/Piotr Nowak/contract.pdf")], null, DOELEN, sleutels);
  assert.deepEqual(nogmaals.map((r) => [r.reden, r.gekozen]), [["dubbel", false]]);
  // Het doel blijft zichtbaar, zodat je kunt zien wáár het al ligt.
  assert.equal(nogmaals[0].doel?.id, "c1");

  // Zelfde inhoud onder een andere naam: de sha256 vangt het alsnog.
  const zelfdeInhoud = maakPlan(
    [
      bestand("Data/Personen/Piotr Nowak/contract.pdf", { sha256: "AB12" }),
      bestand("Data/Personen/Piotr Nowak/contract-def.pdf", { sha256: "ab12" }),
    ],
    null,
    DOELEN,
  );
  assert.deepEqual(zelfdeInhoud.map((r) => r.reden), ["gekozen", "dubbel"]);
});

test("te grote en lege bestanden gaan niet mee", () => {
  const plan = maakPlan(
    [
      bestand("Data/Personen/Piotr Nowak/groot.pdf", { grootte: MAX_IMPORT_BESTAND_BYTES + 1 }),
      bestand("Data/Personen/Piotr Nowak/leeg.pdf", { grootte: 0 }),
      bestand("Data/Personen/Piotr Nowak/net-goed.pdf", { grootte: MAX_IMPORT_BESTAND_BYTES }),
    ],
    null,
    DOELEN,
  );
  assert.deepEqual(plan.map((r) => r.reden), ["te-groot", "leeg", "gekozen"]);
  // Onder de 4 MB die Next per server action toestaat (zie next.config.ts).
  assert.ok(MAX_IMPORT_BESTAND_BYTES < 4 * 1024 * 1024);
});

test("de sha256 uit de inventaris vangt hetzelfde stuk onder een andere naam", () => {
  const inventaris = [
    inv({ path: "Data/Personen/Piotr Nowak/contract.pdf", sha256: "AB12" }),
    inv({ path: "Data/Personen/Piotr Nowak/contract-definitief.pdf", sha256: "ab12" }),
  ];
  const plan = maakPlan(
    [
      bestand("Data/Personen/Piotr Nowak/contract.pdf"),
      bestand("Data/Personen/Piotr Nowak/contract-definitief.pdf", { grootte: 2048 }),
    ],
    inventaris,
    DOELEN,
  );
  assert.deepEqual(plan.map((r) => r.reden), ["gekozen", "dubbel"]);
});

test("de categorie in het dossier volgt alleen een bestandsnaam die het echt zegt", () => {
  assert.equal(dossierCategorie("Overeenkomst van opdracht 2026.pdf"), "CONTRACT");
  assert.equal(dossierCategorie("Q4S-OVO-2026-001 getekend.pdf"), "CONTRACT");
  assert.equal(dossierCategorie("KvK-uittreksel.pdf"), "KVK");
  assert.equal(dossierCategorie("Uittreksel handelsregister.pdf"), "KVK");
  assert.equal(dossierCategorie("paspoort scan.jpg"), "ID");
  assert.equal(dossierCategorie("ID.pdf"), "ID");
  // Niets zeggende namen vullen nooit stilletjes een verplicht dossierstuk.
  assert.equal(dossierCategorie("scan0012.pdf"), "OVERIG");
  assert.equal(dossierCategorie("Urenstaat week 42.xlsx"), "OVERIG");
  assert.equal(dossierCategorie("Identificatieplicht-folder.pdf"), "OVERIG");
});

test("elke reden heeft een uitleg voor in de nalooplijst", () => {
  const redenen = new Set(
    maakPlan(
      [
        bestand("Data/Personen/Piotr Nowak/a.pdf"),
        bestand("Van alles/b.pdf"),
        bestand("Data/Archief/Piotr Nowak/c.pdf"),
      ],
      null,
      DOELEN,
    ).map((r) => r.reden),
  );
  for (const r of redenen) assert.ok(REDEN_UITLEG[r], `geen uitleg voor ${r}`);
  assert.equal(Object.keys(REDEN_UITLEG).length, 12);
});
