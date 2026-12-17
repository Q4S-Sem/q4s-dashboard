import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, MAPPEN, SOORT_LABEL, SOORT_BADGE, VERVAL_WAARSCHUWING_DAGEN, VERVAL_LIJST_HREF,
  inWeergave, statusPil, vervalPil, vervalStand, vervaltBinnenkort, verlopenEnGeldend, vraagtAandacht,
  geldend, compleet, dagenTot, vrijeDatum, docWaarden, mapVan, isMap, mapUitUrl, isWeergave, groepVan,
  mapTellers, tariefLabel, isArchief, vervangenIds, isOpgesteld,
  dekkingVanContracten, dekkingPil, isKlantOvereenkomst, plaatsingGaten,
  dossierSignaal, ontbreekt, zoekTekst, vervalRang, totalen, vervalTellers, isDocument, vervalMelding,
  FASES, isFase, faseVan, faseToon, beginFase,
  type ContractRij, type Fase, type PlaatsingDekking,
} from "../src/lib/contracten-lijst";

const NU = new Date(2026, 11, 8, 15, 30); // di 8 dec 2026, middag
const iso = (jaar: number, maand: number, dag: number) => new Date(jaar, maand - 1, dag).toISOString();

const rij = (o: Partial<ContractRij> = {}): ContractRij => ({
  sleutel: "c1", contractId: "c1", href: "/contracten/c1", soort: "zzp", naam: "Piotr Nowak",
  sub: "Nowak Welding BV", kvk: "12345678", nummer: "Q4S-OVO-2026-001", status: "DRAFT",
  tarief: "€ 420", start: iso(2026, 1, 1), eind: iso(2027, 6, 1), duur: null, klant: "Shell Pernis",
  dossier: { contract: false, kvk: false, id: false }, vervangen: false, plaatsingen: [],
  bestanden: [], nieuwHref: null,
  uploadHref: null, laatsteWijziging: iso(2026, 12, 1), ...o,
});

const plaatsing = (o: Partial<PlaatsingDekking> = {}): PlaatsingDekking => ({
  id: "p1", titel: "NDT Inspector", klant: "Shell Pernis", persoon: "getekend", klantstuk: "getekend", ...o,
});

test("weergaven volgen de statussen die de data heeft", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "vervalt", "concept", "tekenen", "getekend", "zonder"]);
  assert.equal(isWeergave("vervalt"), true);
  assert.equal(isWeergave("looptaf"), false);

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

