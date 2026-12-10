import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LAGEN,
  bouwLagen,
  dagKey,
  dagenTussen,
  dezeWeek,
  laagVan,
  opDag,
  perDag,
  plusDagen,
  teDoen,
  tellingen,
  venster,
  zichtbareLagen,
  type LaagId,
  type LagenBron,
} from "../src/lib/agenda-lagen";
import { dutchHolidayList, dutchHolidays } from "../src/lib/holidays";

// Lokale datums: de agenda rekent met lokale dagen, dus bouwen we de ISO-strings
// uit lokale Date-objecten (heen en terug is dan altijd dezelfde dag).
const op = (j: number, m: number, d: number, u = 0, min = 0) => new Date(j, m - 1, d, u, min).toISOString();

const NU = new Date(2026, 11, 10, 10, 0); // donderdag 10 december 2026
const V = venster("2026-11-30", "2027-01-10");

/** Alles, inclusief de feestdagen (die komen uit de berekening, niet uit de bron). */
function alle(bron: LagenBron, v = V, nu = NU) {
  return bouwLagen(bron, v, nu);
}

/** Zonder de feestdaglaag — anders staan Kerst en Nieuwjaar in élke verwachting. */
function items(bron: LagenBron, v = V, nu = NU) {
  return alle(bron, v, nu).filter((i) => i.laag !== "feestdag");
}

// --- Dagsleutels -----------------------------------------------------------

test("dagsleutels zijn lokale dagen en rekenen vooruit en achteruit", () => {
  assert.equal(dagKey(op(2026, 12, 10, 23, 30)), "2026-12-10");
  assert.equal(plusDagen("2026-12-31", 1), "2027-01-01");
  assert.equal(plusDagen("2027-01-01", -1), "2026-12-31");
  assert.equal(dagenTussen("2026-12-10", "2026-12-17"), 7);
  assert.equal(dagenTussen("2026-12-17", "2026-12-10"), -7);
});

// --- De lagen zelf ---------------------------------------------------------

test("elke laag heeft een label, een kleur, een icoon en een werkplek", () => {
  const ids = new Set<string>();
  for (const l of LAGEN) {
    assert.ok(l.label.length > 0, `${l.id} zonder label`);
    assert.ok(l.kleur.length > 0, `${l.id} zonder kleur`);
    assert.ok(l.icoon.length > 0, `${l.id} zonder icoon`);
    assert.match(l.hub, /^\//, `${l.id} zonder werkplek`);
    assert.equal(ids.has(l.id), false, `dubbele laag ${l.id}`);
    ids.add(l.id);
    assert.equal(laagVan(l.id as LaagId).label, l.label);
  }
});

test("zichtbare lagen volgen de toegestane werkplekken", () => {
  assert.equal(zichtbareLagen(null).length, LAGEN.length);
  const alleen = zichtbareLagen(["/agenda"]);
  assert.ok(alleen.includes("afspraak"));
  assert.ok(alleen.includes("verjaardag"));
  assert.equal(alleen.includes("factuur"), false);
  assert.equal(alleen.includes("contract"), false);
  // Wie de facturatie mag zien, ziet ook de geldlagen.
  assert.ok(zichtbareLagen(["/facturatie"]).includes("betaaldag"));
});

// --- Afspraken -------------------------------------------------------------

test("een afspraak krijgt tijd, kleur per soort en een link naar het dossier", () => {
  const [a] = items({
    afspraken: [
      {
        id: "e1",
        titel: "Intake ACME",
        soort: "VISIT",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 15, 9, 30),
        eind: op(2026, 12, 15, 10, 45),
        locatie: "Rotterdam",
        gekoppeld: "ACME BV",
        toegewezenId: "m1",
        toegewezen: "Sem de Snoo",
      },
    ],
  });
  assert.equal(a.laag, "afspraak");
  assert.equal(a.dag, "2026-12-15");
  assert.equal(a.tijd, "09:30–10:45");
  assert.equal(a.minuut, 9 * 60 + 30);
  assert.equal(a.kleur, "violet"); // VISIT = bedrijfsbezoek
  assert.equal(a.icoon, "bezoek");
  assert.equal(a.href, "/agenda/e1");
  assert.equal(a.sub, "ACME BV · Rotterdam · Sem de Snoo");
  assert.equal(a.persoonId, "m1");
  assert.equal(a.telaat, false);
});

