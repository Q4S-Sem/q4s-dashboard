import { db } from "@/lib/db";
import { afspraakSoort, afspraakStand, extraAfspraken, type AfspraakPersoon, type AfspraakStand } from "@/lib/afspraken-overzicht";
import { geldVan, type AfspraakGeld } from "@/lib/afspraak-geld";
import { zzpTermijn, ZZP_PAYMENT_TERM_DAYS } from "@/lib/betalingen";
import { TEST_AFSPRAKEN } from "@/lib/facturatie-testdata";
import { cadansVanKlant } from "@/lib/facturatie-flow";
import { cadansLabel } from "@/lib/inleverritme";
import { ymd } from "@/lib/week-nav";
import { schakelStand } from "@/lib/plaatsing-schakelaar";

// Ophalen en platslaan voor Afspraken: de lijst en het invulscherm van één persoon.

/** Iedereen met een lopende plaatsing, ook als die nog niet compleet is. */
export async function echtePersonen(): Promise<AfspraakPersoon[]> {
  const plaatsingen = await db.placement.findMany({
    where: { status: { in: ["ACTIVE", "INCOMPLETE"] } },
    orderBy: [{ consultant: { firstName: "asc" } }, { startDate: "desc" }],
    include: { client: { select: { companyName: true, billingCycle: true } }, consultant: true },
  });
  const vandaag = ymd(new Date());
  return plaatsingen.map((p): AfspraakPersoon => ({
    startDate: ymd(p.startDate),
    endDate: p.endDate ? ymd(p.endDate) : null,
    aan: schakelStand(ymd(p.startDate), p.endDate ? ymd(p.endDate) : null, vandaag).aan,
    id: p.id,
    naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
    functie: p.title,
    klantNaam: p.client?.companyName ?? null,
    soort: afspraakSoort(p.consultant.employmentType),
    costRate: p.costRate,
    chargeRate: p.chargeRate,
    rateUnit: p.rateUnit,
    extra: extraAfspraken(p),
    betaaltermijn: p.consultant.employmentType === "ZZP" ? zzpTermijn(p.consultant) : null,
    ritme: p.client ? cadansLabel(cadansVanKlant(p.client.billingCycle, p.startDate)) : "",
    ...afspraakStand({ ...p, heeftKlant: Boolean(p.clientId) }, p.consultant),
  }));
}

export type KlantKeuze = { id: string; naam: string; ritme: string; termijn: number; mail: string | null };

export type AfspraakDossier = {
  id: string;
  consultantId: string;
  naam: string;
  status: string;
  soort: string;
  clientId: string;
  klanten: KlantKeuze[];
  geld: AfspraakGeld;
  /** Startwaarden van de gewone velden, op veldnaam. */
  velden: Record<string, string>;
  /** Startstand van de vinkjes, op veldnaam. */
  vinkjes: Record<string, boolean>;
  stand: AfspraakStand;
  contract: { nummer: string | null; getekend: boolean; termijn: number; regels: [string, string][] } | null;
  /** Al gemaakte facturen die nog niet weg zijn: die zijn met de oude afspraken gerekend. */
  concepten: { id: string; nummer: string }[];
  /** Verandert bij elke keer opslaan, zodat het formulier de bewaarde waarden toont. */
  versie: string;
};

