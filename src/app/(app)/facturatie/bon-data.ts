import { db } from "@/lib/db";
import type { BonLijstRij } from "@/lib/facturatie-lijsten";

/** De laatste bonnen; meer dan dit kijkt niemand in één lijst na. */
const MAX_RIJEN = 400;

/** `consultantId` = aan wie hij nu hangt, zodat de kiezer op de juiste naam opent. */
export type Rij = BonLijstRij & { mimeType: string | null; consultantId: string | null };

export async function echteBonnetjes(): Promise<Rij[]> {
  const bonnen = await db.expense.findMany({
    orderBy: { createdAt: "desc" },
    take: MAX_RIJEN,
    select: {
      id: true,
      vendor: true,
      description: true,
      category: true,
      date: true,
      amount: true,
      vatAmount: true,
      vatDeductible: true,
      rebill: true,
      invoiceLineId: true,
      status: true,
      forQ4S: true,
      fileName: true,
      mimeType: true,
      consultantId: true,
      consultant: {
        select: {
          firstName: true,
          lastName: true,
          placements: {
            where: { status: "ACTIVE" },
            orderBy: { startDate: "desc" },
            take: 1,
            select: { client: { select: { companyName: true } }, title: true },
          },
        },
      },
    },
  });

  return bonnen.map((b): Rij => {
    const plaatsing = b.consultant?.placements[0];
    return {
      id: b.id,
      leverancier: b.vendor?.trim() || "Onbekende leverancier",
      omschrijving: b.description?.trim() || null,
      categorie: b.category,
      naam: b.consultant ? `${b.consultant.firstName} ${b.consultant.lastName}`.trim() : null,
      plaatsingLabel: plaatsing ? [plaatsing.client?.companyName, plaatsing.title].filter(Boolean).join(" · ") : null,
      datum: b.date,
      bedrag: b.amount,
      vatAmount: b.vatAmount,
      vatDeductible: b.vatDeductible,
      doorbelasten: b.rebill,
      doorbelast: b.invoiceLineId !== null,
      status: b.status,
      voorQ4S: b.forQ4S,
      heeftBestand: Boolean(b.fileName),
      mimeType: b.mimeType,
      consultantId: b.consultantId,
    };
  });
}
