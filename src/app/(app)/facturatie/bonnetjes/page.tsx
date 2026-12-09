import { Upload } from "lucide-react";
import { db } from "@/lib/db";
import type { BonLijstRij } from "@/lib/facturatie-lijsten";
import { testBonnetjes } from "@/lib/facturatie-testdata";
import { BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";
import { BonnetjesTable, type BonRegel } from "./BonnetjesTable";

// ---------------------------------------------------------------------------
// FACTURATIE · BONNETJES (/facturatie/bonnetjes) — de declaraties die binnen-
// komen, los van de facturen. Van wie is de bon, bij welke plaatsing hoort hij,
// en gaat hij door naar de klant?
//
// Inlezen en toewijzen SCHRIJVEN → `NogNiet` in v2. Bewerken gaat via de
// bestaande declaratiepagina (/facturatie/inkoop/declaraties/[id]).
// ---------------------------------------------------------------------------

export const metadata = { title: "Bonnetjes" };
export const dynamic = "force-dynamic";

/** De laatste bonnen; meer dan dit kijkt niemand in één lijst na. */
const MAX_RIJEN = 400;

type Rij = BonLijstRij & { mimeType: string | null };

async function echteBonnetjes(): Promise<Rij[]> {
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
      rebill: true,
      invoiceLineId: true,
      status: true,
      forQ4S: true,
      fileName: true,
      mimeType: true,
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
      doorbelasten: b.rebill,
      doorbelast: b.invoiceLineId !== null,
      status: b.status,
      voorQ4S: b.forQ4S,
      heeftBestand: Boolean(b.fileName),
      mimeType: b.mimeType,
    };
  });
}

export default async function BonnetjesPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";

  const bonnen: Rij[] = echt
    ? await echteBonnetjes()
    : testBonnetjes(new Date()).map((b) => ({ ...b, mimeType: null }));

  const regels: BonRegel[] = bonnen.map(({ mimeType, ...b }) => ({
    ...b,
    docHref: echt && b.heeftBestand ? `/api/declaraties/${b.id}` : null,
    afbeelding: (mimeType ?? "").startsWith("image/"),
    detailHref: echt ? `/facturatie/inkoop/declaraties/${b.id}` : null,
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <BonnetjesTable
        rijen={regels}
        echt={echt}
        acties={
          <>
            <NogNiet title="Bonnen inlezen kan bij livegang; v2 slaat niets op.">
              <Upload className="h-3.5 w-3.5" /> Bonnen inlezen
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/bonnetjes" echt={echt} />
          </>
        }
        balk={!echt ? <TestmodusBalk /> : null}
      />
    </div>
  );
}
