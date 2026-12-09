import assert from "node:assert/strict";
import test from "node:test";
import {
  bonStatus,
  hoortBijInkoopTab,
  hoortBijVerkoopTab,
  inBonWeergave,
  inInkoopWeergave,
  inkoopBucket,
  inkoopLijstStatus,
  inkoopTellingen,
  inVerkoopWeergave,
  isInkoopBetaalbaar,
  isVerkoopTeLaat,
  verkoopLijstStatus,
  verkoopTellingen,
  verkoopWeergaveStatus,
  type BonLijstRij,
  type InkoopLijstRij,
  type InkoopRij,
  type VerkoopRij,
} from "../src/lib/facturatie-lijsten";
import { koppelTimesheets, legeTimesheetWeek } from "../src/lib/inkoop-timesheet";

const NU = new Date("2026-10-01T09:00:00.000Z");

const concept: VerkoopRij = { status: "DRAFT", dueDate: new Date("2026-09-01") };
const klaar: VerkoopRij = { status: "READY", dueDate: new Date("2026-09-01") };
const verzondenOpTijd: VerkoopRij = { status: "SENT", dueDate: new Date("2026-10-20") };
const verzondenTeLaat: VerkoopRij = { status: "SENT", dueDate: new Date("2026-09-20") };
const betaald: VerkoopRij = { status: "PAID", dueDate: new Date("2026-08-01") };
const geannuleerd: VerkoopRij = { status: "CANCELLED", dueDate: new Date("2026-08-01") };

test("alleen een verstuurde factuur over de vervaldatum is te laat", () => {
  assert.equal(isVerkoopTeLaat(verzondenTeLaat, NU), true);
  assert.equal(isVerkoopTeLaat(verzondenOpTijd, NU), false);
  // Een concept of een betaalde factuur is nooit "te laat": er valt niets te innen.
  assert.equal(isVerkoopTeLaat(concept, NU), false);
  assert.equal(isVerkoopTeLaat(betaald, NU), false);
  assert.equal(isVerkoopTeLaat(geannuleerd, NU), false);
});

test("de weergavestatus toont OVERDUE zonder de ruwe status te veranderen", () => {
  assert.equal(verkoopWeergaveStatus(verzondenTeLaat, NU), "OVERDUE");
  assert.equal(verkoopWeergaveStatus(verzondenOpTijd, NU), "SENT");
  assert.equal(verkoopWeergaveStatus(concept, NU), "DRAFT");
  // De rij zelf blijft ongemoeid — acties kijken naar `status`, niet naar de badge.
  assert.equal(verzondenTeLaat.status, "SENT");
});

test("een te late factuur staat zowel bij Verzonden als bij Te laat", () => {
  assert.equal(hoortBijVerkoopTab(verzondenTeLaat, "verzonden", NU), true);
  assert.equal(hoortBijVerkoopTab(verzondenTeLaat, "telaat", NU), true);
  assert.equal(hoortBijVerkoopTab(verzondenOpTijd, "telaat", NU), false);
});

test("elk verkoop-tabblad toont exact zijn eigen statussen", () => {
  assert.equal(hoortBijVerkoopTab(concept, "concept", NU), true);
  assert.equal(hoortBijVerkoopTab(klaar, "concept", NU), false);
  assert.equal(hoortBijVerkoopTab(klaar, "klaar", NU), true);
  assert.equal(hoortBijVerkoopTab(betaald, "betaald", NU), true);
  assert.equal(hoortBijVerkoopTab(geannuleerd, "geannuleerd", NU), true);
  assert.equal(hoortBijVerkoopTab(geannuleerd, "alles", NU), true);
});

test("de verkoop-tellingen komen overeen met wat elk tabblad toont", () => {
  const rows = [concept, concept, klaar, verzondenOpTijd, verzondenTeLaat, betaald, geannuleerd];
  assert.deepEqual(verkoopTellingen(rows, NU), {
    alles: 7,
    concept: 2,
    klaar: 1,
    verzonden: 2,
    telaat: 1,
    betaald: 1,
    geannuleerd: 1,
  });
});

