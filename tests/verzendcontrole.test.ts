import { test } from "node:test";
import assert from "node:assert/strict";
import { verzendControle, verzendKlaar, type VerzendInvoer } from "../src/lib/verzendcontrole";

const goed: VerzendInvoer = {
  factuur: { emailTo: "ap@hsm.nl", purchaseOrder: "PO-4471", attention: "Crediteuren", projectManager: "J. de Vries", vatReverseCharge: false, uren: 40, total: 3400, periode: "2026-W48" },
  klant: { land: "NL", btwNummer: "NL001" },
  plaatsing: { poNumber: "PO-4471", invoiceAttention: "Crediteuren", projectManager: "J. de Vries", salesVatReverseCharge: false },
  goedgekeurdeUren: 40,
  wekenZonderTimesheet: [],
  vorigeTotalen: [3300, 3500],
  zelfdePeriodeAlGefactureerd: false,
};
const met = (p: Partial<VerzendInvoer>, f: Partial<VerzendInvoer["factuur"]> = {}): VerzendInvoer => ({ ...goed, ...p, factuur: { ...goed.factuur, ...f } });
const fouten = (x: VerzendInvoer) => verzendControle(x).filter((p) => p.status === "fout").map((p) => p.key);

test("alles goed → klaar om te versturen", () => {
  assert.deepEqual(fouten(goed), []);
  assert.equal(verzendKlaar(verzendControle(goed)), true);
});

test("de bekende menselijke fouten blokkeren", () => {
  assert.deepEqual(fouten(met({}, { purchaseOrder: "" })), ["po"]);
  assert.deepEqual(fouten(met({}, { purchaseOrder: "PO-4470" })), ["po"]);
  assert.deepEqual(fouten(met({}, { emailTo: "ap@hsm" })), ["adres"]);
  assert.deepEqual(fouten(met({}, { uren: 44 })), ["uren"]);
  assert.deepEqual(fouten(met({ wekenZonderTimesheet: ["2026-W48"] })), ["bijlage"]);
  assert.deepEqual(fouten(met({ zelfdePeriodeAlGefactureerd: true })), ["dubbel"]);
  assert.deepEqual(fouten(met({}, { attention: "" })), ["tav"]);
  assert.equal(verzendKlaar(verzendControle(met({}, { uren: 44 }))), false);
});

test("btw: verlegd moet kloppen met de plaatsing en vraagt een btw-nummer", () => {
  assert.deepEqual(fouten(met({}, { vatReverseCharge: true })), ["btw"]);
  const de = met({ klant: { land: "DE", btwNummer: null }, plaatsing: { ...goed.plaatsing, salesVatReverseCharge: true } }, { vatReverseCharge: true });
  assert.deepEqual(fouten(de), ["btwnr"]);
  const deNl = verzendControle(met({ klant: { land: "DE", btwNummer: "DE123" } }));
  assert.equal(deNl.find((p) => p.key === "buitenland")?.status, "letop");
});

test("geen PO/t.a.v. vereist → niet gecontroleerd; vreemd bedrag is 'let op', geen blokkade", () => {
  const zonder = met({ plaatsing: { poNumber: null, invoiceAttention: null, projectManager: null, salesVatReverseCharge: false } }, { purchaseOrder: null, attention: null });
  assert.deepEqual(fouten(zonder), []);
  const raar = verzendControle(met({}, { total: 6000 }));
  assert.equal(raar.find((p) => p.key === "bedrag")?.status, "letop");
  assert.equal(verzendKlaar(raar), true);
});