test("een afspraak van de hele dag heeft geen tijd en sorteert bovenaan", () => {
  const [a] = items({
    afspraken: [
      {
        id: "e2",
        titel: "Beurs",
        soort: "MEETING",
        status: "PLANNED",
        heleDag: true,
        start: op(2026, 12, 15, 0, 0),
        eind: null,
        locatie: null,
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
    ],
  });
  assert.equal(a.tijd, null);
  assert.equal(a.minuut, -1);
});

test("een geplande afspraak in het verleden is te laat, een afgeronde niet", () => {
  const gemeen = {
    soort: "MEETING",
    heleDag: false,
    eind: null,
    locatie: null,
    gekoppeld: null,
    toegewezenId: null,
    toegewezen: null,
  };
  const uit = items({
    afspraken: [
      { ...gemeen, id: "oud", titel: "Was gepland", status: "PLANNED", start: op(2026, 12, 1, 9, 0) },
      { ...gemeen, id: "klaar", titel: "Afgerond", status: "DONE", start: op(2026, 12, 2, 9, 0) },
    ],
  });
  assert.deepEqual(
    uit.map((i) => [i.titel, i.telaat, i.gedaan]),
    [
      ["Was gepland", true, false],
      ["Afgerond", false, true],
    ],
  );
});

// --- Afwezigheid -----------------------------------------------------------

test("afwezigheid is één item over een reeks dagen en staat op elke dag", () => {
  const uit = items({
    verlof: [
      {
        id: "l1",
        naam: "Jan Bakker",
        medewerkerId: "m2",
        soort: "VAKANTIE",
        van: op(2026, 12, 14),
        tot: op(2026, 12, 18),
        opmerking: "wintersport",
      },
    ],
  });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].dag, "2026-12-14");
  assert.equal(uit[0].totDag, "2026-12-18");
  assert.equal(uit[0].sub, "Vakantie · wintersport");
  assert.equal(opDag(uit[0], "2026-12-16"), true);
  assert.equal(opDag(uit[0], "2026-12-19"), false);

  const dagen = perDag(uit, V);
  assert.equal(dagen.get("2026-12-14")?.length, 1);
  assert.equal(dagen.get("2026-12-18")?.length, 1);
  assert.equal(dagen.has("2026-12-19"), false);
});

test("ziekte krijgt het ziek-icoon en de rode verlofkleur", () => {
  const [z] = items({
    verlof: [
      { id: "l2", naam: "Piet", medewerkerId: "m3", soort: "ZIEK", van: op(2026, 12, 10), tot: op(2026, 12, 10), opmerking: null },
    ],
  });
  assert.equal(z.icoon, "ziek");
  assert.equal(z.kleur, "red");
  assert.equal(z.sub, "Ziek");
});

test("verlof dat vóór het venster begint wordt op het venster geknipt", () => {
  const uit = items({
    verlof: [
      { id: "l3", naam: "Lange vakantie", medewerkerId: "m4", soort: "VAKANTIE", van: op(2026, 11, 20), tot: op(2026, 12, 2), opmerking: null },
    ],
  });
  assert.equal(uit.length, 1);
  const dagen = perDag(uit, V);
  assert.equal(dagen.has("2026-11-29"), false);
  assert.equal(dagen.has("2026-11-30"), true);
  assert.equal(dagen.get("2026-12-02")?.length, 1);
});

// --- Taken -----------------------------------------------------------------

test("alleen taken met een deadline komen op de kalender, te laat wordt rood", () => {
  const uit = items({
    taken: [
      { id: "t1", titel: "Bellen", deadline: op(2026, 12, 8), prioriteit: "HIGH", klaar: false, toegewezenId: "m1", toegewezen: "Sem" },
      { id: "t2", titel: "Zonder datum", deadline: null, prioriteit: "LOW", klaar: false, toegewezenId: null, toegewezen: null },
      { id: "t3", titel: "Al klaar", deadline: op(2026, 12, 9), prioriteit: "LOW", klaar: true, toegewezenId: null, toegewezen: null },
    ],
  });
  assert.deepEqual(uit.map((i) => i.titel), ["Bellen", "Al klaar"]);
  assert.equal(uit[0].telaat, true);
  assert.equal(uit[0].kleur, "red"); // hoge prioriteit
  assert.equal(uit[1].telaat, false);
  assert.equal(uit[1].gedaan, true);
});

