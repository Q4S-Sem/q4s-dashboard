// ---------------------------------------------------------------------------
// Verzendcontrole: vóór een verkoopfactuur de deur uit gaat, alles nalopen wat
// een klant laat terugsturen of laat liggen. Pure functie: de pagina haalt de
// gegevens op, dit zegt per punt ok / let op / fout in gewone taal.
// "fout" blokkeert de verstuurknop; de mens kan altijd overrulen met een notitie.
// ---------------------------------------------------------------------------

export type ControleStatus = "ok" | "letop" | "fout";
export type ControlePunt = { key: string; status: ControleStatus; tekst: string };

export type VerzendInvoer = {
  factuur: {
    emailTo: string | null;
    purchaseOrder: string | null;
    attention: string | null;
    projectManager: string | null;
    vatReverseCharge: boolean;
    uren: number;
    total: number;
    periode: string; // bv. "2026-W48" of "2026-11"
  };
  klant: { land: string; btwNummer: string | null };
  plaatsing: {
    poNumber: string | null;
    invoiceAttention: string | null;
    projectManager: string | null;
    salesVatReverseCharge: boolean;
  };
  goedgekeurdeUren: number;
  wekenZonderTimesheet: string[]; // weken in de periode zonder getekende timesheet-bijlage
  vorigeTotalen: number[]; // laatste facturen van dezelfde persoon bij deze klant
  zelfdePeriodeAlGefactureerd: boolean;
};

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const leeg = (s: string | null | undefined) => !s || !s.trim();
const gelijk = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export function verzendControle(x: VerzendInvoer): ControlePunt[] {
  const p: ControlePunt[] = [];
  const f = x.factuur;
  const add = (key: string, status: ControleStatus, tekst: string) => p.push({ key, status, tekst });

  add("dubbel", x.zelfdePeriodeAlGefactureerd ? "fout" : "ok",
    x.zelfdePeriodeAlGefactureerd ? `Deze periode (${f.periode}) is al gefactureerd` : "Niet eerder gefactureerd");

  add("adres", leeg(f.emailTo) ? "fout" : MAIL.test(f.emailTo!.trim()) ? "ok" : "fout",
    leeg(f.emailTo) ? "Geen factuuradres" : MAIL.test(f.emailTo!.trim()) ? `Naar ${f.emailTo!.trim()}` : `Factuuradres klopt niet: ${f.emailTo}`);

  if (!leeg(x.plaatsing.poNumber)) {
    add("po", leeg(f.purchaseOrder) ? "fout" : gelijk(f.purchaseOrder, x.plaatsing.poNumber) ? "ok" : "fout",
      leeg(f.purchaseOrder) ? `PO-nummer ontbreekt (verwacht ${x.plaatsing.poNumber})`
        : gelijk(f.purchaseOrder, x.plaatsing.poNumber) ? `PO ${f.purchaseOrder}` : `PO ${f.purchaseOrder} wijkt af van ${x.plaatsing.poNumber}`);
  }
  if (!leeg(x.plaatsing.invoiceAttention)) {
    add("tav", gelijk(f.attention, x.plaatsing.invoiceAttention) ? "ok" : "fout",
      gelijk(f.attention, x.plaatsing.invoiceAttention) ? `T.a.v. ${f.attention}` : `T.a.v. moet "${x.plaatsing.invoiceAttention}" zijn`);
  }
  if (!leeg(x.plaatsing.projectManager)) {
    add("pl", gelijk(f.projectManager, x.plaatsing.projectManager) ? "ok" : "letop",
      gelijk(f.projectManager, x.plaatsing.projectManager) ? `Projectleider ${f.projectManager}` : `Projectleider moet "${x.plaatsing.projectManager}" zijn`);
  }

  const urenGelijk = Math.abs(f.uren - x.goedgekeurdeUren) < 0.01;
  add("uren", urenGelijk ? "ok" : "fout",
    urenGelijk ? `${f.uren} uur = goedgekeurde timesheets` : `Factuur ${f.uren} uur, goedgekeurd ${x.goedgekeurdeUren} uur`);

  add("bijlage", x.wekenZonderTimesheet.length ? "fout" : "ok",
    x.wekenZonderTimesheet.length ? `Getekende timesheet ontbreekt: ${x.wekenZonderTimesheet.join(", ")}` : "Alle timesheets zitten erbij");

  const btwGoed = f.vatReverseCharge === x.plaatsing.salesVatReverseCharge;
  add("btw", btwGoed ? "ok" : "fout",
    btwGoed ? (f.vatReverseCharge ? "Btw verlegd" : "21% btw") : f.vatReverseCharge ? "Factuur verlegt btw, plaatsing niet" : "Plaatsing verlegt btw, factuur rekent 21%");
  if (f.vatReverseCharge && leeg(x.klant.btwNummer)) add("btwnr", "fout", "Btw verlegd, maar btw-nummer van de klant ontbreekt");
  if (!f.vatReverseCharge && x.klant.land.trim().toUpperCase() !== "NL" && !leeg(x.klant.btwNummer)) {
    add("buitenland", "letop", `Buitenlandse klant (${x.klant.land}) met 21% btw: moet dit niet verlegd?`);
  }

  if (x.vorigeTotalen.length >= 2) {
    const gem = x.vorigeTotalen.reduce((a, b) => a + b, 0) / x.vorigeTotalen.length;
    const afwijking = gem > 0 ? Math.abs(f.total - gem) / gem : 0;
    add("bedrag", afwijking > 0.3 ? "letop" : "ok",
      afwijking > 0.3 ? `Bedrag wijkt ${Math.round(afwijking * 100)}% af van eerdere facturen` : "Bedrag in lijn met eerdere facturen");
  }
  return p;
}

/** Mag hij zonder overrule de deur uit? */
export const verzendKlaar = (punten: ControlePunt[]) => punten.every((p) => p.status !== "fout");
