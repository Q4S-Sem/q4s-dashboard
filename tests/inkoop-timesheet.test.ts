import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dektLabel,
  GEEN_TIMESHEETS,
  ketenSluit,
  koppelTimesheets,
  legeTimesheetWeek,
  timesheetAfwijkingen,
  timesheetSamenvatting,
  timesheetStatusPil,
  timesheetVergelijking,
  urenWijkenAf,
  weekChip,
  weekLabel,
  wekenTekst,
  wekenVanFactuur,
  wekenVanRegels,
  type TimesheetWeek,
} from "../src/lib/inkoop-timesheet";

// De koppeling inkoopfactuur ↔ timesheets: welke weken hoort een factuur bij,
// wat ontbreekt er, en wat wijkt af van de urenstaten?

const NOV = ["2026-W45", "2026-W46", "2026-W47", "2026-W48"];

/** Eén week met urenstaat; alles wat niet genoemd wordt blijft leeg. */
const week = (w: string, over: Partial<TimesheetWeek> = {}): TimesheetWeek => ({
  ...legeTimesheetWeek(w),
  timesheetId: `t-${w}`,
  uren: 40,
  km: null,
  status: "APPROVED",
  verwachtExcl: 1600,
  ...over,
});

const zoeker = (weken: TimesheetWeek[]) => (w: string) => weken.find((x) => x.week === w) ?? null;

// --- a/b/c: welke weken beslaat de factuur? --------------------------------

test("wekenVanFactuur: een vastgelegde weekKey wint van de periode", () => {
  const uit = wekenVanFactuur({
    placementId: "p1",
    weekKey: "2026-W48",
    periodStart: "2026-11-02",
    periodEnd: "2026-11-29",
  });
  assert.deepEqual(uit, { weken: ["2026-W48"], bron: "weekkey", reden: null });
});

test("wekenVanFactuur: zonder weekKey alle weken van de periode (maandfactuur)", () => {
  const uit = wekenVanFactuur({ placementId: "p1", periodStart: "2026-11-02", periodEnd: "2026-11-29" });
  assert.equal(uit.bron, "periode");
  assert.deepEqual(uit.weken, NOV);
});

test("wekenVanFactuur: zonder plaatsing, week én periode is er niets te koppelen", () => {
  // De weken blijven staan (het periode-label gebruikt ze), maar bron "geen"
  // zegt: er is geen plaatsing om de urenstaten bij te zoeken.
  const zonderPlaatsing = wekenVanFactuur({ placementId: null, weekKey: "2026-W48" });
  assert.deepEqual(zonderPlaatsing.weken, ["2026-W48"]);
  assert.equal(zonderPlaatsing.bron, "geen");
  assert.match(zonderPlaatsing.reden!, /plaatsing/);
  assert.equal(koppelTimesheets(zonderPlaatsing, zoeker([week("2026-W48")])).nodig, 0);

  const kaal = wekenVanFactuur({ placementId: "p1" });
  assert.deepEqual(kaal.weken, []);
  assert.match(kaal.reden!, /geen week en geen periode/);
});

test("wekenVanFactuur: een onleesbare weekKey valt terug op de periode", () => {
  const uit = wekenVanFactuur({ placementId: "p1", weekKey: "week 48", periodStart: "2026-11-23", periodEnd: "2026-11-29" });
  assert.equal(uit.bron, "periode");
  assert.deepEqual(uit.weken, ["2026-W48"]);
});

test("wekenVanRegels: de verkoopkant koppelt op de weken van zijn factuurregels", () => {
  assert.deepEqual(wekenVanRegels(["2026-W47", "2026-W48"]), {
    weken: ["2026-W47", "2026-W48"],
    bron: "regels",
    reden: null,
  });
  assert.equal(wekenVanRegels(["onbekend"]).bron, "geen");
});

// --- De koppeling ----------------------------------------------------------

test("koppelTimesheets: één week die klopt telt op en is compleet", () => {
  const k = koppelTimesheets(
    { weken: ["2026-W48"], bron: "weekkey", reden: null },
    zoeker([week("2026-W48", { uren: 40, km: 312, verwachtExcl: 1600 })]),
  );
  assert.equal(k.gevonden, 1);
  assert.equal(k.nodig, 1);
  assert.equal(k.compleet, true);
  assert.deepEqual(k.ontbreekt, []);
  assert.deepEqual(k.dubbel, []);
  assert.equal(k.uren, 40);
  assert.equal(k.km, 312);
  assert.equal(k.verwachtExcl, 1600);
});

