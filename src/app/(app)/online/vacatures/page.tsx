import { db } from "@/lib/db";
import type { OnlineRij } from "@/lib/online-flow";
import { Werkbord } from "./Werkbord";

// ---------------------------------------------------------------------------
// ONLINE → VACATURES: het werkbord. Tekst schrijven → online zetten → LinkedIn → klaar.
// Vervangt de losse pagina's Overzicht, Vacatures, Teksten en Website.
//
// Welke vacatures hier staan:
//  1. de vacature-deals uit de werving (Deal met status OPEN en zonder kandidaat) met
//     hun website-vacature (`Deal.vacancyId`, zie src/lib/vacancy-mirror.ts);
//  2. website-vacatures zonder zo'n deal: zelf geplakt, geïmporteerd of uit de
//     vacaturehub opgepakt. De rúwe MSP-instroom (nog CONCEPT uit een VMS) blijft daar.
// ---------------------------------------------------------------------------

export const metadata = { title: "Vacatures" };
export const dynamic = "force-dynamic";
// De AI schrijft vanaf dit scherm teksten; dat duurt langer dan een gewone actie.
export const maxDuration = 60;

/** De drie secties die een vacaturepagina op q4s.nl nodig heeft. */
const WEBSITE_SECTIES = ["summary", "responsibilities", "requirements"] as const;

/** Wat we van een website-vacature nodig hebben. */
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
  linkedinPost: true,
  updatedAt: true,
  client: { select: { companyName: true } },
  socialPosts: { select: { platform: true, status: true } },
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
  linkedinPost: string | null;
  updatedAt: Date;
  client: { companyName: string } | null;
  socialPosts: { platform: string; status: string }[];
  _count: { applications: number };
};

/** Hoeveel van de drie website-secties gevuld zijn. */
function gevuld(v: Pick<VacatureUitDb, (typeof WEBSITE_SECTIES)[number]> | null): number {
  if (!v) return 0;
  return WEBSITE_SECTIES.filter((f) => (v[f] ?? "").trim().length > 0).length;
}

/** De stap-velden die alleen van de website-vacature komen. */
function vanVacature(v: VacatureUitDb | null) {
  return {
    vacatureId: v?.id ?? null,
    slug: v?.slug ?? null,
    tekstGevuld: gevuld(v),
    websiteStatus: v?.status ?? null,
    bekeken: v?.views ?? 0,
    sollicitaties: v?._count.applications ?? 0,
    linkedinTekst: Boolean(v?.linkedinPost?.trim()),
    posts: v?.socialPosts ?? [],
  };
}

export default async function VacaturesPage({ searchParams }: { searchParams: Promise<{ stap?: string; fout?: string }> }) {
  const sp = await searchParams;

  const deals = await db.deal.findMany({
    where: { status: "OPEN", candidateId: null },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      company: true,
      discipline: true,
      location: true,
      positions: true,
      expectedCloseDate: true,
      updatedAt: true,
      client: { select: { companyName: true } },
      vacancy: { select: VACATURE_SELECT },
    },
  });

  const inPipeline = await db.deal.count({ where: { status: "OPEN", candidateId: { not: null } } });

  const alGezien = deals.map((d) => d.vacancy?.id).filter((x): x is string => Boolean(x));
  const losseVacatures = await db.vacancy.findMany({
    where: {
      // De vacatures die al bij een deal hierboven horen, niet dubbel.
      ...(alGezien.length > 0 ? { id: { notIn: alGezien } } : {}),
      // Al uitgewerkt of online? Dan hoort hij in de flow. Nog onbewerkte
      // instroom van een VMS/MSP blijft in de vacaturehub.
      OR: [{ status: { not: "CONCEPT" } }, { source: { not: "VMS" } }],
    },
    orderBy: { updatedAt: "desc" },
    select: VACATURE_SELECT,
  });

  const rijen: OnlineRij[] = [
    ...deals.map((d): OnlineRij => {
      const v = d.vacancy;
      // De vacature-deal is leidend voor de gegevens; de website-vacature vult
      // aan waar de deal niets heeft (bv. een plaats uit de MSP-tekst).
      return {
        id: `d:${d.id}`,
        functie: d.title,
        discipline: d.discipline ?? v?.discipline ?? null,
        opdrachtgever: d.client?.companyName ?? (d.company.trim() || null),
        plaats: d.location ?? v?.location ?? null,
        posities: d.positions,
        dealId: d.id,
        start: d.expectedCloseDate?.toISOString() ?? null,
        ...vanVacature(v),
        bijgewerkt: (v && v.updatedAt > d.updatedAt ? v.updatedAt : d.updatedAt).toISOString(),
      };
    }),
    ...losseVacatures.map((v): OnlineRij => ({
      id: `v:${v.id}`,
      functie: v.title,
      discipline: v.discipline,
      opdrachtgever: v.client?.companyName ?? (v.companyName?.trim() || null),
      plaats: v.location,
      posities: 1,
      dealId: null,
      start: null,
      ...vanVacature(v),
      bijgewerkt: v.updatedAt.toISOString(),
    })),
  ];

  return <Werkbord rijen={rijen} inPipeline={inPipeline} begin={sp.stap} fout={sp.fout} />;
}
