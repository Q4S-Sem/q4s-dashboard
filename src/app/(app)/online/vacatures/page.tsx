import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/empty-state";
import { Briefcase } from "lucide-react";
import type { VacatureRij } from "@/lib/vacatures-lijst";
import { VacaturesLijst } from "./VacaturesLijst";

// ---------------------------------------------------------------------------
// ONLINE → VACATURES: de vacaturelijst van de werkplek. Hier stonden er twee
// (de werving onder /crm/vacatures en de website-vacatures onder /vacatures);
// dit is er één in de nieuwe stijl, met de weergaven van beide:
// Openstaand · In pipeline · Concept · Gereed · Online.
//
// Welke vacatures hier staan (zelfde regel als het overzicht, zie ../page.tsx):
//  1. de vacature-deals met status OPEN — zonder kandidaat = openstaand, met
//     kandidaat = in de pipeline — plus hun website-vacature (`Deal.vacancyId`);
//  2. website-vacatures zonder zo'n deal: zelf geplakt, geïmporteerd of uit de
//     vacaturehub opgepakt. De rúwe MSP-instroom (nog CONCEPT uit een VMS)
//     hoort in de vacaturehub en blijft hier buiten.
// ---------------------------------------------------------------------------

export const metadata = { title: "Vacatures" };
export const dynamic = "force-dynamic";

/** De drie secties die een vacaturepagina op q4s.nl nodig heeft. */
const WEBSITE_SECTIES = ["summary", "responsibilities", "requirements"] as const;

/** Wat we van een website-vacature nodig hebben voor de kolommen Website/Tekst. */
const VACATURE_SELECT = {
  id: true,
  title: true,
  discipline: true,
  location: true,
  companyName: true,
  slug: true,
  status: true,
  views: true,
  summary: true,
  responsibilities: true,
  requirements: true,
  updatedAt: true,
  client: { select: { id: true, companyName: true } },
  vmsConnector: { select: { name: true } },
  _count: { select: { applications: true } },
} as const;

type VacatureUitDb = {
  id: string;
  discipline: string | null;
  location: string | null;
  companyName: string | null;
  slug: string;
  status: string;
  views: number;
  summary: string | null;
  responsibilities: string | null;
  requirements: string | null;
  updatedAt: Date;
  client: { id: string; companyName: string } | null;
  vmsConnector: { name: string } | null;
  _count: { applications: number };
};

/** Hoeveel van de drie website-secties gevuld zijn. */
function gevuld(v: Pick<VacatureUitDb, (typeof WEBSITE_SECTIES)[number]> | null): number {
  if (!v) return 0;
  return WEBSITE_SECTIES.filter((f) => (v[f] ?? "").trim().length > 0).length;
}

/** De velden die alleen van de website-vacature komen. */
function vanVacature(v: VacatureUitDb | null) {
  return {
    vacatureId: v?.id ?? null,
    tekstGevuld: gevuld(v),
    websiteStatus: v?.status ?? null,
    bekeken: v?.views ?? 0,
    sollicitaties: v?._count.applications ?? 0,
  };
}

/** De bron alleen tonen als die iets toevoegt naast de opdrachtgever. */
function bronVan(bron: string | null | undefined, opdrachtgever: string | null): string | null {
  if (!bron) return null;
  return (opdrachtgever ?? "").toLowerCase().includes(bron.toLowerCase()) ? null : bron;
}

export default async function OnlineVacaturesPage() {
  const deals = await db.deal.findMany({
    where: { status: "OPEN" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      company: true,
      discipline: true,
      location: true,
      positions: true,
      candidateId: true,
      expectedCloseDate: true,
      updatedAt: true,
      client: { select: { id: true, companyName: true } },
      stage: { select: { name: true } },
      vacancy: { select: VACATURE_SELECT },
    },
  });

  // Kandidaatnamen bij de gevulde vacatures (Deal.candidateId heeft geen relatie).
  const kandidaatIds = [...new Set(deals.map((d) => d.candidateId).filter((x): x is string => Boolean(x)))];
  const kandidaten = kandidaatIds.length
    ? await db.candidate.findMany({
        where: { id: { in: kandidaatIds } },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const naamVan = new Map(kandidaten.map((c) => [c.id, `${c.firstName} ${c.lastName ?? ""}`.trim()]));

  const alGezien = deals.map((d) => d.vacancy?.id).filter((x): x is string => Boolean(x));
  const losseVacatures = await db.vacancy.findMany({
    where: {
      ...(alGezien.length > 0 ? { id: { notIn: alGezien } } : {}),
      OR: [{ status: { not: "CONCEPT" } }, { source: { not: "VMS" } }],
    },
    orderBy: { updatedAt: "desc" },
    select: VACATURE_SELECT,
  });

  const rijen: VacatureRij[] = [
    ...deals.map((d): VacatureRij => {
      const v = d.vacancy;
      const opdrachtgever = d.client?.companyName ?? (d.company.trim() || null);
      return {
        id: d.id,
        dealId: d.id,
        functie: d.title,
        // De deal is leidend; de website-vacature vult aan waar de deal niets
        // heeft (bv. een plaats die uit de MSP-tekst kwam).
        discipline: d.discipline ?? v?.discipline ?? null,
        opdrachtgever,
        klantId: d.client?.id ?? null,
        plaats: d.location ?? v?.location ?? null,
        posities: d.positions,
        kandidaat: d.candidateId ? (naamVan.get(d.candidateId) ?? "Kandidaat gekoppeld") : null,
        fase: d.stage.name,
        start: d.expectedCloseDate?.toISOString() ?? null,
        bron: bronVan(v?.vmsConnector?.name, opdrachtgever),
        ...vanVacature(v),
        bijgewerkt: (v && v.updatedAt > d.updatedAt ? v.updatedAt : d.updatedAt).toISOString(),
      };
    }),
    ...losseVacatures.map((v): VacatureRij => {
      const opdrachtgever = v.client?.companyName ?? (v.companyName?.trim() || null);
      return {
        id: v.id,
        dealId: null,
        functie: v.title,
        discipline: v.discipline,
        opdrachtgever,
        klantId: v.client?.id ?? null,
        plaats: v.location,
        posities: 1,
        kandidaat: null,
        fase: null,
        start: null,
        bron: bronVan(v.vmsConnector?.name, opdrachtgever),
        ...vanVacature(v),
        bijgewerkt: v.updatedAt.toISOString(),
      };
    }),
  ];

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title="Nog geen vacatures"
            description="Leg een vacature vast; daarna loopt hij hier langs tekst, website en social."
          />
        </div>
      ) : (
        <VacaturesLijst rijen={rijen} />
      )}
    </div>
  );
}
