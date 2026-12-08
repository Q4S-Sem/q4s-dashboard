import { test } from "node:test";
import assert from "node:assert/strict";
import { betaalAdvies, teBetalen, type ZzpFactuur } from "../src/lib/zzp-betalen";

const d = (s: string) => new Date(`${s}T12:00:00`);
const vandaag = d("2026-12-08");
const basis: ZzpFactuur = {
  status: "APPROVED",
  number: "2026-041",
  issueDate: d("2026-11-10"),
  ibanFactuur: "NL02 ABNA 0123 4567 89",
  ibanDossier: "nl02abna0123456789",
  klant: "wachtOpKlant",
};
const termijn30 = { soort: "termijn", dagen: 30 } as const;

test("termijn: vervalt binnen een week → betalen, later → later", () => {
  assert.equal(betaalAdvies(basis, termijn30, vandaag).stap, "betalen"); // vervalt 10 dec
  assert.equal(betaalAdvies({ ...basis, issueDate: d("2026-11-30") }, termijn30, vandaag).stap, "later");
  assert.equal(betaalAdvies({ ...basis, issueDate: d("2026-10-01") }, termijn30, vandaag).reden, "Vervaldatum is verstreken.");
});

test("IBAN: andere rekening of leeg dossier blokkeert, spaties/hoofdletters niet", () => {
  assert.equal(betaalAdvies({ ...basis, ibanFactuur: "NL91 INGB 0001 2345 67" }, termijn30, vandaag).stap, "blokkade");
  assert.equal(betaalAdvies({ ...basis, ibanDossier: null }, termijn30, vandaag).stap, "blokkade");
  assert.equal(betaalAdvies({ ...basis, ibanFactuur: null }, termijn30, vandaag).stap, "betalen"); // geen IBAN op factuur = dossier geldt
});

test("na klant: alleen betalen als de klant betaald heeft", () => {
  const a = { soort: "naKlant" } as const;
  assert.equal(betaalAdvies(basis, a, vandaag).stap, "wacht");
  assert.equal(betaalAdvies({ ...basis, klant: "vrijgeven" }, a, vandaag).stap, "betalen");
  assert.equal(betaalAdvies({ ...basis, klant: "nietGekoppeld" }, a, vandaag).stap, "wacht");
});

test("termijn met tegenhouden: klant te laat → wacht", () => {
  const a = { soort: "termijn", dagen: 30, tegenhoudenBijKlantTeLaat: true } as const;
  assert.equal(betaalAdvies({ ...basis, klant: "klantTeLaat" }, a, vandaag).stap, "wacht");
  assert.equal(betaalAdvies({ ...basis, klant: "klantTeLaat" }, termijn30, vandaag).stap, "betalen");
});

test("status: niet goedgekeurd wacht, betaald is klaar, geen nummer blokkeert", () => {
  assert.equal(betaalAdvies({ ...basis, status: "NEW" }, termijn30, vandaag).stap, "wacht");
  assert.equal(betaalAdvies({ ...basis, status: "PAID" }, termijn30, vandaag).stap, "betaald");
  assert.equal(betaalAdvies({ ...basis, number: " " }, termijn30, vandaag).stap, "blokkade");
});

test("teBetalen: alleen stap betalen is kiesbaar en telt mee", () => {
  const r = teBetalen(
    [{ id: "a", e: 100 }, { id: "b", e: 50 }],
    (x) => ({ stap: x.id === "a" ? "betalen" : "blokkade", vervaldatum: null, reden: "" }),
    (x) => x.e,
  );
  assert.deepEqual(r.regels.map((x) => x.kiesbaar), [true, false]);
  assert.equal(r.aantal, 1);
  assert.equal(r.totaal, 100);
});

test("teBetalen: factuur zonder datum is blokkade", () => {
  assert.equal(betaalAdvies({ ...basis, issueDate: null }, termijn30, vandaag).stap, "blokkade");
});