test("een vervaldatum als ISO-tekst telt hetzelfde als een Date", () => {
  assert.equal(isVerkoopTeLaat({ status: "SENT", dueDate: "2026-09-20" }, NU), true);
  assert.equal(isVerkoopTeLaat({ status: "SENT", dueDate: "2026-10-20" }, NU), false);
  // Onleesbare datum → tijd 0 → geldt als lang verstreken, dus zichtbaar i.p.v. stil weg.
  assert.equal(isVerkoopTeLaat({ status: "SENT", dueDate: "rommel" }, NU), true);
});

// ---------------------------------------------------------------------------

test("elke ontvangen factuur valt in precies één bakje", () => {
  const rijen: { rij: InkoopRij; bucket: string }[] = [
    { rij: { status: "PAID", matched: false }, bucket: "betaald" },
    { rij: { status: "DISPUTED", matched: true }, bucket: "afwijking" },
    { rij: { status: "APPROVED", matched: false }, bucket: "afwijking" },
    { rij: { status: "APPROVED", matched: true }, bucket: "tebetalen" },
    { rij: { status: "APPROVED", matched: null }, bucket: "tebetalen" },
    { rij: { status: "NEW", matched: true }, bucket: "controleren" },
    { rij: { status: "NEW", matched: null }, bucket: "controleren" },
  ];
  for (const { rij, bucket } of rijen) {
    assert.equal(inkoopBucket(rij), bucket, JSON.stringify(rij));
    const treffers = (["controleren", "tebetalen", "betaald", "afwijking"] as const).filter((t) =>
      hoortBijInkoopTab(rij, t),
    );
    assert.deepEqual(treffers, [bucket], `${JSON.stringify(rij)} hoort in één tabblad`);
  }
});

test("betaald is een eindstation — een afwijking haalt hem er niet meer uit", () => {
  assert.equal(inkoopBucket({ status: "PAID", matched: false }), "betaald");
  assert.equal(isInkoopBetaalbaar({ status: "PAID", matched: true }), false);
});

test("alleen een goedgekeurde factuur zonder afwijking is betaalbaar", () => {
  assert.equal(isInkoopBetaalbaar({ status: "APPROVED", matched: true }), true);
  assert.equal(isInkoopBetaalbaar({ status: "APPROVED", matched: false }), false);
  assert.equal(isInkoopBetaalbaar({ status: "NEW", matched: true }), false);
  assert.equal(isInkoopBetaalbaar({ status: "DISPUTED", matched: true }), false);
});

test("de inkoop-tellingen tellen op tot het totaal", () => {
  const rows: InkoopRij[] = [
    { status: "NEW", matched: null },
    { status: "NEW", matched: true },
    { status: "APPROVED", matched: true },
    { status: "APPROVED", matched: false },
    { status: "DISPUTED", matched: null },
    { status: "PAID", matched: true },
  ];
  const t = inkoopTellingen(rows);
  assert.deepEqual(t, { alles: 6, controleren: 2, tebetalen: 1, betaald: 1, afwijking: 2 });
  assert.equal(t.controleren + t.tebetalen + t.betaald + t.afwijking, t.alles);
});

test("het declaraties-tabblad bevat nooit een ontvangen factuur", () => {
  assert.equal(hoortBijInkoopTab({ status: "APPROVED", matched: true }, "declaraties"), false);
  assert.equal(hoortBijInkoopTab({ status: "NEW", matched: null }, "alles"), true);
});

// --- De weergaven van de drie v2-lijsten -----------------------------------

const DAG = 86_400_000;

