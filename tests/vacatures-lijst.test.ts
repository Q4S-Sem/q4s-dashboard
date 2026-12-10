import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GEEN_FILTER,
  VACATURE_WEERGAVEN,
  fase,
  filterOpties,
  gefilterd,
  inPipeline,
  inVacatureWeergave,
  klantSleutel,
  pasFilterToe,
  teLaat,
  zoekVelden,
  type VacatureRij,
  type VacatureWeergave,
} from "../src/lib/vacatures-lijst";

/** Een openstaande vacature uit de werving; per test zetten we één ding anders. */
function rij(extra: Partial<VacatureRij> = {}): VacatureRij {
  return {
    id: "d1",
    dealId: "d1",
    vacatureId: null,
    functie: "NDO Inspecteur Level 2",
    discipline: "NDO",
    opdrachtgever: "Tata Steel",
    klantId: "k1",
    plaats: "IJmuiden",
    posities: 1,
    kandidaat: null,
    fase: "Nieuw",
    start: null,
    websiteStatus: null,
    tekstGevuld: 0,
    bekeken: 0,
    sollicitaties: 0,
    bron: null,
    bijgewerkt: "2026-12-01T10:00:00.000Z",
    ...extra,
  };
}

// --- Werving: openstaand of in de pipeline ----------------------------------

test("een gekoppelde kandidaat zet de vacature in de pipeline", () => {
  assert.equal(inPipeline(rij()), false);
  assert.equal(inPipeline(rij({ kandidaat: "Jan de Vries" })), true);
});

// --- De websitefase ---------------------------------------------------------

test("de websitefase volgt de status van de website-vacature", () => {
  assert.equal(fase(rij()), "concept");
  assert.equal(fase(rij({ websiteStatus: "CONCEPT" })), "concept");
  assert.equal(fase(rij({ websiteStatus: "IMPROVED" })), "gereed");
  // Van de site gehaald = de tekst staat nog klaar.
  assert.equal(fase(rij({ websiteStatus: "PAUSED" })), "gereed");
  assert.equal(fase(rij({ websiteStatus: "PUBLISHED" })), "online");
});

// --- De weergaven -----------------------------------------------------------

test("elke vacature staat in Alles, in één wervings- én in één website-weergave", () => {
  const rijen = [
    rij({ id: "a" }),
    rij({ id: "b", kandidaat: "Jan de Vries" }),
    rij({ id: "c", websiteStatus: "IMPROVED" }),
    rij({ id: "d", websiteStatus: "PUBLISHED" }),
  ];
  const tel = (w: VacatureWeergave) => rijen.filter((r) => inVacatureWeergave(r, w)).length;

  assert.equal(tel("alles"), 4);
  // Werving telt op tot het totaal.
  assert.equal(tel("open") + tel("pipeline"), rijen.length);
  assert.equal(tel("pipeline"), 1);
  // En de website-fases ook.
  assert.equal(tel("concept") + tel("gereed") + tel("online"), rijen.length);
  assert.equal(tel("concept"), 2);
  assert.equal(tel("gereed"), 1);
  assert.equal(tel("online"), 1);
});

test("de weergaven staan in de volgorde van het werk: werving, dan website", () => {
  assert.deepEqual(
    VACATURE_WEERGAVEN.map((w) => w.id),
    ["alles", "open", "pipeline", "concept", "gereed", "online"],
  );
});

// --- Startdatum -------------------------------------------------------------

test("een verstreken startdatum is te laat, maar niet als er al iemand zit", () => {
  const nu = new Date("2026-12-10T12:00:00.000Z");
  assert.equal(teLaat(rij({ start: "2026-12-01T00:00:00.000Z" }), nu), true);
  assert.equal(teLaat(rij({ start: "2026-12-24T00:00:00.000Z" }), nu), false);
  assert.equal(teLaat(rij({ start: null }), nu), false);
  assert.equal(teLaat(rij({ start: "2026-12-01T00:00:00.000Z", kandidaat: "Jan" }), nu), false);
});

// --- De filters -------------------------------------------------------------

test("een losse bedrijfsnaam krijgt zijn eigen filtersleutel, geen klant-id", () => {
  assert.equal(klantSleutel(rij()), "k1");
  assert.equal(klantSleutel(rij({ klantId: null })), "vrij:Tata Steel");
  assert.equal(klantSleutel(rij({ klantId: null, opdrachtgever: null })), null);
});

test("de filters vakgebied en opdrachtgever werken samen", () => {
  const rijen = [
    rij({ id: "a" }),
    rij({ id: "b", discipline: "LASSEN" }),
    rij({ id: "c", klantId: null, opdrachtgever: "Shell" }),
  ];
  assert.equal(gefilterd(GEEN_FILTER), false);
  assert.equal(pasFilterToe(rijen, GEEN_FILTER).length, 3);
  assert.deepEqual(pasFilterToe(rijen, { vak: "NDO", klant: "" }).map((r) => r.id), ["a", "c"]);
  assert.deepEqual(pasFilterToe(rijen, { vak: "", klant: "k1" }).map((r) => r.id), ["a", "b"]);
  assert.deepEqual(pasFilterToe(rijen, { vak: "NDO", klant: "vrij:Shell" }).map((r) => r.id), ["c"]);
  // Niets gevonden mag: dan is de lijst leeg, niet ongefilterd.
  assert.deepEqual(pasFilterToe(rijen, { vak: "LASSEN", klant: "vrij:Shell" }), []);
});

test("de keuzelijsten tonen alleen wat in de lijst voorkomt, alfabetisch", () => {
  const rijen = [
    rij({ id: "a", discipline: "NDO", opdrachtgever: "Tata Steel", klantId: "k2" }),
    rij({ id: "b", discipline: "LASSEN", opdrachtgever: "Alkmaar Industrie", klantId: "k1" }),
    rij({ id: "c", discipline: null, opdrachtgever: null, klantId: null }),
  ];
  const opties = filterOpties(rijen, (d) => (d === "NDO" ? "NDO" : "Lassen"));
  assert.deepEqual(opties.vakken, [
    { id: "LASSEN", label: "Lassen" },
    { id: "NDO", label: "NDO" },
  ]);
  assert.deepEqual(opties.klanten, [
    { id: "k1", label: "Alkmaar Industrie" },
    { id: "k2", label: "Tata Steel" },
  ]);
});

// --- Zoeken -----------------------------------------------------------------

test("de zoekbalk zoekt op functie, opdrachtgever, plaats, vakgebied, kandidaat en bron", () => {
  const r = rij({ kandidaat: "Jan de Vries", bron: "Magnit" });
  assert.deepEqual(zoekVelden(r), ["NDO Inspecteur Level 2", "Tata Steel", "IJmuiden", "NDO", "Jan de Vries", "Magnit"]);
});
