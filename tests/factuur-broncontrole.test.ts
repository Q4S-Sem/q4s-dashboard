import test from "node:test";
import assert from "node:assert/strict";
import { vergelijk } from "../src/lib/factuur-broncontrole";

test("Verzamelfactuur sluit alleen aan bij één pdf en alle bedragen", () => {
  const pdf = { nummer: "1", netto: 300, controle: "" };
  const regels = [{ verkoop: "1", omzet: 100 }, { verkoop: "1", omzet: 200 }];
  assert.equal(vergelijk(pdf, [pdf], regels), "Bedrag klopt");
  assert.notEqual(vergelijk(pdf, [pdf, pdf], regels), "Bedrag klopt");
  assert.notEqual(vergelijk(pdf, [pdf], [...regels, { verkoop: "1", omzet: null }]), "Bedrag klopt");
  assert.notEqual(vergelijk({ ...pdf, controle: "Credit" }, [pdf], regels), "Bedrag klopt");
});
