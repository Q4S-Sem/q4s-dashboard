import assert from "node:assert/strict";
import test from "node:test";
import {
  EIGEN_MAP, LEGE_EIGEN_MAPPEN, cvMappenSleutel, eigenMapId, eigenMapVan, hernoemMap, inEigenMap,
  leesEigenMappen, maakMap, mapAantal, mapNaam, mapVanCv, schrijfEigenMappen, verplaatsCv,
  verwijderMap, zonderVerdwenenCvs,
} from "../src/lib/cv-mappen";
import { inMap, type CvRij } from "../src/lib/cv-layout";

// ---------------------------------------------------------------------------
// EIGEN MAPPEN op "CV opmaak". De mappenboom was afgeleid en de pagina zei erbij
// dat zelf indelen "later" kon; nu kan het wél — maar model CvProfile heeft geen
// mapveld, dus de indeling staat per gebruiker in `localStorage` van die ene
// browser (zie src/lib/cv-mappen.ts).
//
// Wat deze test bewaakt:
//  1. De sleutel scheidt gebruikers, zodat een collega op dezelfde computer niet
//     in jouw mappen kijkt.
//  2. `localStorage` is onbetrouwbare invoer: rommel levert een lege indeling op,
//     nooit een kapotte pagina.
//  3. Een map weghalen of een CV verwijderen gooit nooit een CV weg.
// ---------------------------------------------------------------------------

function rij(id: string, over: Partial<CvRij> = {}): CvRij {
  return {
    id,
    naam: `Kandidaat ${id}`,
    volledigeNaam: `Kandidaat ${id}`,
    functie: "QA/QC Inspecteur",
    kandidaatId: null,
    kandidaatNaam: null,
    discipline: null,
    anoniem: true,
    bijgewerkt: "2026-12-15T10:00:00.000Z",
    bron: null,
    functies: 3,
    certificaten: 1,
    ...over,
  };
}

// --- De sleutel -------------------------------------------------------------

test("elke gebruiker heeft zijn eigen sleutel in deze browser", () => {
  assert.notEqual(cvMappenSleutel("gebruiker-a"), cvMappenSleutel("gebruiker-b"));
  // Zonder inlog (de open dev-modus) is er één sleutel; die browser heeft dan
  // ook maar één gebruiker.
  assert.equal(cvMappenSleutel(null), cvMappenSleutel(undefined));
  assert.ok(cvMappenSleutel(null).endsWith("lokaal"));
  // Een id uit een cookie hoort nooit los in een sleutel terecht te komen: alles
  // buiten letters, cijfers, `_` en `-` gaat eruit.
  assert.equal(cvMappenSleutel("../ander/../x y"), "q4s-cv-mappen-anderxy");
  assert.equal(cvMappenSleutel("   "), "q4s-cv-mappen-lokaal");
});

// --- Maken, hernoemen, weghalen ---------------------------------------------

test("een map maken: opgeschoonde naam, geen dubbele, geen lege", () => {
  let st = maakMap(LEGE_EIGEN_MAPPEN, "  Shortlist   TenneT  ");
  assert.equal(st.mappen.length, 1);
  assert.equal(st.mappen[0].naam, "Shortlist TenneT");

  // Leeg of alleen spaties levert geen map op.
  assert.equal(maakMap(st, "   "), st);
  assert.equal(maakMap(st, ""), st);
  // Dezelfde naam ook niet — twee mappen "Shortlist TenneT" helpen niemand.
  assert.equal(maakMap(st, "shortlist tennet"), st);

  st = maakMap(st, "Lassers 2027");
  assert.deepEqual(st.mappen.map((m) => m.naam), ["Shortlist TenneT", "Lassers 2027"]);
  assert.notEqual(st.mappen[0].id, st.mappen[1].id);

  // Een lange naam wordt afgekapt, niet geweigerd.
  const lang = maakMap(st, "x".repeat(200));
  assert.equal(lang.mappen[2].naam.length, EIGEN_MAP.maxNaam);

  // En er komt een plafond, anders groeit localStorage ongemerkt vol.
  let veel = LEGE_EIGEN_MAPPEN;
  for (let i = 0; i < EIGEN_MAP.maxMappen + 5; i++) veel = maakMap(veel, `Map ${i}`);
  assert.equal(veel.mappen.length, EIGEN_MAP.maxMappen);
});

test("hernoemen volgt dezelfde regels", () => {
  const st = maakMap(maakMap(LEGE_EIGEN_MAPPEN, "Shortlist"), "Lassers");
  const id = st.mappen[0].id;

  assert.equal(hernoemMap(st, id, " Shortlist TenneT ").mappen[0].naam, "Shortlist TenneT");
  assert.equal(hernoemMap(st, id, "  "), st);
  assert.equal(hernoemMap(st, id, "Lassers"), st);
  assert.equal(hernoemMap(st, "bestaat-niet", "Iets"), st);
  // Zijn eigen naam opnieuw zetten mag wel (en verandert niets wezenlijks).
  assert.equal(hernoemMap(st, id, "Shortlist").mappen[0].naam, "Shortlist");
});

test("een map weghalen haalt alleen de indeling weg, nooit een CV", () => {
  let st = maakMap(LEGE_EIGEN_MAPPEN, "Shortlist");
  const id = st.mappen[0].id;
  st = verplaatsCv(st, "cv-1", id);
  st = verplaatsCv(st, "cv-2", id);

  const na = verwijderMap(st, id);
  assert.deepEqual(na.mappen, []);
  // De CV's staan nergens meer in een eigen map — maar ze bestaan nog gewoon.
  assert.deepEqual(na.plaatsing, {});
  assert.equal(mapVanCv(na, "cv-1"), null);
  assert.equal(verwijderMap(st, "bestaat-niet"), st);
});