test("een upload bewijst geen ondertekening", () => {
  const geupload = rij({ contractId: null, status: null, dossier: { contract: true, kvk: false, id: false } });
  assert.equal(compleet(geupload), true);
  assert.equal(inWeergave(geupload, "getekend", NU), false);
  assert.equal(inWeergave(geupload, "zonder", NU), false);
  assert.deepEqual(statusPil(geupload), { label: "Geüpload", toon: "amber" });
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

// ---------------------------------------------------------------------------
// Mappen per soort document
// ---------------------------------------------------------------------------

test("mappen: personen, bedrijven, offertes en archief", () => {
  assert.deepEqual(MAPPEN.map((m) => m.id), ["personen", "bedrijven", "offertes", "archief"]);
  assert.equal(isMap("offertes"), true);
  assert.equal(isMap("blanco"), false);

  assert.equal(mapVan(rij({ soort: "zzp" }), NU), "personen");
  assert.equal(mapVan(rij({ soort: "los" }), NU), "personen");
  assert.equal(mapVan(rij({ soort: "personeel" }), NU), "personen");
  assert.equal(mapVan(rij({ soort: "arbeid" }), NU), "personen");
  assert.equal(mapVan(rij({ soort: "offerte" }), NU), "offertes");
  assert.equal(mapVan(rij({ soort: "klant" }), NU), "bedrijven");
});

test("gedeelde links met een oude mapnaam komen in de nieuwe map uit", () => {
  assert.equal(mapUitUrl("personen"), "personen");
  assert.equal(mapUitUrl("overeenkomst"), "personen");
  assert.equal(mapUitUrl("arbeidsovereenkomst"), "personen");
  assert.equal(mapUitUrl("offerte"), "offertes");
  assert.equal(mapUitUrl("onzin"), null);
  assert.equal(mapUitUrl(null), null);
  assert.equal(mapUitUrl(undefined), null);
});

test("archief: verlopen of vervangen — niet zomaar oud", () => {
  assert.equal(isArchief(rij({ eind: iso(2026, 11, 1) }), NU), true); // voorbij
  assert.equal(isArchief(rij({ eind: iso(2027, 6, 1), vervangen: true }), NU), true);
  assert.equal(isArchief(rij({ eind: iso(2026, 12, 8) }), NU), false); // vervalt vandaag
  assert.equal(isArchief(rij({ eind: null }), NU), false); // onbepaalde tijd
  // Al jaren niet aangeraakt, maar nog gewoon geldig → blijft bij Personen.
  assert.equal(
    mapVan(rij({ status: "SIGNED", eind: null, start: iso(2019, 1, 1), laatsteWijziging: iso(2019, 1, 1) }), NU),
    "personen",
  );
  // Het archief gaat vóór de eigen map.
  assert.equal(mapVan(rij({ soort: "offerte", eind: iso(2026, 1, 1) }), NU), "archief");
  assert.equal(mapVan(rij({ soort: "klant", vervangen: true }), NU), "archief");
});

test("vervangen: alleen door een nieuwer stuk voor dezelfde persoon én plaatsing", () => {
  const stuk = (id: string, reeks: string, vanaf: string, status = "SIGNED") => ({ id, reeks, vanaf, status });
  // Zelfde reeks: het oudste is opgevolgd.
  assert.deepEqual(
    [...vervangenIds([stuk("a", "c1|p1", "2024-01-01"), stuk("b", "c1|p1", "2026-01-01")])],
    ["a"],
  );
  // Andere plaatsing = eigen reeks: allebei blijven staan.
  assert.equal(vervangenIds([stuk("a", "c1|p1", "2024-01-01"), stuk("b", "c1|p2", "2026-01-01")]).size, 0);
  // Een concept vervangt niets, en wordt zelf ook niet gearchiveerd.
  assert.equal(
    vervangenIds([stuk("a", "c1|p1", "2024-01-01"), stuk("b", "c1|p1", "2026-01-01", "DRAFT")]).size,
    0,
  );
  // Eén stuk is nooit vervangen.
  assert.equal(vervangenIds([stuk("a", "c1|p1", "2024-01-01")]).size, 0);
  // Zelfde startdatum: het getekende exemplaar blijft staan.
  assert.deepEqual(
    [...vervangenIds([stuk("a", "c1|p1", "2026-01-01", "FINAL"), stuk("b", "c1|p1", "2026-01-01", "SIGNED")])],
    ["a"],
  );
});

test("groepskop: de persoon bij personen en archief, het bedrijf bij bedrijven en offertes", () => {
  assert.equal(groepVan(rij(), NU), "Piotr Nowak");
  assert.equal(groepVan(rij({ soort: "klant", naam: "Shell Pernis" }), NU), "Shell Pernis");
  assert.equal(groepVan(rij({ soort: "offerte", naam: "Inzet QC", klant: "Boskalis" }), NU), "Boskalis");
  assert.equal(groepVan(rij({ soort: "offerte", naam: "Inzet QC", klant: "  ", sub: null }), NU), "Zonder klant");
  assert.equal(groepVan(rij({ soort: "personeel", naam: "Sem de Snoo", klant: null }), NU), "Sem de Snoo");
  assert.equal(groepVan(rij({ naam: "  ", sub: null }), NU), "Zonder naam");
});

test("maptellers: aantal per map, met wat bijna om is en wat al om is", () => {
  const rijen = [
    rij({ sleutel: "a", eind: iso(2026, 12, 20), status: "SIGNED" }), // over 12 d
    rij({ sleutel: "b", eind: iso(2027, 6, 1) }), // ruim
    rij({ sleutel: "c", soort: "offerte", eind: null }),
    rij({ sleutel: "d", soort: "arbeid", eind: iso(2026, 11, 1), status: "SIGNED" }), // verlopen → archief
    rij({ sleutel: "e", soort: "personeel", eind: null, status: null }),
    rij({ sleutel: "f", soort: "klant", eind: null, status: null }),
  ];
  assert.deepEqual(mapTellers(rijen, NU), {
    personen: { aantal: 3, binnenkort: 1, verlopen: 0 },
    bedrijven: { aantal: 1, binnenkort: 0, verlopen: 0 },
    offertes: { aantal: 1, binnenkort: 0, verlopen: 0 },
    archief: { aantal: 1, binnenkort: 0, verlopen: 1 },
  });
});

// ---------------------------------------------------------------------------
// Dekking per plaatsing: beide kanten, en geen dekking uit een vreemd stuk
// ---------------------------------------------------------------------------

test("dekking: getekend telt alleen bij een getekend stuk, anders 'opgesteld'", () => {
  assert.equal(dekkingVanContracten([{ status: "SIGNED", getekend: false }]), "getekend");
  assert.equal(dekkingVanContracten([{ status: "FINAL", getekend: true }]), "getekend");
  assert.equal(dekkingVanContracten([{ status: "SENT", getekend: false }]), "opgesteld");
  assert.equal(dekkingVanContracten([{ status: "DRAFT", getekend: false }]), "opgesteld");
  assert.equal(dekkingVanContracten([]), "ontbreekt");
  // Eén getekend stuk naast een concept is genoeg.
  assert.equal(
    dekkingVanContracten([{ status: "DRAFT", getekend: false }, { status: "SIGNED", getekend: false }]),
    "getekend",
  );

  assert.deepEqual(dekkingPil("getekend"), { label: "getekend", toon: "groen" });
  assert.deepEqual(dekkingPil("opgesteld"), { label: "opgesteld, nog niet getekend", toon: "amber" });
  assert.deepEqual(dekkingPil("ontbreekt"), { label: "ontbreekt", toon: "rood" });
});

test("een klantdossier dekt alleen met een overeenkomst, niet met een factuur of urenstaat", () => {
  assert.equal(isKlantOvereenkomst("Getekend contract Q4S-OVO-2026-001"), true);
  assert.equal(isKlantOvereenkomst("Raamovereenkomst 2026"), true);
  assert.equal(isKlantOvereenkomst("Opdrachtbevestiging inhuur NDT"), true);
  assert.equal(isKlantOvereenkomst("Purchase order 4500123"), true);
  assert.equal(isKlantOvereenkomst("Factuur 2026-014"), false);
  assert.equal(isKlantOvereenkomst("Urenstaat week 42"), false);
  assert.equal(isKlantOvereenkomst("NDA"), false);
});

test("gaten per plaatsing: elke plaatsing heeft beide kanten nodig", () => {
  assert.equal(plaatsingGaten([plaatsing()]), 0);
  assert.equal(plaatsingGaten([plaatsing({ klantstuk: "ontbreekt" })]), 1);
  assert.equal(plaatsingGaten([plaatsing({ persoon: "opgesteld" })]), 1);
  assert.equal(
    plaatsingGaten([plaatsing(), plaatsing({ id: "p2", persoon: "ontbreekt" }), plaatsing({ id: "p3", klantstuk: "opgesteld" })]),
    2,
  );
  assert.equal(plaatsingGaten([]), 0);
});

test("een contract wordt niet 'getekend' van een los stuk elders in het dossier", () => {
  const dossier = { contract: true, kvk: false, id: false };
  // Concept van déze persoon, met een ouder contract in zijn dossier: dat zegt
  // niets over dit stuk — anders meldt de lijst een handtekening die er niet is.
  const concept = rij({ status: "DRAFT", dossier });
  assert.equal(isOpgesteld(concept), true);
  assert.equal(compleet(concept), false);
  assert.equal(geldend(concept), false);
  assert.equal(inWeergave(concept, "getekend", NU), false);
  // En een verlopen concept is dus ook geen rood alarm.
  assert.equal(verlopenEnGeldend(rij({ status: "DRAFT", dossier, eind: iso(2026, 11, 1) }), NU), false);

  // De persoonsregel zélf (nog niets opgesteld) leunt wél op het dossier.
  const persoon = rij({ contractId: null, status: null, dossier });
  assert.equal(isOpgesteld(persoon), false);
  assert.equal(compleet(persoon), true);
  assert.equal(geldend(persoon), true);
});

test("klantdossier: één eis, en die staat er wel of niet", () => {
  const leeg = rij({ soort: "klant", contractId: null, status: null, naam: "Shell Pernis", eind: null });
  assert.deepEqual(statusPil(leeg), { label: "Contract ontbreekt", toon: "amber" });
  assert.deepEqual(dossierSignaal(leeg), { label: "Geen overeenkomst", toon: "amber" });
  assert.deepEqual(ontbreekt(leeg), ["Getekende overeenkomst met dit bedrijf"]);

  const gevuld = rij({
    ...leeg,
    dossier: { contract: true, kvk: false, id: false },
    bestanden: [{ id: "d1", titel: "Raamovereenkomst", soort: "Contract", href: "/x", wanneer: iso(2026, 1, 1) }],
  });
  assert.deepEqual(statusPil(gevuld), { label: "In dossier", toon: "amber" });
  assert.deepEqual(dossierSignaal(gevuld), { label: "1 stuk", toon: "groen" });
  assert.deepEqual(ontbreekt(gevuld), []);
  assert.equal(tariefLabel("klant"), "Tarief");
  // Een bedrijf zonder overeenkomst hoort bij "Zonder contract".
  assert.equal(inWeergave(leeg, "zonder", NU), true);
  assert.equal(inWeergave(gevuld, "zonder", NU), false);
});

// ---------------------------------------------------------------------------
// De fases op "Nieuw contract"
// ---------------------------------------------------------------------------

test("fases: van concept naar getekend, READY en FINAL zijn hetzelfde", () => {
  assert.deepEqual(FASES.map((f) => f.id), ["concepten", "klaar", "wacht", "getekend"]);
  assert.equal(isFase("wacht"), true);
  assert.equal(isFase("verstuurd"), false);
  assert.equal(isFase(undefined), false);

  assert.equal(faseVan("DRAFT"), "concepten");
  assert.equal(faseVan("FINAL"), "klaar");
  assert.equal(faseVan("READY"), "klaar");
  assert.equal(faseVan("SENT"), "wacht");
  assert.equal(faseVan("SIGNED"), "getekend");
  assert.equal(faseVan(null), "klaar");

  assert.equal(faseToon("concepten"), "grijs");
  assert.equal(faseToon("klaar"), "amber");
  assert.equal(faseToon("wacht"), "amber");
  assert.equal(faseToon("getekend"), "groen");
});

test("zonder ?map= staat de eerste fase met werk open, getekend nooit vanzelf", () => {
  const alleen = (fase: Fase) => (f: Fase) => (f === fase ? 3 : 0);
  assert.equal(beginFase("wacht", () => 0), "wacht"); // keuze uit de URL gaat voor
  assert.equal(beginFase(null, () => 0), "klaar"); // niets te doen
  assert.equal(beginFase(undefined, alleen("wacht")), "wacht");
  assert.equal(beginFase("onzin", alleen("concepten")), "concepten");
  assert.equal(beginFase(null, alleen("getekend")), "klaar");
  // Ligt er in twee fases werk, dan opent de vroegste.
  assert.equal(beginFase(null, (f) => (f === "concepten" || f === "wacht" ? 1 : 0)), "concepten");
});

// ---------------------------------------------------------------------------
// Verval: de 30-dagen-drempel
// ---------------------------------------------------------------------------

test("verval: 29 en 30 dagen waarschuwen, 31 nog niet, voorbij is rood", () => {
  assert.equal(VERVAL_WAARSCHUWING_DAGEN, 30);
  assert.equal(dagenTot(iso(2027, 1, 6), NU), 29);
  assert.equal(dagenTot(iso(2027, 1, 7), NU), 30);
  assert.equal(dagenTot(iso(2027, 1, 8), NU), 31);

  assert.equal(vervalStand(rij({ eind: iso(2027, 1, 6) }), NU), "binnenkort");
  assert.equal(vervalStand(rij({ eind: iso(2027, 1, 7) }), NU), "binnenkort");
  assert.equal(vervalStand(rij({ eind: iso(2027, 1, 8) }), NU), "later");
  assert.equal(vervalStand(rij({ eind: iso(2026, 12, 8) }), NU), "binnenkort"); // vandaag
  assert.equal(vervalStand(rij({ eind: iso(2026, 12, 7) }), NU), "verlopen");
  assert.equal(vervalStand(rij({ eind: null }), NU), "geen");

  assert.deepEqual(vervalPil(rij({ eind: iso(2026, 12, 31) }), NU), { label: "over 23 d", toon: "amber" });
  assert.deepEqual(vervalPil(rij({ eind: iso(2026, 12, 8) }), NU), { label: "vervalt vandaag", toon: "amber" });
  assert.deepEqual(vervalPil(rij({ eind: iso(2026, 12, 1) }), NU), { label: "verlopen", toon: "rood" });
  assert.deepEqual(vervalPil(rij({ eind: iso(2027, 6, 1) }), NU), { label: "over 6 mnd", toon: "groen" });
  assert.deepEqual(vervalPil(rij({ eind: iso(2029, 1, 1) }), NU), { label: "over 2 jaar", toon: "groen" });
  assert.deepEqual(vervalPil(rij({ eind: null, duur: "4 maanden met verlenging" }), NU), {
    label: "4 maanden met verlenging",
    toon: "grijs",
  });
  assert.deepEqual(vervalPil(rij({ eind: null, duur: "  " }), NU), { label: "Geen einddatum", toon: "grijs" });
});

test("verlopen vraagt alleen aandacht als het stuk nog lijkt te gelden", () => {
  const voorbij = { eind: iso(2026, 11, 1) };
  assert.equal(geldend(rij({ status: "SIGNED" })), true);
  assert.equal(geldend(rij({ status: "SENT" })), true);
  assert.equal(geldend(rij({ status: "DRAFT" })), false);
  // Een persoonsregel (nog niets opgesteld) met een getekend exemplaar in het dossier.
  assert.equal(
    geldend(rij({ contractId: null, status: null, dossier: { contract: true, kvk: false, id: false } })),
    true,
  );

  assert.equal(verlopenEnGeldend(rij({ ...voorbij, status: "SIGNED" }), NU), true);
  assert.equal(verlopenEnGeldend(rij({ ...voorbij, status: "DRAFT" }), NU), false);
  assert.equal(verlopenEnGeldend(rij({ eind: iso(2027, 6, 1), status: "SIGNED" }), NU), false);

  assert.equal(vervaltBinnenkort(rij({ eind: iso(2026, 12, 20) }), NU), true);
  assert.equal(vervaltBinnenkort(rij({ eind: iso(2026, 12, 1) }), NU), false); // al voorbij
  assert.equal(vervaltBinnenkort(rij({ eind: null }), NU), false);

  // De weergave pakt beide: bijna om, of al om terwijl het nog geldt.
  assert.equal(vraagtAandacht(rij({ eind: iso(2026, 12, 20), status: "DRAFT" }), NU), true);
  assert.equal(vraagtAandacht(rij({ ...voorbij, status: "SIGNED" }), NU), true);
  assert.equal(vraagtAandacht(rij({ ...voorbij, status: "DRAFT" }), NU), false);
  assert.equal(inWeergave(rij({ eind: iso(2026, 12, 20) }), "vervalt", NU), true);
  assert.equal(inWeergave(rij({ eind: iso(2027, 6, 1) }), "vervalt", NU), false);
});

test("een met de hand getypte einddatum wordt gelezen, onmogelijke datums niet", () => {
  assert.equal(vrijeDatum("31-10-2027"), iso(2027, 10, 31));
  assert.equal(vrijeDatum(" 1/11/2026 "), iso(2026, 11, 1));
  assert.equal(vrijeDatum("2027-10-31"), iso(2027, 10, 31));
  assert.equal(vrijeDatum("31.10.2027"), iso(2027, 10, 31));
  assert.equal(vrijeDatum("31-02-2027"), null); // bestaat niet
  assert.equal(vrijeDatum("ergens in 2027"), null);
  assert.equal(vrijeDatum(""), null);
  assert.equal(vrijeDatum(undefined), null);
  assert.equal(vrijeDatum("31-10-27"), null); // tweecijferig jaar is te onzeker
});

test("de velden van een opgeslagen document worden gelezen, kapotte JSON valt leeg", () => {
  assert.deepEqual(docWaarden('{"naam":"Sem","einddatum":"31-10-2027"}'), { naam: "Sem", einddatum: "31-10-2027" });
  assert.deepEqual(docWaarden("{"), {});
  assert.deepEqual(docWaarden("null"), {});
  assert.deepEqual(docWaarden('["a"]'), {});
  assert.deepEqual(docWaarden(""), {});

  // Samen met vrijeDatum: zo komt de einddatum van een arbeidsovereenkomst binnen.
  assert.equal(vrijeDatum(docWaarden('{"einddatum":"31-10-2027"}').einddatum), iso(2027, 10, 31));
  assert.equal(vrijeDatum(docWaarden("{}").einddatum), null);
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

test("offerte en arbeidsovereenkomst: het gaat alleen om het getekende exemplaar", () => {
  assert.deepEqual(dossierSignaal(rij({ soort: "offerte", status: "DRAFT" })), {
    label: "Nog niet verstuurd",
    toon: "grijs",
  });
  assert.deepEqual(dossierSignaal(rij({ soort: "offerte", status: "SENT" })), {
    label: "Wacht op handtekening",
    toon: "amber",
  });
  assert.deepEqual(
    dossierSignaal(rij({ soort: "arbeid", status: "SIGNED", dossier: { contract: true, kvk: false, id: false } })),
    { label: "Getekend pakket", toon: "groen" },
  );
  assert.deepEqual(ontbreekt(rij({ soort: "offerte", status: "SENT" })), ["Getekend exemplaar"]);
  assert.deepEqual(
    ontbreekt(rij({ soort: "arbeid", dossier: { contract: true, kvk: false, id: false } })),
    [],
  );

  assert.equal(SOORT_LABEL.los, "Nieuw persoon");
  assert.equal(SOORT_LABEL.offerte, "Offerte");
  assert.equal(SOORT_BADGE.zzp, null);
  assert.equal(SOORT_BADGE.arbeid, "arbeidscontract");
  assert.equal(tariefLabel("zzp"), "Dagtarief");
  assert.equal(tariefLabel("offerte"), "Uurtarief");
  assert.equal(tariefLabel("arbeid"), "Salaris");
  assert.equal(tariefLabel("personeel"), "Salaris");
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
});

test("sorteren op verval: wat het eerst afloopt bovenaan, zonder einddatum onderaan", () => {
  const snel = rij({ sleutel: "a", eind: iso(2026, 12, 20) });
  const laat = rij({ sleutel: "b", eind: iso(2027, 6, 1) });
  const geen = rij({ sleutel: "c", eind: null });
  assert.deepEqual(
    [laat, geen, snel].sort((x, y) => vervalRang(x, NU) - vervalRang(y, NU)).map((r) => r.sleutel),
    ["a", "b", "c"],
  );
});

test("totalen: opgesteld, te tekenen, zonder contract, en wat (bijna) verlopen is", () => {
  const rijen = [
    rij(),
    rij({ sleutel: "b", status: "SENT", eind: iso(2026, 12, 20) }),
    rij({ sleutel: "c", contractId: null, status: null }),
    rij({ sleutel: "d", status: "SIGNED", eind: iso(2026, 10, 1) }),
  ];
  assert.deepEqual(totalen(rijen, NU), {
    documenten: 3, tekenen: 1, zonder: 1, binnenkort: 1, verlopen: 1,
  });
  assert.deepEqual(vervalTellers(rijen, NU), { binnenkort: 1, verlopen: 1 });

  // Een persoon zonder contract is geen document; een geüpload exemplaar wel.
  assert.equal(isDocument(rij({ contractId: null, status: null })), false);
  assert.equal(isDocument(rij({ contractId: null, status: null, soort: "offerte" })), true);
  assert.equal(
    isDocument(rij({ contractId: null, status: null, soort: "personeel", dossier: { contract: true, kvk: false, id: false } })),
    true,
  );
});

// ---------------------------------------------------------------------------
// De melding in het belletje
// ---------------------------------------------------------------------------

test("melding: 29/30 dagen waarschuwt, 31 niet, verlopen is te laat", () => {
  const item = (eind: string | null, o: { geldend?: boolean; href?: string } = {}) => ({
    href: o.href ?? "/contracten/x",
    eind,
    geldend: o.geldend ?? true,
  });

  assert.deepEqual(vervalMelding([item(iso(2027, 1, 6))], NU), {
    verlopen: 0, binnenkort: 1, href: "/contracten/x",
  });
  assert.deepEqual(vervalMelding([item(iso(2027, 1, 7))], NU).binnenkort, 1);
  assert.deepEqual(vervalMelding([item(iso(2027, 1, 8))], NU), {
    verlopen: 0, binnenkort: 0, href: VERVAL_LIJST_HREF,
  });
  assert.deepEqual(vervalMelding([item(iso(2026, 12, 1))], NU), {
    verlopen: 1, binnenkort: 0, href: "/contracten/x",
  });

  // Concepten en onbepaalde tijd tellen niet mee.
  assert.deepEqual(vervalMelding([item(iso(2026, 12, 1), { geldend: false })], NU), {
    verlopen: 0, binnenkort: 0, href: VERVAL_LIJST_HREF,
  });
  assert.deepEqual(vervalMelding([item(null)], NU), { verlopen: 0, binnenkort: 0, href: VERVAL_LIJST_HREF });

  // Meerdere stukken → naar de lijst met de weergave al goed gezet.
  assert.deepEqual(
    vervalMelding([item(iso(2026, 12, 20), { href: "/a" }), item(iso(2026, 11, 1), { href: "/b" })], NU),
    { verlopen: 1, binnenkort: 1, href: VERVAL_LIJST_HREF },
  );
  assert.deepEqual(vervalMelding([], NU), { verlopen: 0, binnenkort: 0, href: VERVAL_LIJST_HREF });
});
