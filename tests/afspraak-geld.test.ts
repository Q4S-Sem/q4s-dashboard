import assert from "node:assert/strict";
import test from "node:test";
import { configVan, dubbeleTarieven, geldVan, isDubbel, maakVol, volTarief, wisselEenheid } from "../src/lib/afspraak-geld";
import { computeTimesheetMoney, type SurchargeConfig } from "../src/lib/toeslag";

const KAAL: SurchargeConfig = {
  costRate: 80, chargeRate: 95, rateUnit: "HOUR",
  weekendSurchargeBuy: 0, weekendSurchargeSell: 0, overtimeSurchargeBuy: 0, overtimeSurchargeSell: 0,
  kmRateBuy: 0, kmRateSell: 0,
};
/** Week met een feestdag (Koningsdag, di 27-04-2027), lange dagen, zaterdag en zondag. */
const week = (uren: number[]) => ({
  entries: uren.map((hours, i) => ({ date: new Date(2027, 3, 26 + i, 12), hours })),
  overtimeHours: 3,
  kilometers: 120,
});
const WEKEN = [week([8, 8, 8, 8, 8, 0, 0]), week([12, 10, 9, 8, 11.5, 6, 4])];

const AFSPRAKEN: Record<string, SurchargeConfig & { allIn?: boolean }> = {
  kaal: KAAL,
  km: { ...KAAL, kmRateBuy: 0.45, kmRateSell: 0.45 },
  stappen: { ...KAAL, otFromHours: 8, ot1Hours: 2, weekdaySurchargeBuy: 15, weekdaySurchargeSell: 15, weekday2SurchargeBuy: 25, weekday2SurchargeSell: 25, saturdaySurchargeBuy: 25, saturdaySurchargeSell: 25, sundaySurchargeBuy: 50, sundaySurchargeSell: 50 },
  "alleen feestdag": { ...KAAL, otFromHours: 8, sundaySurchargeBuy: 50, sundaySurchargeSell: 50 },
  "vast bedrag, andere eenheid per kant": { ...KAAL, saturdaySurchargeBuy: 5, saturdaySurchargeUnit: "FIXED", saturdaySurchargeSell: 10, saturdaySurchargeSellUnit: "PCT" },
  "verkoopeenheid valt terug op inkoop": { ...KAAL, sundaySurchargeBuy: 5, sundaySurchargeSell: 7.5, sundaySurchargeUnit: "FIXED" },
  "oude weekendtoeslag": { ...KAAL, weekendSurchargeBuy: 25, weekendSurchargeSell: 50, saturdaySurchargeUnit: "FIXED" },
  "oud overurenpercentage": { ...KAAL, overtimeSurchargeBuy: 10, overtimeSurchargeSell: 20 },
  "eigen overurentarief": { ...KAAL, overtimeCostRate: 90, overtimeChargeRate: 110 },
  offshore: { ...KAAL, offshoreEnabled: true, offshoreSurchargeBuy: 10, offshoreSurchargeSell: 15 },
  "offshore uit": { ...KAAL, offshoreEnabled: false, offshoreSurchargeBuy: 10, offshoreSurchargeSell: 15 },
  "oude toeslag op alle werkdagen": { ...KAAL, weekdaySurchargeBuy: 5, weekdaySurchargeSell: 5 },
  dagtarief: { ...KAAL, rateUnit: "DAY", costRate: 400, chargeRate: 480, saturdaySurchargeBuy: 25, saturdaySurchargeSell: 25, overtimeSurchargeBuy: 10, overtimeSurchargeSell: 10 },
};

for (const [naam, p] of Object.entries(AFSPRAKEN)) {
  test(`openen en opslaan verandert geen bedrag: ${naam}`, () => {
    for (const w of WEKEN) {
      const voor = computeTimesheetMoney(w, p);
      const na = computeTimesheetMoney(w, configVan(geldVan(p), false));
      assert.deepEqual([na.buy.total, na.sell.total, na.margin], [voor.buy.total, voor.sell.total, voor.margin]);
    }
  });
}

test("all-in rekent alleen uren en kilometers", () => {
  const g = { ...geldVan({ ...AFSPRAKEN.stappen, kmRateBuy: 0.45, kmRateSell: 0.45 }), allIn: true };
  const m = computeTimesheetMoney({ ...WEKEN[1], overtimeHours: null }, configVan(g, false));
  assert.equal(m.sell.surchargeTotal, 0);
  assert.equal(m.sell.km, 54);
});

test("in dienst: geen inkoop per soort uur, de klant betaalt wel gewoon", () => {
  const c = configVan(geldVan(AFSPRAKEN.stappen), true);
  assert.equal(c.costRate, 80); // de loonkosten blijven staan, alleen voor de marge
  const m = computeTimesheetMoney(WEKEN[1], c);
  assert.equal(m.buy.surchargeTotal, 0);
  assert.ok(m.sell.surchargeTotal > 0);
});

test("een stap uitzetten haalt de toeslag weg en laat de feestdag met rust", () => {
  const g = geldVan(AFSPRAKEN.stappen);
  g.toeslagen.weekday.aan = false;
  g.toeslagen.weekday2.aan = false;
  assert.equal(configVan(g, false).otFromHours, 8);
  assert.equal(configVan({ ...g, feestdag: false }, false).otFromHours, null);
});

test("volTarief: percentage komt erbovenop, een bedrag IS het tarief; leeg is het gewone tarief", () => {
  assert.equal(volTarief("83", { waarde: "15", unit: "PCT" }), 95.45);
  assert.equal(volTarief("83", { waarde: "90,5", unit: "FIXED" }), 90.5);
  assert.equal(volTarief("83", { waarde: "", unit: "FIXED" }), 83);
});

test("wisselen tussen % en € houdt het tarief gelijk", () => {
  const euro = wisselEenheid("80", { waarde: "25", unit: "PCT" }, "FIXED");
  assert.deepEqual(euro, { waarde: "100", unit: "FIXED" });
  assert.deepEqual(wisselEenheid("80", euro, "PCT"), { waarde: "25", unit: "PCT" });
});

test("vol tarief als toeslag ingevuld: wordt gezien en is te herstellen", () => {
  const p: SurchargeConfig = { ...KAAL, saturdaySurchargeBuy: 85, saturdaySurchargeSell: 95, saturdaySurchargeUnit: "FIXED", offshoreSurchargeSell: 95, offshoreSurchargeUnit: "FIXED", offshoreEnabled: false };
  assert.deepEqual(dubbeleTarieven(p), ["Zaterdag telt dubbel"]); // offshore staat uit
  const g = geldVan(p);
  assert.equal(isDubbel(g.inkoop, g.toeslagen.saturday.buy), true);
  const za = { ...g.toeslagen.saturday, buy: maakVol(g.inkoop, g.toeslagen.saturday.buy), sell: maakVol(g.verkoop, g.toeslagen.saturday.sell) };
  assert.deepEqual([za.buy.waarde, za.sell.waarde], ["85", "95"]);
  const c = configVan({ ...g, toeslagen: { ...g.toeslagen, saturday: za } }, false);
  assert.deepEqual([c.costRate + 5, computeTimesheetMoney(week([0, 0, 0, 0, 0, 8, 0]), c).buy.weekend], [85, 40]);
  assert.deepEqual(dubbeleTarieven(c), []);
  for (const [naam, a] of Object.entries(AFSPRAKEN)) assert.deepEqual(dubbeleTarieven(a), [], naam);
});