// --- Meldingen (laag "Te doen") -------------------------------------------

test("open meldingen uit het belletje komen als Te doen op vandaag", () => {
  const uit = items({
    meldingen: [
      { key: "betalen", label: "Freelancers betalen", href: "/facturatie/inkoop", late: 2, today: 1, future: 0 },
      { key: "taken", label: "Taken", href: "/agenda", late: 0, today: 0, future: 5 },
    ],
  });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].laag, "tedoen");
  assert.equal(uit[0].dag, "2026-12-10");
  assert.equal(uit[0].titel, "Freelancers betalen (3)");
  assert.equal(uit[0].telaat, true);
  assert.equal(uit[0].href, "/facturatie/inkoop");
  assert.match(uit[0].sub ?? "", /2 te laat/);
});

test("meldingen staan in prioriteitsvolgorde: wat te laat is bovenaan", () => {
  const uit = items({
    meldingen: [
      { key: "taken", label: "Taken", href: "/agenda", late: 0, today: 3, future: 0 },
      { key: "betalen", label: "Freelancers betalen", href: "/facturatie/inkoop", late: 1, today: 0, future: 0 },
    ],
  });
  assert.deepEqual(uit.map((i) => i.titel), ["Freelancers betalen (1)", "Taken (3)"]);
});

// --- Verjaardagen, jubilea, feestdagen -------------------------------------

test("een verjaardag komt elk jaar terug binnen het venster", () => {
  const uit = items({
    mensen: [
      { id: "p1", naam: "Jan Bakker", geboortedatum: op(1988, 1, 4), sinds: null, href: "/medewerkers/p1", medewerkerId: "p1" },
    ],
  });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].dag, "2027-01-04");
  assert.equal(uit[0].titel, "Verjaardag: Jan Bakker");
  assert.equal(uit[0].laag, "verjaardag");
});

test("een schrikkel-verjaardag valt in een gewoon jaar op 28 februari", () => {
  const schrikkel = items(
    { mensen: [{ id: "p2", naam: "Lies", geboortedatum: op(2000, 2, 29), sinds: null, href: null, medewerkerId: null }] },
    venster("2027-02-01", "2027-03-01"),
  );
  assert.equal(schrikkel[0].dag, "2027-02-28");
  const echt = items(
    { mensen: [{ id: "p2", naam: "Lies", geboortedatum: op(2000, 2, 29), sinds: null, href: null, medewerkerId: null }] },
    venster("2028-02-01", "2028-03-01"),
  );
  assert.equal(echt[0].dag, "2028-02-29");
});

test("jubileum: het eerste jaar en daarna elk lustrum", () => {
  const persoon = (sinds: string) => ({
    mensen: [{ id: "p3", naam: "Jan", geboortedatum: null, sinds, href: null, medewerkerId: "p3" }],
  });
  const eenJaar = items(persoon(op(2025, 12, 15)));
  assert.equal(eenJaar.length, 1);
  assert.equal(eenJaar[0].sub, "1 jaar in dienst");
  const vijf = items(persoon(op(2021, 12, 15)));
  assert.equal(vijf[0].sub, "5 jaar in dienst");
  // Twee of drie jaar is geen jubileum.
  assert.deepEqual(items(persoon(op(2023, 12, 15))), []);
  // Een gedetacheerde is niet "in dienst".
  const zzp = items({
    mensen: [{ id: "p4", naam: "Kees", geboortedatum: null, sinds: op(2016, 12, 15), href: null, medewerkerId: null }],
  });
  assert.equal(zzp[0].sub, "10 jaar samenwerking");
});

test("feestdagen worden berekend, met Pasen, Hemelvaart en Pinksteren", () => {
  // Paaszondag 2027 = 28 maart.
  const lijst = dutchHolidayList(2027);
  const op2027 = new Map(lijst.map((f) => [f.naam, f.dag]));
  assert.equal(op2027.get("Eerste Paasdag"), "2027-03-28");
  assert.equal(op2027.get("Goede Vrijdag"), "2027-03-26");
  assert.equal(op2027.get("Tweede Paasdag"), "2027-03-29");
  assert.equal(op2027.get("Hemelvaartsdag"), "2027-05-06");
  assert.equal(op2027.get("Eerste Pinksterdag"), "2027-05-16");
  assert.equal(op2027.get("Tweede Pinksterdag"), "2027-05-17");
  assert.equal(op2027.get("Koningsdag"), "2027-04-27");
  assert.equal(op2027.get("Bevrijdingsdag"), "2027-05-05");
  // 27 april 2025 was een zondag → Koningsdag schuift naar 26 april.
  assert.equal(new Map(dutchHolidayList(2025).map((f) => [f.naam, f.dag])).get("Koningsdag"), "2025-04-26");
  // De set die het verlof telt blijft precies dezelfde dagen bevatten.
  assert.deepEqual([...dutchHolidays(2027)].sort(), lijst.map((f) => f.dag).sort());
});

