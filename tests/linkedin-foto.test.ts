import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { DISCIPLINES } from "../src/lib/domain";
import { fotoNaam, fotosVoor, verdeelFotos } from "../src/lib/linkedin-foto";

const DIR = "public/linkedin/foto";
const TITELS = ["Coating Inspector", "QC Offshore", "Las inspecteur", "TIG-lasser", "Transport Engineer", "3D Laser Scanning Engineer", "Turn Around Team", "Assembler", "Planner", "Pijpfitter", "Elektricien", "HSE Officer", "Construction Manager", "Mechanisch inspecteur", "Voorman", "Iets anders"];

test("elke foto waar de keuze naar verwijst bestaat, en geen twee bestanden zijn gelijk", () => {
  const bestanden = readdirSync(DIR);
  const namen = new Set(["", ...DISCIPLINES.map((d) => d.value)].flatMap((vak) => ["", ...TITELS].flatMap((t) => fotosVoor(vak, t))));
  for (const n of namen) assert.ok(bestanden.includes(`${n}.jpg`), n);
  const hashes = bestanden.map((f) => createHash("md5").update(readFileSync(`${DIR}/${f}`)).digest("hex"));
  assert.equal(new Set(hashes).size, bestanden.length);
});

test("de titel wint van het vakgebied", () => {
  assert.match(fotoNaam("QA_QC", "Coating Inspector"), /^coating-/);
  assert.match(fotoNaam("QA_QC", "QC Offshore"), /^offshore-/);
  assert.match(fotoNaam("ENGINEERING", "(Senior) Integrity Engineer"), /^integriteit-/);
  assert.match(fotoNaam("ENGINEERING", "Transport Engineer"), /^transport-/);
  assert.match(fotoNaam("QA_QC", "Las inspecteur"), /^lasinspectie-/);
  // "plan" of "klas" mag niet per ongeluk op "plant" of "las" lijken.
  assert.match(fotoNaam("PROJECT_CONTROLS", "Planner"), /^planning-/);
});

test("opeenvolgende vacatures in hetzelfde vak krijgen verschillende foto's", () => {
  const lijst = ["a", "b", "c", "d"].map((id) => ({ id, vakgebied: "QA_QC", titel: "QC Inspecteur" }));
  const nr = verdeelFotos(lijst);
  assert.equal(new Set(lijst.map((v) => fotoNaam(v.vakgebied, v.titel, nr.get(v.id)))).size, 4);
});

test("zijn alle passende foto's al gebruikt, dan komt de net gebruikte foto niet direct terug", () => {
  const titels = ["Document Controller", "QC Inspecteur", "QC Inspecteur", "QC Inspecteur", "QC Inspecteur", "QC Inspecteur", "QC Manager", "QA Lead Auditor"];
  const lijst = titels.map((titel, i) => ({ id: String(i), vakgebied: "QA_QC", titel }));
  const nr = verdeelFotos(lijst);
  const namen = lijst.map((v) => fotoNaam(v.vakgebied, v.titel, nr.get(v.id)));
  assert.equal(namen[6], "audit-1");
  assert.notEqual(namen[7], namen[6]);
});