// --- Verplaatsen ------------------------------------------------------------

test("een CV zit in hoogstens één eigen map, en is er zo weer uit", () => {
  let st = maakMap(maakMap(LEGE_EIGEN_MAPPEN, "Shortlist"), "Lassers");
  const [a, b] = st.mappen.map((m) => m.id);

  st = verplaatsCv(st, "cv-1", a);
  assert.equal(mapVanCv(st, "cv-1"), a);
  assert.equal(mapNaam(st, mapVanCv(st, "cv-1")), "Shortlist");

  // Verplaatsen is opnieuw plaatsen: hij staat daarna niet in twee mappen.
  st = verplaatsCv(st, "cv-1", b);
  assert.equal(mapVanCv(st, "cv-1"), b);
  assert.equal(Object.keys(st.plaatsing).length, 1);

  // Dezelfde map nog eens kiezen is geen wijziging (geen onnodige schrijfbeurt).
  assert.equal(verplaatsCv(st, "cv-1", b), st);
  // Naar een map die niet bestaat gebeurt niets.
  assert.equal(verplaatsCv(st, "cv-1", "weg"), st);
  assert.equal(verplaatsCv(st, "", a), st);

  // En eruit halen kan ook.
  st = verplaatsCv(st, "cv-1", null);
  assert.equal(mapVanCv(st, "cv-1"), null);
  assert.equal(verplaatsCv(st, "cv-1", null), st);
});

test("de lijst filtert op een eigen map, los van de afgeleide mappen", () => {
  let st = maakMap(LEGE_EIGEN_MAPPEN, "Shortlist");
  const id = st.mappen[0].id;
  st = verplaatsCv(st, "cv-1", id);

  const mapId = eigenMapId(id);
  assert.equal(eigenMapVan(mapId), id);
  assert.equal(eigenMapVan("vak:WELDING"), null);
  assert.equal(eigenMapVan("alle"), null);

  assert.equal(inEigenMap(st, "cv-1", mapId), true);
  assert.equal(inEigenMap(st, "cv-2", mapId), false);
  // Een eigen map-id komt nooit bij `inMap` terecht; zou dat wél gebeuren, dan
  // toont hij alles (een onbekende map is nooit een leeg scherm).
  assert.equal(inMap(rij("cv-2"), mapId), true);

  assert.equal(mapAantal(st, id, ["cv-1", "cv-2", "cv-3"]), 1);
  assert.equal(mapAantal(st, "bestaat-niet", ["cv-1"]), 0);
  assert.equal(mapNaam(st, null), null);
  assert.equal(mapNaam(st, "bestaat-niet"), null);
});

test("een CV dat uit de app verdwijnt, blijft geen map vullen", () => {
  let st = maakMap(LEGE_EIGEN_MAPPEN, "Shortlist");
  const id = st.mappen[0].id;
  st = verplaatsCv(verplaatsCv(st, "cv-1", id), "cv-weg", id);

  const na = zonderVerdwenenCvs(st, ["cv-1", "cv-2"]);
  assert.deepEqual(na.plaatsing, { "cv-1": id });
  assert.deepEqual(na.mappen, st.mappen);
  // Niets te doen = hetzelfde object, zodat er geen schrijfbeurt uit volgt.
  assert.equal(zonderVerdwenenCvs(na, ["cv-1", "cv-2"]), na);
});

// --- Teruglezen uit localStorage -------------------------------------------

test("heen en weer door localStorage levert dezelfde indeling op", () => {
  let st = maakMap(maakMap(LEGE_EIGEN_MAPPEN, "Shortlist"), "Lassers");
  st = verplaatsCv(st, "cv-1", st.mappen[1].id);
  assert.deepEqual(leesEigenMappen(schrijfEigenMappen(st)), st);
});

test("rommel in localStorage levert een lege indeling op, geen kapotte pagina", () => {
  for (const rommel of [null, undefined, "", "geen json", "[]", '"tekst"', "42", "{}"]) {
    assert.deepEqual(leesEigenMappen(rommel), LEGE_EIGEN_MAPPEN);
  }

  // Half kapotte inhoud: alleen wat klopt blijft over.
  const gelezen = leesEigenMappen(
    JSON.stringify({
      mappen: [
        { id: "m1", naam: " Shortlist " },
        { id: "m1", naam: "Dubbel id" },
        { id: "m2" },
        { id: "", naam: "Zonder id" },
        { id: "m3", naam: "   " },
        "geen object",
        { id: "m4", naam: 42 },
        { id: "m5", naam: "Lassers" },
      ],
      plaatsing: {
        "cv-1": "m1",
        "cv-2": "weggegooide-map",
        "cv-3": 7,
        "cv-4": "m5",
      },
      onzin: true,
    }),
  );

  assert.deepEqual(gelezen.mappen, [
    { id: "m1", naam: "Shortlist" },
    { id: "m5", naam: "Lassers" },
  ]);
  assert.deepEqual(gelezen.plaatsing, { "cv-1": "m1", "cv-4": "m5" });
});

test("een opgeslagen indeling blijft binnen zijn plafonds", () => {
  const veelMappen = Array.from({ length: EIGEN_MAP.maxMappen + 10 }, (_, i) => ({
    id: `m${i}`,
    naam: `Map ${i}`,
  }));
  const gelezen = leesEigenMappen(JSON.stringify({ mappen: veelMappen, plaatsing: {} }));
  assert.equal(gelezen.mappen.length, EIGEN_MAP.maxMappen);
});
