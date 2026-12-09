import { db } from "@/lib/db";
import {
  afspraakSoort,
  ontbrekendeAfspraken,
  type AfspraakBron,
  type AfspraakPersoon,
} from "@/lib/afspraken-overzicht";
import { cadansVanKlant } from "@/lib/facturatie-flow";
import { cadansLabel } from "@/lib/inleverritme";
import type { TestUrenstaat } from "@/lib/facturatie-testdata";
import { formatWeekLabel } from "@/lib/utils";

// ---------------------------------------------------------------------------
// De ECHTE gegevens achter Afspraken: de personenlijst (/facturatie/afspraken)
// en het dossier van één persoon (/facturatie/afspraken/[placementId]).
//
// Alleen ophalen en platslaan. Wat een afspraak IS, hoe hij heet en wat er
// ontbreekt, staat in de pure laag: src/lib/afspraken-overzicht.ts.
// ---------------------------------------------------------------------------

/** Alle actieve plaatsingen als personenlijst. */
export async function echtePersonen(): Promise<AfspraakPersoon[]> {
  const plaatsingen = await db.placement.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ consultant: { lastName: "asc" } }, { startDate: "desc" }],
    select: {
      id: true,
      title: true,
      costRate: true,
      chargeRate: true,
      rateUnit: true,
      startDate: true,
      clientId: true,
      client: { select: { companyName: true, billingCycle: true } },
      consultant: {
        select: {
          firstName: true,
          lastName: true,
          employmentType: true,
          iban: true,
          kvkNumber: true,
          // Een contract mag aan de plaatsing óf aan de persoon hangen.
          contracts: { take: 1, select: { id: true } },
        },
      },
      contracts: { orderBy: { updatedAt: "desc" }, take: 1, select: { paymentTermDays: true } },
    },
  });

  return plaatsingen.map((p): AfspraakPersoon => {
    const soort = afspraakSoort(p.consultant.employmentType);
    return {
      id: p.id,
      naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
      functie: p.title,
      klantNaam: p.client?.companyName ?? null,
      soort,
      costRate: p.costRate,
      chargeRate: p.chargeRate,
      rateUnit: p.rateUnit,
      betaaltermijn: p.contracts[0]?.paymentTermDays ?? null,
      inleverritme: cadansLabel(cadansVanKlant(p.client?.billingCycle, p.startDate)),
      ontbreekt: ontbrekendeAfspraken({
        soort,
        costRate: p.costRate,
        chargeRate: p.chargeRate,
        hasClient: p.clientId !== null,
        iban: p.consultant.iban,
        kvkNumber: p.consultant.kvkNumber,
        heeftContract: p.contracts.length > 0 || p.consultant.contracts.length > 0,
      }),
    };
  });
}

export type AfspraakDossier = {
  naam: string;
  functie: string;
  klantNaam: string | null;
  bron: AfspraakBron;
  /** De laatste week met uren, als rekenvoorbeeld; null = nog niets ingeleverd. */
  laatsteWeek: TestUrenstaat | null;
  /** Links naar de bestaande schermen; null bestaat hier niet (echte bron). */
  tarievenHref: string;
  contractenHref: string;
};

/** Alles voor het dossier van één plaatsing; null als die niet bestaat. */
export async function echtDossier(placementId: string): Promise<AfspraakDossier | null> {
  const p = await db.placement.findUnique({
    where: { id: placementId },
    include: {
      consultant: {
        select: {
          firstName: true,
          lastName: true,
          employmentType: true,
          iban: true,
          kvkNumber: true,
          vatNumber: true,
          companyName: true,
        },
      },
      client: { select: { companyName: true, billingCycle: true, paymentTermDays: true, invoiceEmail: true } },
      contracts: { orderBy: { updatedAt: "desc" }, take: 1 },
    },
  });
  if (!p) return null;

  const laatste = await db.timesheet.findFirst({
    where: { placementId: p.id, status: { not: "DRAFT" } },
    orderBy: { weekStart: "desc" },
    select: {
      weekStart: true,
      overtimeHours: true,
      kilometers: true,
      entries: { select: { date: true, hours: true } },
    },
  });
  const c = p.contracts[0] ?? null;

  return {
    naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
    functie: p.title,
    klantNaam: p.client?.companyName ?? null,
    bron: {
      plaatsing: p,
      soort: afspraakSoort(p.consultant.employmentType),
      klantNaam: p.client?.companyName ?? null,
      billingCycle: p.client?.billingCycle ?? null,
      klantTermijn: p.client?.paymentTermDays ?? null,
      klantFactuurmail: p.client?.invoiceEmail ?? null,
      cadans: cadansVanKlant(p.client?.billingCycle, p.startDate),
      iban: p.consultant.iban,
      kvkNumber: p.consultant.kvkNumber,
      vatNumber: p.consultant.vatNumber,
      companyName: p.consultant.companyName,
      contract: c
        ? {
            number: c.number,
            status: c.status,
            noticePeriod: c.noticePeriod,
            insuranceCover: c.insuranceCover,
            paymentTermDays: c.paymentTermDays,
            vatReverseCharge: c.vatReverseCharge,
            invoiceEmail: c.invoiceEmail,
            signDate: c.signDate,
            rateDay: c.rateDay,
            rateOvertime: c.rateOvertime,
            rateSaturday: c.rateSaturday,
            rateSunday: c.rateSunday,
            rateOffshore: c.rateOffshore,
            rateShift: c.rateShift,
            kmRate: c.kmRate,
          }
        : null,
    },
    laatsteWeek:
      laatste && laatste.entries.length > 0
        ? {
            weekLabel: formatWeekLabel(laatste.weekStart).toLowerCase(),
            entries: laatste.entries,
            overtimeHours: laatste.overtimeHours,
            kilometers: laatste.kilometers,
          }
        : null,
    tarievenHref: `/plaatsingen/${p.id}/tarieven`,
    contractenHref: `/plaatsingen/${p.id}/contracten`,
  };
}
