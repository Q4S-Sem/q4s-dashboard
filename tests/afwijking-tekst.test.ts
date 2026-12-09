import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afwijkingen,
  afwijkingSamenvatting,
  getalUit,
  vergelijkingTekst,
  type AfwijkingInvoer,
} from "../src/lib/afwijking-tekst";
import type { Check, ComparisonRow } from "../src/lib/facturatie-checks";
import { formatCurrency } from "../src/lib/utils";

const vgl = (over: Partial<ComparisonRow> & Pick<ComparisonRow, "key" | "label">): ComparisonRow => ({
  timesheet: null,
  invoice: null,
  contract: null,
  ok: false,
  ...over,
});

const check = (over: Partial<Check> & Pick<Check, "id">): Check => ({
  group: "factuur",
  level: "error",
  title: "Er is iets",
  detail: "Toelichting",
  ...over,
});

const invoer = (over: Partial<AfwijkingInvoer>): AfwijkingInvoer => ({
  checks: [],
  comparison: [],
  timesheetOntvangen: true,
  factuurOntvangen: true,
  factuurNvt: false,
  ...over,
});

test("getalUit: Nederlandse bedragen en uren, met en zonder eenheid", () => {
  assert.equal(getalUit("€ 52,00 p/u"), 52);
  assert.equal(getalUit("€ 1.234,50"), 1234.5);
  assert.equal(getalUit("40"), 40);
  assert.equal(getalUit("42 u"), 42);
  assert.equal(getalUit("-3,5"), -3.5);
  assert.equal(getalUit("geen"), null);
  assert.equal(getalUit(null), null);
});

test("vergelijkingTekst: tarief met het verschil erbij", () => {
  const t = vergelijkingTekst(
    vgl({ key: "uurtarief", label: "Uurtarief", invoice: formatCurrency(52), contract: formatCurrency(49.5) }),
  );
  assert.equal(
    t,
    `Uurtarief op de factuur ${formatCurrency(52)} — volgens het contract ${formatCurrency(49.5)} (${formatCurrency(2.5)} te hoog)`,
  );
});

test("vergelijkingTekst: uren tegenover de urenstaat", () => {
  assert.equal(
    vergelijkingTekst(vgl({ key: "uren", label: "Gewerkte uren (totaal)", invoice: "42", timesheet: "40" })),
    "Gewerkte uren (totaal) op de factuur 42 — volgens de urenstaat 40 (2 uur te hoog)",
  );
});

test("vergelijkingTekst: te laag wordt ook zo benoemd", () => {
  assert.ok(
    vergelijkingTekst(vgl({ key: "uren", label: "Uren", invoice: "36", timesheet: "40" })).endsWith("(4 uur te laag)"),
  );
});

test("vergelijkingTekst: geen verschil verzinnen bij codes of namen", () => {
  // Twee IBAN's bevatten cijfers, maar een "verschil" ertussen is onzin.
  assert.equal(
    vergelijkingTekst(vgl({ key: "iban", label: "IBAN", invoice: "NL91INGB0001234567", contract: "NL00TEST0123456789" })),
    "IBAN op de factuur NL91INGB0001234567 — volgens het contract NL00TEST0123456789",
  );
});

test("vergelijkingTekst: één kant onbekend geeft geen verzonnen vergelijking", () => {
  assert.equal(
    vergelijkingTekst(vgl({ key: "uren", label: "Uren", invoice: null, timesheet: "40" })),
    "Uren ontbreekt op de factuur — volgens de urenstaat 40",
  );
  assert.equal(
    vergelijkingTekst(vgl({ key: "uren", label: "Uren", invoice: "40", timesheet: null })),
    "Uren op de factuur 40 — niets om mee te vergelijken",
  );
});

test("afwijkingen: ontbrekende timesheet staat bovenaan", () => {
  const r = afwijkingen(invoer({ timesheetOntvangen: false, checks: [check({ id: "timesheet-tijdig", level: "warn" })] }));
  assert.equal(r[0].tekst, "Timesheet ontbreekt");
  assert.equal(r[0].ernst, "fout");
  assert.equal(r[0].bron, "urenstaat");
  assert.equal(r[1].ernst, "letop");
});

test("afwijkingen: een vergelijking vertelt het verhaal, de controle erover valt weg", () => {
  const r = afwijkingen(
    invoer({
      comparison: [vgl({ key: "uren", label: "Uren", invoice: "42", timesheet: "40" })],
      checks: [check({ id: "factuur-uren", title: "Afwijkende uren" }), check({ id: "factuur-nummer", title: "Factuurnummer ontbreekt" })],
    }),
  );
  assert.deepEqual(
    r.map((a) => a.id),
    ["vergelijking-uren", "factuur-nummer"],
  );
});

test("afwijkingen: een toeslagregel dekt de toeslagen-controle", () => {
  const r = afwijkingen(
    invoer({
      comparison: [vgl({ key: "toeslag-saturday", label: "Zaterdag-dagen", invoice: "2", contract: "+25%" })],
      checks: [check({ id: "factuur-toeslagen", title: "Toeslagen kloppen niet" })],
    }),
  );
  assert.deepEqual(r.map((a) => a.id), ["vergelijking-toeslag-saturday"]);
});

test("afwijkingen: groene controles en al afgevinkte controles doen niet mee", () => {
  const r = afwijkingen(
    invoer({
      checks: [
        check({ id: "factuur-po", level: "ok", title: "PO klopt" }),
        check({ id: "factuur-btw", level: "warn", title: "Btw onduidelijk" }),
        check({ id: "factuur-nummer", title: "Factuurnummer ontbreekt" }),
      ],
      akkoorden: ["factuur-btw"],
    }),
  );
  assert.deepEqual(r.map((a) => a.id), ["factuur-nummer"]);
});

test("afwijkingen: iemand in loondienst hoeft geen factuur te sturen", () => {
  const checks = [check({ id: "factuur-ontbreekt", level: "warn", title: "Factuur nog niet ontvangen" })];
  assert.equal(afwijkingen(invoer({ checks, factuurNvt: true, factuurOntvangen: false })).length, 0);
  assert.equal(afwijkingen(invoer({ checks, factuurNvt: false, factuurOntvangen: false })).length, 1);
});

test("afwijkingen: een week zonder problemen geeft een lege lijst", () => {
  assert.deepEqual(afwijkingen(invoer({ checks: [check({ id: "factuur-po", level: "ok" })] })), []);
});

test("afwijkingSamenvatting: fouten en opmerkingen geteld", () => {
  const r = afwijkingen(
    invoer({
      checks: [check({ id: "a" }), check({ id: "b" }), check({ id: "c", level: "warn" })],
    }),
  );
  assert.equal(afwijkingSamenvatting(r), "2 fouten · 1 let op");
  assert.equal(afwijkingSamenvatting([]), "alles in orde");
  assert.equal(afwijkingSamenvatting(r.slice(0, 1)), "1 fout");
});