const inkoopRij = (over: Partial<InkoopLijstRij>): InkoopLijstRij => ({
  id: "i1",
  nummer: "JB-0412",
  naam: "Jordy Balder",
  klantNaam: "HSM Smulders",
  placementId: "p1",
  periodes: ["2026-W39"],
  periodeLabel: "week 39",
  bedrag: 2420,
  exclBtw: 2000,
  datum: new Date("2026-09-25"),
  vervalt: new Date("2026-10-25"),
  heeftBestand: true,
  status: "APPROVED",
  matched: true,
  urenFactuur: 40,
  tariefFactuur: 50,
  kmFactuur: null,
  timesheets: koppelTimesheets(
    { weken: ["2026-W39"], bron: "weekkey", reden: null },
    (week) => ({ ...legeTimesheetWeek(week), timesheetId: "t1", uren: 40, status: "APPROVED", verwachtExcl: 2000 }),
  ),
  urenStaat: 40,
  tariefContract: 50,
  verwachtExcl: 2000,
  dagtarief: false,
  poContract: null,
  poFactuur: null,
  ibanDossier: null,
  ibanFactuur: null,
  ...over,
});

test("inkoop-weergaven: elke factuur zit in Alle en in zijn eigen bakje", () => {
  const nieuw = inkoopRij({ status: "NEW", matched: null });
  const afwijkend = inkoopRij({ status: "APPROVED", matched: false });
  const betaald = inkoopRij({ status: "PAID", matched: true });
  const nu = new Date("2026-10-01T09:00:00.000Z");
  for (const r of [nieuw, afwijkend, betaald]) assert.equal(inInkoopWeergave(r, "alle", nu), true);
  assert.equal(inInkoopWeergave(nieuw, "controleren", nu), true);
  assert.equal(inInkoopWeergave(afwijkend, "afwijking", nu), true);
  assert.equal(inInkoopWeergave(afwijkend, "goedgekeurd", nu), false);
  assert.equal(inInkoopWeergave(betaald, "betaald", nu), true);
});

test("inkoop-weergaven: Uren wijken af kijkt naar de urenstaten, niet naar de status", () => {
  const nu = new Date("2026-10-01T09:00:00.000Z");
  // Goedgekeurd én betaald, maar 44 u gefactureerd tegen 40 u op de staat.
  const teveel = inkoopRij({ status: "PAID", matched: true, urenFactuur: 44 });
  assert.equal(inInkoopWeergave(teveel, "urenafwijking", nu), true);
  assert.equal(inInkoopWeergave(inkoopRij({}), "urenafwijking", nu), false);
  // Zonder koppeling valt er niets te vergelijken, dus ook geen afwijking.
  const los = inkoopRij({ timesheets: koppelTimesheets({ weken: [], bron: "geen", reden: "niet gekoppeld" }, () => null) });
  assert.equal(inInkoopWeergave(los, "urenafwijking", nu), false);
});

test("inkoop-weergaven: Te betalen is de doorsnede van Goedgekeurd binnen 7 dagen", () => {
  const nu = new Date("2026-10-01T09:00:00.000Z");
  const bijna = inkoopRij({ vervalt: new Date(nu.getTime() + 3 * DAG) });
  const later = inkoopRij({ vervalt: new Date(nu.getTime() + 20 * DAG) });
  const telaat = inkoopRij({ vervalt: new Date(nu.getTime() - 3 * DAG) });
  const zonderDatum = inkoopRij({ vervalt: null });
  assert.deepEqual(
    [bijna, later, telaat, zonderDatum].map((r) => inInkoopWeergave(r, "goedgekeurd", nu)),
    [true, true, true, true],
  );
  assert.deepEqual(
    [bijna, later, telaat, zonderDatum].map((r) => inInkoopWeergave(r, "tebetalen", nu)),
    [true, false, true, false],
  );
});

test("inkoop-statuspil: afwijking rood, te late betaling rood met de dagen erbij", () => {
  const nu = new Date("2026-10-01T09:00:00.000Z");
  assert.deepEqual(inkoopLijstStatus(inkoopRij({ status: "PAID" }), nu), { label: "Betaald", toon: "groen" });
  assert.deepEqual(inkoopLijstStatus(inkoopRij({ matched: false }), nu), { label: "Afwijking", toon: "rood" });
  assert.deepEqual(inkoopLijstStatus(inkoopRij({ status: "NEW", matched: null }), nu), {
    label: "Te controleren",
    toon: "amber",
  });
  assert.deepEqual(inkoopLijstStatus(inkoopRij({ vervalt: new Date(nu.getTime() - 3 * DAG) }), nu), {
    label: "3 dagen te laat",
    toon: "rood",
  });
  assert.equal(inkoopLijstStatus(inkoopRij({}), nu).label, "Te betalen");
});