test("feestdagen in het venster worden items, ook over de jaargrens", () => {
  const uit = alle({}).filter((i) => i.laag === "feestdag");
  assert.deepEqual(
    uit.map((i) => [i.dag, i.titel]),
    [
      ["2026-12-25", "Eerste Kerstdag"],
      ["2026-12-26", "Tweede Kerstdag"],
      ["2027-01-01", "Nieuwjaarsdag"],
    ],
  );
});

// --- Afgeleid uit de rest van de back-office -------------------------------

test("contract vervalt: dezelfde 30-dagen-regel als de contractenlijst", () => {
  const c = (id: string, eind: string | null, geldend = true) => ({
    id,
    naam: `Contract ${id}`,
    href: `/contracten/${id}`,
    eind,
    duur: null,
    geldend,
  });
  const uit = items({
    contracten: [
      c("binnen", op(2026, 12, 20)), // over 10 dagen → wel
      c("ver", op(2027, 1, 9)), // over 30 dagen → nog net
      c("verlopen", op(2026, 12, 5)), // al om en nog geldend → rood
      c("concept", op(2026, 12, 5), false), // al om maar geldt niet → niet
    ],
  });
  assert.deepEqual(uit.map((i) => i.sleutel), [
    "contract:verlopen",
    "contract:binnen",
    "contract:ver",
  ]);
  assert.equal(uit[0].telaat, true);
  assert.equal(uit[0].sub, "verlopen");
  assert.equal(uit[1].sub, "over 10 d");
});

test("een contract zonder einddatum geeft geen item", () => {
  assert.deepEqual(
    items({ contracten: [{ id: "x", naam: "Onbepaald", href: "/contracten/x", eind: null, duur: "4 maanden", geldend: true }] }),
    [],
  );
});

test("proeftijd die al om is blijft staan, maar niet als 'te laat'", () => {
  const uit = items({
    proeftijden: [
      { id: "d1", naam: "Nieuwe collega", href: "/contracten/nieuw/arbeidsovereenkomst?doc=d1", einde: op(2026, 12, 31) },
      { id: "d2", naam: "Al vast", href: "/contracten/nieuw/arbeidsovereenkomst?doc=d2", einde: op(2026, 12, 1) },
    ],
  });
  assert.deepEqual(uit.map((i) => [i.titel, i.gedaan, i.telaat]), [
    ["Proeftijd eindigt: Al vast", true, false],
    ["Proeftijd eindigt: Nieuwe collega", false, false],
  ]);
});

test("certificaat, plaatsing, evaluatie, factuur, betaaldag, urenstaat en interview", () => {
  const uit = items({
    certificaten: [{ id: "c1", naam: "VCA", persoon: "Jan Bakker", href: "/werknemers/w1", verloopt: op(2026, 12, 20) }],
    plaatsingen: [{ id: "pl1", naam: "Jan Bakker", klant: "ACME", href: "/plaatsingen/pl1", start: op(2026, 12, 14), eind: op(2026, 12, 31) }],
    evaluaties: [{ id: "ev1", persoon: "Jan Bakker", href: "/evaluaties/ev1", datum: op(2026, 12, 1), definitief: false }],
    facturen: [{ id: "f1", nummer: "2026-001", klant: "ACME", href: "/facturatie/verkoop/f1", vervalt: op(2026, 12, 5), betaald: false }],
    betalingen: [{ id: "b1", nummer: "JB-12", persoon: "Jan Bakker", href: "/facturatie/inkoop/b1", betaaldag: op(2026, 12, 18) }],
    urenstaten: [{ sleutel: "week-50", dag: op(2026, 12, 16), periode: "week 50", aantal: 3, href: "/facturatie" }],
    interviews: [{ id: "k1", naam: "Nieuwe kandidaat", href: "/kandidaten/k1", datum: op(2026, 12, 17), gehouden: false }],
  });
  const op_ = new Map(uit.map((i) => [i.laag, i]));
  assert.equal(op_.get("certificaat")?.titel, "Certificaat verloopt: VCA");
  assert.equal(op_.get("evaluatie")?.titel, "Evaluatie te laat: Jan Bakker");
  assert.equal(op_.get("evaluatie")?.telaat, true);
  assert.equal(op_.get("factuur")?.titel, "Factuur 2026-001 te laat");
  assert.equal(op_.get("betaaldag")?.titel, "Betalen: Jan Bakker");
  assert.equal(op_.get("urenstaat")?.sub, "3 personen");
  assert.equal(op_.get("interview")?.titel, "Interview: Nieuwe kandidaat");
  // Plaatsing geeft twee items: start (groen) en stop (amber).
  const plaatsingen = uit.filter((i) => i.laag === "plaatsing");
  assert.deepEqual(plaatsingen.map((i) => [i.dag, i.kleur]), [
    ["2026-12-14", "green"],
    ["2026-12-31", "amber"],
  ]);
});