export async function echtDossier(placementId: string): Promise<AfspraakDossier | null> {
  const [p, klanten, concepten] = await Promise.all([
    db.placement.findUnique({
      where: { id: placementId },
      include: { consultant: true, contracts: { orderBy: { updatedAt: "desc" }, take: 1 } },
    }),
    db.client.findMany({
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true, billingCycle: true, paymentTermDays: true, invoiceEmail: true, email: true },
    }),
    db.invoice.findMany({
      where: { status: { in: ["DRAFT", "READY"] }, lines: { some: { placementId } } },
      select: { id: true, number: true },
    }),
  ]);
  if (!p) return null;
  const c = p.consultant;
  const contract = p.contracts[0];
  const datum = (d: Date | null) => (d ? ymd(d) : "");

  return {
    id: p.id,
    consultantId: c.id,
    naam: `${c.firstName} ${c.lastName}`.trim(),
    status: p.status,
    soort: c.employmentType,
    clientId: p.clientId ?? "",
    klanten: klanten.map((k) => ({
      id: k.id,
      naam: k.companyName,
      ritme: cadansLabel(cadansVanKlant(k.billingCycle, p.startDate)),
      termijn: k.paymentTermDays,
      mail: k.invoiceEmail || k.email,
    })),
    geld: geldVan(p),
    velden: {
      title: p.title,
      workLocation: p.workLocation ?? "",
      startDate: datum(p.startDate),
      endDate: datum(p.endDate),
      poNumber: p.poNumber ?? "",
      invoiceAttention: p.invoiceAttention ?? "",
      projectManager: p.projectManager ?? "",
      invoiceEmail: p.invoiceEmail ?? "",
      invoiceEmail2: p.invoiceEmail2 ?? "",
      notes: p.notes ?? "",
      maxPaidHoursPerDay: p.maxPaidHoursPerDay ? String(p.maxPaidHoursPerDay) : "",
      paymentTermDays: String(zzpTermijn(c)),
      bill_companyName: c.companyName ?? "",
      bill_kvkNumber: c.kvkNumber ?? "",
      bill_vatNumber: c.vatNumber ?? "",
      bill_iban: c.iban ?? "",
      bill_phone: c.phone ?? "",
      bill_email: c.email ?? "",
      bill_address: c.address ?? "",
      bill_postalCode: c.postalCode ?? "",
      bill_city: c.city ?? "",
      bill_dateOfBirth: datum(c.dateOfBirth),
      bill_nationality: c.nationality ?? "",
      bill_bsn: c.bsn ?? "",
    },
    vinkjes: {
      vatReverseCharge: p.vatReverseCharge,
      salesVatReverseCharge: p.salesVatReverseCharge,
      hoursViaPortal: p.hoursViaPortal,
      noReminder: p.noReminder,
      alwaysReview: p.alwaysReview,
    },
    stand: afspraakStand({ ...p, heeftKlant: Boolean(p.clientId) }, c),
    contract: contract
      ? {
          nummer: contract.number,
          getekend: contract.status === "SIGNED",
          termijn: contract.paymentTermDays,
          regels: (
            [
              ["Dagtarief", contract.rateDay],
              ["Overuren", contract.rateOvertime],
              ["Zaterdag", contract.rateSaturday],
              ["Zondag", contract.rateSunday],
              ["Offshore", contract.rateOffshore],
              ["Ploegendienst", contract.rateShift],
              ["Kilometers", contract.kmRate],
            ] as [string, string | null][]
          ).flatMap(([label, w]): [string, string][] => (w?.trim() ? [[label, w.trim()]] : [])),
        }
      : null,
    concepten: concepten.map((f) => ({ id: f.id, nummer: f.number })),
    versie: `${p.updatedAt.getTime()}-${c.updatedAt.getTime()}`,
  };
}

/** Voorbeeldpersoon voor Testmodus; opslaan staat daar uit. */
export function testDossier(placementId: string): AfspraakDossier | null {
  const k = TEST_AFSPRAKEN.find((x) => x.placementId === placementId);
  if (!k) return null;
  const { iban, kvkNumber, vatNumber, companyName } = k.persoon;
  return {
    id: k.placementId,
    consultantId: "test",
    naam: k.naam,
    status: "ACTIVE",
    soort: k.isZZP ? "ZZP" : "LOONDIENST",
    clientId: "test-klant",
    klanten: [{ id: "test-klant", naam: k.klantNaam, ritme: cadansLabel(k.cadans), termijn: k.klant.paymentTermDays, mail: k.klant.invoiceEmail }],
    geld: geldVan(k.plaatsing),
    velden: {
      title: k.functie,
      workLocation: k.plaatsing.workLocation ?? "",
      startDate: k.plaatsing.startDate ? ymd(k.plaatsing.startDate) : "2027-01-04",
      paymentTermDays: String(ZZP_PAYMENT_TERM_DAYS),
      bill_companyName: companyName ?? "",
      bill_kvkNumber: kvkNumber ?? "",
      bill_vatNumber: vatNumber ?? "",
      bill_iban: iban ?? "",
    },
    vinkjes: { vatReverseCharge: Boolean(k.plaatsing.vatReverseCharge), salesVatReverseCharge: Boolean(k.plaatsing.salesVatReverseCharge) },
    stand: { blokkeert: [], letOp: iban ? [] : ["IBAN"] },
    contract: null,
    concepten: [],
    versie: "test",
  };
}