test("verkoop-weergaven volgen de bestaande tabbladen, Te laat zit óók in Verzonden", () => {
  assert.equal(inVerkoopWeergave(verzondenTeLaat, "telaat", NU), true);
  assert.equal(inVerkoopWeergave(verzondenTeLaat, "verzonden", NU), true);
  assert.equal(inVerkoopWeergave(klaar, "versturen", NU), true);
  assert.equal(inVerkoopWeergave(concept, "concept", NU), true);
  assert.equal(inVerkoopWeergave(geannuleerd, "alle", NU), true);
  assert.equal(inVerkoopWeergave(geannuleerd, "betaald", NU), false);
});

test("verkoop-statuspil: te laat toont hoe laat, geannuleerd blijft grijs", () => {
  assert.deepEqual(verkoopLijstStatus(verzondenTeLaat, NU), { label: "11 dagen te laat", toon: "rood" });
  assert.deepEqual(verkoopLijstStatus(betaald, NU), { label: "Betaald", toon: "groen" });
  assert.deepEqual(verkoopLijstStatus(klaar, NU), { label: "Te versturen", toon: "amber" });
  assert.deepEqual(verkoopLijstStatus(geannuleerd, NU), { label: "Geannuleerd", toon: "grijs" });
});

const bon = (over: Partial<BonLijstRij>): BonLijstRij => ({
  id: "b1",
  leverancier: "Shell",
  omschrijving: "brandstof",
  categorie: "REIS",
  naam: "Jordy Balder",
  plaatsingLabel: "HSM Smulders",
  datum: new Date("2026-09-25"),
  bedrag: 84,
  doorbelasten: false,
  doorbelast: false,
  status: "NEW",
  voorQ4S: false,
  heeftBestand: true,
  ...over,
});

test("bonnetjes-weergaven: toewijzen en doorbelasten zijn werklijstjes", () => {
  assert.equal(inBonWeergave(bon({}), "nieuw"), true);
  assert.equal(inBonWeergave(bon({ naam: null }), "toewijzen"), true);
  // Eigen bedrijfskosten horen bij niemand: die hoeven niet toegewezen te worden.
  assert.equal(inBonWeergave(bon({ naam: null, voorQ4S: true }), "toewijzen"), false);
  assert.equal(inBonWeergave(bon({ doorbelasten: true }), "doorbelasten"), true);
  assert.equal(inBonWeergave(bon({ doorbelasten: true, doorbelast: true }), "doorbelasten"), false);
  assert.equal(inBonWeergave(bon({ doorbelasten: true, doorbelast: true }), "verwerkt"), true);
  assert.equal(inBonWeergave(bon({ status: "PAID" }), "verwerkt"), true);
  assert.equal(inBonWeergave(bon({ status: "REJECTED" }), "verwerkt"), true);
  assert.equal(inBonWeergave(bon({}), "verwerkt"), false);
});

test("bonnetjes-statuspil: zonder persoon moet er iemand gekozen worden", () => {
  assert.deepEqual(bonStatus(bon({ naam: null })), { label: "Persoon kiezen", toon: "rood" });
  assert.deepEqual(bonStatus(bon({ naam: null, voorQ4S: true })), { label: "Te beoordelen", toon: "amber" });
  assert.deepEqual(bonStatus(bon({ status: "REJECTED" })), { label: "Afgekeurd", toon: "rood" });
  assert.deepEqual(bonStatus(bon({ doorbelast: true })), { label: "Doorbelast", toon: "groen" });
  assert.deepEqual(bonStatus(bon({ status: "APPROVED" })), { label: "Goedgekeurd", toon: "groen" });
});