test("koppelTimesheets: een maandfactuur met een ontbrekende week mist die uren", () => {
  const k = koppelTimesheets(
    { weken: NOV, bron: "periode", reden: null },
    zoeker([week("2026-W45"), week("2026-W47"), week("2026-W48")]),
  );
  assert.equal(k.nodig, 4);
  assert.equal(k.gevonden, 3);
  assert.equal(k.compleet, false);
  assert.deepEqual(k.ontbreekt, ["2026-W46"]);
  assert.equal(k.uren, 120);
  // De ontbrekende week staat er wél in, als lege regel — zo zie je dat hij hoort te bestaan.
  assert.deepEqual(k.weken.map((w) => w.week), NOV);
  assert.equal(k.weken[1].timesheetId, null);
});

test("koppelTimesheets: zonder weken komt de reden terug, niet een verzonnen nul", () => {
  const k = koppelTimesheets({ weken: [], bron: "geen", reden: "geen week en geen periode op de factuur" }, () => null);
  assert.equal(k.nodig, 0);
  assert.equal(k.uren, null);
  assert.equal(k.verwachtExcl, null);
  assert.equal(k.compleet, false);
  assert.equal(k.reden, "geen week en geen periode op de factuur");
});

test("koppelTimesheets: een urenstaat die al op een inkoopfactuur staat is dubbel", () => {
  const k = koppelTimesheets(
    { weken: ["2026-W48"], bron: "weekkey", reden: null },
    zoeker([week("2026-W48", { opInkoopfactuur: { id: "pi1", nummer: "INK-2026-0001" } })]),
  );
  assert.deepEqual(k.dubbel, ["2026-W48"]);
  // Compleet gaat alleen over "is er een urenstaat"; dubbel is een eigen signaal.
  assert.equal(k.compleet, true);
});

// --- Vergelijken -----------------------------------------------------------

test("timesheetVergelijking: afwijkende uren en bedrag worden rood", () => {
  const k = koppelTimesheets({ weken: NOV, bron: "periode", reden: null }, zoeker([week("2026-W45"), week("2026-W47"), week("2026-W48")]));
  const per = new Map(timesheetVergelijking(k, { urenFactuur: 160, exclBtw: 6400 }).map((r) => [r.key, r]));
  assert.equal(per.get("uren")!.ok, false);
  assert.equal(per.get("uren")!.invoice, "160");
  assert.equal(per.get("uren")!.timesheet, "120");
  assert.equal(per.get("bedrag")!.ok, false);
});

test("timesheetVergelijking: wat niet te vergelijken is, is nooit fout", () => {
  const k = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.deepEqual(timesheetVergelijking(k, { urenFactuur: null, exclBtw: null }).filter((r) => !r.ok), []);
  // Geen weken = niets om te tonen.
  assert.deepEqual(timesheetVergelijking(GEEN_TIMESHEETS, { urenFactuur: 40 }), []);
  // Zonder factuurbedrag geen bedrag-regel: zo vergelijkt de verkoopkant alleen
  // de uren (onze verkoopprijs hoort niet gelijk te zijn aan de inkoop).
  assert.deepEqual(timesheetVergelijking(k, { urenFactuur: 40 }).map((r) => r.key), ["uren"]);
});

test("timesheetVergelijking: centen mogen afwijken, een uur niet", () => {
  const k = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.equal(timesheetVergelijking(k, { exclBtw: 1600.4 }).find((r) => r.key === "bedrag")!.ok, true);
  assert.equal(timesheetVergelijking(k, { exclBtw: 1660 }).find((r) => r.key === "bedrag")!.ok, false);
  assert.equal(timesheetVergelijking(k, { urenFactuur: 41 }).find((r) => r.key === "uren")!.ok, false);
});