test("niets buiten het venster, hoe de bron er ook uitziet", () => {
  const bron: LagenBron = {
    afspraken: [
      {
        id: "ver",
        titel: "Volgend jaar",
        soort: "MEETING",
        status: "PLANNED",
        heleDag: true,
        start: op(2027, 6, 1),
        eind: null,
        locatie: null,
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
    ],
    certificaten: [{ id: "c9", naam: "Oud", persoon: "X", href: "/x", verloopt: op(2020, 1, 1) }],
  };
  assert.deepEqual(items(bron, venster("2026-12-01", "2026-12-31")), []);
});

// --- Wat de schermen ervan maken -------------------------------------------

test("sortering: dag, dan tijd, dan laag", () => {
  const uit = items({
    afspraken: [
      {
        id: "mid",
        titel: "Middag",
        soort: "MEETING",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 10, 14, 0),
        eind: null,
        locatie: null,
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
      {
        id: "ochtend",
        titel: "Ochtend",
        soort: "MEETING",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 10, 8, 0),
        eind: null,
        locatie: null,
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
    ],
    meldingen: [{ key: "taken", label: "Taken", href: "/agenda", late: 1, today: 0, future: 0 }],
  });
  // "Te doen" duurt de hele dag (minuut -1) en staat dus vóór de tijden.
  assert.deepEqual(uit.map((i) => i.titel), ["Taken (1)", "Ochtend", "Middag"]);
});

test("tellingen en de rails Te doen en Deze week", () => {
  const uit = items({
    verlof: [
      { id: "l1", naam: "Jan", medewerkerId: "m1", soort: "VAKANTIE", van: op(2026, 12, 9), tot: op(2026, 12, 12), opmerking: null },
    ],
    mensen: [
      { id: "p1", naam: "Piet", geboortedatum: op(1990, 12, 10), sinds: null, href: null, medewerkerId: "m2" },
      { id: "p2", naam: "Klaas", geboortedatum: op(1991, 12, 14), sinds: null, href: null, medewerkerId: "m3" },
    ],
    taken: [
      { id: "t1", titel: "Bellen", deadline: op(2026, 12, 10), prioriteit: "HIGH", klaar: false, toegewezenId: null, toegewezen: null },
    ],
    meldingen: [{ key: "betalen", label: "Betalen", href: "/facturatie/inkoop", late: 1, today: 0, future: 0 }],
    certificaten: [{ id: "c1", naam: "VCA", persoon: "Jan", href: "/x", verloopt: op(2026, 12, 12) }],
  });

  const som = tellingen(uit, "2026-12-10");
  assert.equal(som.afwezig, 1);
  assert.equal(som.jarig, 1);
  assert.equal(som.teDoen, 2); // de taak van vandaag + de melding
  assert.equal(som.weekJarig, 2); // Piet vandaag, Klaas op de 14e
  assert.equal(som.weekVervalt, 1); // het certificaat

  assert.deepEqual(
    teDoen(uit, "2026-12-10").map((i) => i.titel),
    ["Betalen (1)", "Bellen"],
  );
  assert.deepEqual(
    dezeWeek(uit, "2026-12-10").map((i) => i.titel),
    ["Verjaardag: Piet", "Certificaat verloopt: VCA", "Verjaardag: Klaas"],
  );
});
