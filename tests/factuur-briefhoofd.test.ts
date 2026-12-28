import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { metAdres } from "../src/lib/bedrijfsadres";
import { sampleInvoiceDoc } from "../src/lib/verzenden";

test("factuur: Q4S-briefhoofd altijd compleet, ook met lege instellingen", () => {
  const leeg = { companyName: "Q4S", address: "", postalCode: "", city: "", country: "Nederland", iban: "", bic: "", vatNumber: "", kvkNumber: "", gAccount: "", email: "", phone: "", website: "", invoicePrefix: "", defaultPaymentTermDays: 30, defaultVatRate: 21 } as never;
  const c = sampleInvoiceDoc(leeg).company;
  assert.equal(c.name, "Q4S B.V.");
  assert.deepEqual(c.addressLines, ["Driemanssteeweg 412", "3084 CB Rotterdam", "The Netherlands"]);
  assert.equal(c.iban, "NL96INGB0007873625");
  assert.equal(c.bic, "INGBNL2A");
  assert.equal(c.vatNumber, "NL857718137B01");
  assert.equal(c.kvkNumber, "69073287");
  assert.equal(c.gAccount, "NL94INGB0990303241");
  assert.deepEqual(c.contactLines, ["Tel: +31(0) 85 782 6818", "www.q4s.nl", "info@q4s.nl"]);
});

test("leeg adres wordt het Q4S-adres, een ingevuld adres blijft heel", () => {
  const leeg = { address: "", postalCode: " ", city: "" };
  assert.deepEqual(metAdres(leeg), { address: "Driemanssteeweg 412", postalCode: "3084 CB", city: "Rotterdam" });
  assert.deepEqual(metAdres({ ...leeg, address: "Anders 1" }), { ...leeg, address: "Anders 1" });
});

test("het oude adres staat nergens meer in de code", () => {
  const gevonden = spawnSync("git", ["grep", "-liE", "arnhemseweg|2994 ?LA", "--", "src", "scripts", "prisma"], { encoding: "utf8", cwd: `${__dirname}/..` });
  assert.equal(gevonden.status, 1, gevonden.stdout); // 1 = niets gevonden
});