test("timesheetVergelijking: km alleen als er km zijn; van de factuur alleen vult aan", () => {
  const zonder = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.equal(timesheetVergelijking(zonder, {}).some((r) => r.key === "kilometers"), false);
  // Km alleen op de factuur: de urenstaat vult ze daarmee aan (src/lib/kilometers.ts), dus geen afwijking.
  const alleenFactuur = timesheetVergelijking(zonder, { kmFactuur: 312 }).find((r) => r.key === "kilometers")!;
  assert.equal(alleenFactuur.ok, true);
  assert.equal(alleenFactuur.timesheet, null);
  // Staan ze aan beide kanten en verschillen ze, dan is het wél een afwijking.
  const beide = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48", { km: 312 })]));
  assert.equal(timesheetVergelijking(beide, { kmFactuur: 400 }).find((r) => r.key === "kilometers")!.ok, false);
  assert.equal(timesheetVergelijking(beide, { kmFactuur: 312 }).find((r) => r.key === "kilometers")!.ok, true);
});

// --- Mensentaal ------------------------------------------------------------

test("timesheetAfwijkingen: niet gekoppeld is één regel met de reden erbij", () => {
  const k = koppelTimesheets(wekenVanFactuur({ placementId: null }), () => null);
  const uit = timesheetAfwijkingen(k, { urenFactuur: 40 });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].id, "timesheet-niet-gekoppeld");
  assert.equal(uit[0].ernst, "fout");
  assert.equal(uit[0].bron, "urenstaat");
  assert.match(uit[0].uitleg!, /plaatsing/);
});

test("timesheetAfwijkingen: de ontbrekende week staat achter de uren-regel", () => {
  const k = koppelTimesheets({ weken: NOV, bron: "periode", reden: null }, zoeker([week("2026-W45"), week("2026-W47"), week("2026-W48")]));
  const uit = timesheetAfwijkingen(k, { urenFactuur: 160, exclBtw: 6400 });
  assert.equal(uit[0].id, "timesheet-week-ontbreekt");
  assert.equal(uit[0].tekst, "Urenstaat van week 46 ontbreekt");
  const uren = uit.find((a) => a.id === "vergelijking-uren")!;
  assert.match(uren.tekst, /op de factuur 160 — volgens de urenstaat 120/);
  assert.match(uren.tekst, /\(week 46 ontbreekt\)$/);
});

test("timesheetAfwijkingen: dubbel noemt de inkoopfactuur waar de week al op staat", () => {
  const k = koppelTimesheets(
    { weken: ["2026-W48"], bron: "weekkey", reden: null },
    zoeker([week("2026-W48", { opInkoopfactuur: { id: "pi1", nummer: "INK-2026-0001" } })]),
  );
  const uit = timesheetAfwijkingen(k, { urenFactuur: 40, exclBtw: 1600 });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].tekst, "week 48 staat al op inkoopfactuur INK-2026-0001");
});

test("timesheetAfwijkingen: een factuur die sluit geeft een lege lijst", () => {
  const k = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.deepEqual(timesheetAfwijkingen(k, { urenFactuur: 40, exclBtw: 1600 }), []);
});

test("dektLabel: één week voluit, meer weken als bereik", () => {
  assert.equal(dektLabel(["2026-W48"]), "week 48");
  assert.equal(dektLabel(NOV), "week 45–48");
  assert.equal(dektLabel([]), "geen week");
});

test("wekenTekst: één week, twee weken, meer weken", () => {
  assert.equal(wekenTekst(["2026-W46"]), "week 46");
  assert.equal(wekenTekst(["2026-W46", "2026-W47"]), "week 46 en 47");
  assert.equal(wekenTekst(["2026-W45", "2026-W46", "2026-W47"]), "week 45, 46 en 47");
  assert.equal(wekenTekst([]), "");
});

// --- Lijst en paneel -------------------------------------------------------

