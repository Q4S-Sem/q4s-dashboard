import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aantalAfwijkend,
  inkoopVergelijking,
  koppelAlle,
  koppelEen,
  koppelIndex,
  koppelSleutel,
  weekSleutel,
  type KoppelRij,
} from "../src/lib/factuur-koppel";
import { formatCurrency } from "../src/lib/utils";

const rij = (placementId: string | null, periodes: string[], exclBtw: number): KoppelRij => ({
  placementId,
  periodes,
  exclBtw,
});

test("weekSleutel: altijd twee cijfers", () => {
  assert.equal(weekSleutel(2026, 48), "2026-W48");
  assert.equal(weekSleutel(2026, 7), "2026-W07");
});

test("koppelSleutel: zonder plaatsing of periode geen sleutel", () => {
  assert.equal(koppelSleutel("p1", "2026-W48"), "p1|2026-W48");
  assert.equal(koppelSleutel(null, "2026-W48"), null);
  assert.equal(koppelSleutel("p1", null), null);
});

test("koppelEen: exacte plaatsing + periode, marge verkoop − inkoop", () => {
  const verkoop = [rij("p1", ["2026-W48"], 2800), rij("p2", ["2026-W48"], 1000)];
  const k = koppelEen(rij("p1", ["2026-W48"], 2000), koppelIndex(verkoop), "inkoop");
  assert.equal(k.tegen, verkoop[0]);
  assert.equal(k.marge, 800);
  assert.equal(k.verzameld, false);
});

test("koppelEen: vanaf de verkoopkant is de marge hetzelfde bedrag", () => {
  const inkoop = [rij("p1", ["2026-W48"], 2000)];
  const k = koppelEen(rij("p1", ["2026-W48"], 2800), koppelIndex(inkoop), "verkoop");
  assert.equal(k.marge, 800);
});

test("koppelEen: andere periode of andere plaatsing koppelt niet", () => {
  const index = koppelIndex([rij("p1", ["2026-W48"], 2800)]);
  assert.equal(koppelEen(rij("p1", ["2026-W47"], 2000), index, "inkoop").tegen, null);
  assert.equal(koppelEen(rij("p9", ["2026-W48"], 2000), index, "inkoop").tegen, null);
  assert.equal(koppelEen(rij(null, ["2026-W48"], 2000), index, "inkoop").tegen, null);
});

test("koppelEen: zonder periode alleen koppelen als er één kandidaat is", () => {
  const een = koppelIndex([rij("p1", ["2026-W48"], 2800)]);
  assert.equal(koppelEen(rij("p1", [], 2000), een, "inkoop").marge, 800);
  const twee = koppelIndex([rij("p1", ["2026-W48"], 2800), rij("p1", ["2026-W49"], 2900)]);
  assert.equal(koppelEen(rij("p1", [], 2000), twee, "inkoop").tegen, null);
});

test("koppelEen: verzamelfactuur geeft wél de tegenhanger, maar geen marge", () => {
  const verkoop = [rij("p1", ["2026-W48", "2026-W49", "2026-W50"], 9000)];
  const k = koppelEen(rij("p1", ["2026-W49"], 2000), koppelIndex(verkoop), "inkoop");
  assert.equal(k.tegen, verkoop[0]);
  assert.equal(k.verzameld, true);
  assert.equal(k.marge, null);
});

test("koppelEen: marge op centen afgerond", () => {
  const k = koppelEen(rij("p1", ["2026-W48"], 1000.555), koppelIndex([rij("p1", ["2026-W48"], 1200.111)]), "inkoop");
  assert.equal(k.marge, 199.56);
});

test("koppelAlle: elke rij houdt zijn eigen velden en krijgt een koppeling", () => {
  const inkoop = [
    { ...rij("p1", ["2026-W48"], 2000), nummer: "JB-01" },
    { ...rij("p2", ["2026-W48"], 1500), nummer: "JB-02" },
  ];
  const uit = koppelAlle(inkoop, [rij("p1", ["2026-W48"], 2800)], "inkoop");
  assert.deepEqual(uit.map((r) => r.nummer), ["JB-01", "JB-02"]);
  assert.equal(uit[0].koppel.marge, 800);
  assert.equal(uit[1].koppel.tegen, null);
  assert.equal(uit[1].koppel.marge, null);
});

test("inkoopVergelijking: tarief en uren die afwijken worden rood", () => {
  const r = inkoopVergelijking({
    urenStaat: 40,
    urenFactuur: 42,
    tariefContract: 49.5,
    tariefFactuur: 52,
    verwachtExcl: 1980,
    factuurExcl: 2184,
  });
  const per = new Map(r.map((x) => [x.key, x]));
  assert.equal(per.get("uren")!.ok, false);
  assert.equal(per.get("uren")!.invoice, "42");
  assert.equal(per.get("tarief")!.ok, false);
  assert.equal(per.get("tarief")!.contract, `${formatCurrency(49.5)} p/u`);
  assert.equal(per.get("bedrag")!.ok, false);
  assert.equal(aantalAfwijkend(r), 3);
});

test("inkoopVergelijking: wat niet te vergelijken is, is nooit fout", () => {
  const r = inkoopVergelijking({ urenStaat: null, urenFactuur: 42, tariefContract: 49.5, tariefFactuur: null });
  assert.deepEqual(r.filter((x) => !x.ok), []);
  assert.equal(r.find((x) => x.key === "uren")!.timesheet, null);
});

test("inkoopVergelijking: centenverschil op het bedrag mag door, een uur niet", () => {
  assert.equal(inkoopVergelijking({ verwachtExcl: 1980, factuurExcl: 1980.4 }).find((x) => x.key === "bedrag")!.ok, true);
  assert.equal(inkoopVergelijking({ verwachtExcl: 1980, factuurExcl: 2029.5 }).find((x) => x.key === "bedrag")!.ok, false);
});

test("inkoopVergelijking: PO alleen als het contract er een vraagt; IBAN los van spaties", () => {
  assert.equal(inkoopVergelijking({ poFactuur: "PO-1" }).some((x) => x.key === "po"), false);
  const po = inkoopVergelijking({ poContract: "PO-4471", poFactuur: "po 4471" }).find((x) => x.key === "po")!;
  assert.equal(po.ok, true);
  const ontbreekt = inkoopVergelijking({ poContract: "PO-4471", poFactuur: null }).find((x) => x.key === "po")!;
  assert.equal(ontbreekt.ok, false);
  const iban = inkoopVergelijking({ ibanDossier: "NL00 TEST 0123 4567 89", ibanFactuur: "nl00test0123456789" }).find((x) => x.key === "iban")!;
  assert.equal(iban.ok, true);
  const anders = inkoopVergelijking({ ibanDossier: "NL00TEST0123456789", ibanFactuur: "NL91INGB0001234567" }).find((x) => x.key === "iban")!;
  assert.equal(anders.ok, false);
});

test("inkoopVergelijking: dagtarief noemt het tarief per dag", () => {
  const r = inkoopVergelijking({ tariefContract: 520, tariefFactuur: 520, dagtarief: true });
  assert.equal(r.find((x) => x.key === "tarief")!.contract, `${formatCurrency(520)} p/dag`);
});
