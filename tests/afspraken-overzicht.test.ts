import { test } from "node:test";
import assert from "node:assert/strict";
import { afspraakMarge, afspraakSoort, afspraakStand, extraAfspraken, inAfspraakWeergave } from "../src/lib/afspraken-overzicht";

const persoon = {
  employmentType: "ZZP", phone: "06", email: "a@b.nl", address: "Kade 1", postalCode: "1234 AB", city: "Breda",
  dateOfBirth: new Date(1980, 0, 1), nationality: "Nederlandse", iban: "NL00", companyName: "X", kvkNumber: "1", vatNumber: "NL1",
};
const tarief = {
  heeftKlant: true, costRate: 80, chargeRate: 95, kmRateBuy: 0, kmRateSell: 0,
  weekendSurchargeBuy: 0, weekendSurchargeSell: 0, overtimeSurchargeBuy: 0, overtimeSurchargeSell: 0,
};

test("soort: ZZP, bureau en eigen personeel; onbekend is ZZP", () => {
  assert.deepEqual(["ZZP", "uitzend", "LOONDIENST", null].map(afspraakSoort), ["zzp", "bureau", "eigen", "zzp"]);
});

test("stand: tarief en klant blokkeren, IBAN en geboortedatum niet", () => {
  assert.deepEqual(afspraakStand(tarief, persoon), { blokkeert: [], letOp: [] });
  assert.deepEqual(afspraakStand({ ...tarief, heeftKlant: false, chargeRate: 0 }, persoon).blokkeert, ["Klant", "Verkooptarief"]);
  assert.deepEqual(afspraakStand(tarief, { ...persoon, iban: "", dateOfBirth: null }), { blokkeert: [], letOp: ["Geboortedatum", "IBAN"] });
});

test("stand: een dubbel geteld tarief blokkeert", () => {
  assert.deepEqual(afspraakStand({ ...tarief, saturdaySurchargeSell: 95, saturdaySurchargeUnit: "FIXED" }, persoon).blokkeert, ["Zaterdag telt dubbel"]);
});

test("stand: marge nul mag (eigenaar), verlies is een let op", () => {
  assert.deepEqual(afspraakStand({ ...tarief, costRate: 95 }, persoon).letOp, []);
  assert.deepEqual(afspraakStand({ ...tarief, costRate: 96 }, persoon).letOp, ["Verkoop lager dan inkoop"]);
});

test("weergaven: iedereen zit in Alle en in precies één andere", () => {
  const telt = (r: { blokkeert: string[]; letOp: string[] }) =>
    (["blokkeert", "aanvullen", "compleet"] as const).filter((w) => inAfspraakWeergave({ ...r, aan: true }, w));
  assert.equal(inAfspraakWeergave({ blokkeert: [], letOp: [], aan: false }, "uit"), true);
  assert.deepEqual(telt({ blokkeert: ["Klant"], letOp: ["IBAN"] }), ["blokkeert"]);
  assert.deepEqual(telt({ blokkeert: [], letOp: ["IBAN"] }), ["aanvullen"]);
  assert.deepEqual(telt({ blokkeert: [], letOp: [] }), ["compleet"]);
});

test("extra afspraken in woorden, all-in wint", () => {
  const p = {
    costRate: 80, chargeRate: 95, weekendSurchargeBuy: 0, weekendSurchargeSell: 0, overtimeSurchargeBuy: 0, overtimeSurchargeSell: 0,
    otFromHours: 8, weekdaySurchargeSell: 15, weekday2SurchargeSell: 25, saturdaySurchargeSell: 25, kmRateBuy: 0.45, kmRateSell: 0.45,
  };
  assert.equal(extraAfspraken(p), "Overuren, zaterdag, km");
  assert.equal(extraAfspraken({ ...p, allIn: true }), "All-in, km");
  assert.equal(extraAfspraken({ ...p, otFromHours: null, weekdaySurchargeSell: 0, saturdaySurchargeSell: 0, kmRateBuy: 0, kmRateSell: 0 }), "");
});

test("marge: op centen, negatief mag zichtbaar zijn", () => {
  assert.equal(afspraakMarge({ costRate: 49.555, chargeRate: 70 }), 20.45);
  assert.equal(afspraakMarge({ costRate: 75, chargeRate: 70 }), -5);
});