test("timesheetSamenvatting: vier toestanden met hun eigen kleur", () => {
  const compleet = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.deepEqual(
    { ...timesheetSamenvatting(compleet), detail: "" },
    { tekst: "1/1 ✓ 40 u", toon: "groen", detail: "" },
  );
  const mist = koppelTimesheets({ weken: NOV, bron: "periode", reden: null }, zoeker([week("2026-W45"), week("2026-W47"), week("2026-W48")]));
  assert.equal(timesheetSamenvatting(mist).tekst, "3/4 · 1 ontbreekt");
  assert.equal(timesheetSamenvatting(mist).toon, "amber");
  assert.match(timesheetSamenvatting(mist).detail, /wk 46 ✗ ontbreekt/);
  const dubbel = koppelTimesheets(
    { weken: ["2026-W48"], bron: "weekkey", reden: null },
    zoeker([week("2026-W48", { opInkoopfactuur: { id: "pi1", nummer: "INK-1" } })]),
  );
  assert.equal(timesheetSamenvatting(dubbel).tekst, "1/1 · 1 dubbel");
  assert.equal(timesheetSamenvatting(dubbel).toon, "rood");
  assert.equal(timesheetSamenvatting(GEEN_TIMESHEETS).tekst, "niet gekoppeld");
  assert.equal(timesheetSamenvatting(GEEN_TIMESHEETS).toon, "grijs");
});

test("weekChip en weekLabel: wat er per week in de kolom staat", () => {
  assert.equal(weekLabel("2026-W48"), "wk 48");
  assert.equal(weekLabel("rommel"), "rommel");
  assert.deepEqual(weekChip(week("2026-W48", { uren: 38.5 })), { tekst: "wk 48 ✓ 38,5 u", toon: "groen" });
  assert.deepEqual(weekChip(legeTimesheetWeek("2026-W46")), { tekst: "wk 46 ✗ ontbreekt", toon: "rood" });
});

test("timesheetStatusPil: Nederlandse labels, groen zodra de staat vastligt", () => {
  assert.deepEqual(timesheetStatusPil("APPROVED"), { label: "Goedgekeurd", toon: "groen" });
  assert.deepEqual(timesheetStatusPil("INVOICED"), { label: "Gefactureerd", toon: "groen" });
  assert.equal(timesheetStatusPil("SUBMITTED").toon, "amber");
  assert.deepEqual(timesheetStatusPil(null), { label: "ontbreekt", toon: "rood" });
});

test("urenWijkenAf: de weergave vangt verschil, ontbreken en dubbel", () => {
  const goed = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.equal(urenWijkenAf(goed, { urenFactuur: 40, exclBtw: 1600 }), false);
  assert.equal(urenWijkenAf(goed, { urenFactuur: 44, exclBtw: 1600 }), true);
  const mist = koppelTimesheets({ weken: NOV, bron: "periode", reden: null }, zoeker([week("2026-W45")]));
  assert.equal(urenWijkenAf(mist, { urenFactuur: null, exclBtw: null }), true);
  // Niet gekoppeld is geen uren-afwijking: er valt niets te vergelijken.
  assert.equal(urenWijkenAf(GEEN_TIMESHEETS, { urenFactuur: 40 }), false);
});

test("ketenSluit: alleen als inkoop, timesheets en verkoop alle drie dezelfde uren hebben", () => {
  const k = koppelTimesheets({ weken: ["2026-W48"], bron: "weekkey", reden: null }, zoeker([week("2026-W48")]));
  assert.equal(ketenSluit({ timesheets: k, urenFactuur: 40, heeftVerkoop: true, urenVerkoop: 40 }), true);
  assert.equal(ketenSluit({ timesheets: k, urenFactuur: 44, heeftVerkoop: true, urenVerkoop: 40 }), false);
  assert.equal(ketenSluit({ timesheets: k, urenFactuur: 40, heeftVerkoop: true, urenVerkoop: 38 }), false);
  assert.equal(ketenSluit({ timesheets: k, urenFactuur: 40, heeftVerkoop: false, urenVerkoop: null }), false);
  assert.equal(ketenSluit({ timesheets: k, urenFactuur: null, heeftVerkoop: true, urenVerkoop: 40 }), false);
  const mist = koppelTimesheets({ weken: NOV, bron: "periode", reden: null }, zoeker([week("2026-W45")]));
  assert.equal(ketenSluit({ timesheets: mist, urenFactuur: 40, heeftVerkoop: true, urenVerkoop: 40 }), false);
  const dubbel = koppelTimesheets(
    { weken: ["2026-W48"], bron: "weekkey", reden: null },
    zoeker([week("2026-W48", { opInkoopfactuur: { id: "pi1", nummer: "INK-1" } })]),
  );
  assert.equal(ketenSluit({ timesheets: dubbel, urenFactuur: 40, heeftVerkoop: true, urenVerkoop: 40 }), false);
});
