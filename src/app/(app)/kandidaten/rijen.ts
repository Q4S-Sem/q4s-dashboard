import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { afgelopen24Uur } from "@/lib/vandaag";
import { herkomst } from "@/lib/eu-herkomst";
import { candidatePhotoSrc } from "@/lib/people";
import type { KandidaatLijstRij } from "@/lib/kandidaten-lijst";
import type { PipelineClient, PipelineVacancy } from "./PipelineButton";

/**
 * De rijen voor élke kandidatenlijst in de v2-stijl (talentpool per spoor én
 * het beschikbaarheidsscherm), plus de klanten/vacatures die de pipeline-knop
 * nodig heeft. Eén plek, zodat de schermen niet uit elkaar gaan lopen.
 */
export async function kandidaatLijstData(where: Prisma.CandidateWhereInput): Promise<{
  rijen: KandidaatLijstRij[];
  clients: PipelineClient[];
  vacancies: PipelineVacancy[];
}> {
  const vandaag = afgelopen24Uur();

  const [kandidaten, clients, openVacancies] = await Promise.all([
    db.candidate.findMany({
      where,
      select: {
        id: true, firstName: true, lastName: true, photoFileName: true, headline: true,
        discipline: true, location: true, phone: true, email: true, linkedinUrl: true,
        rating: true, availability: true, availableFrom: true, interviewStatus: true,
        source: true, cvFileName: true, createdAt: true,
        _count: { select: { applications: true } },
        candidatePlacements: { select: { company: true }, orderBy: { startDate: "desc" } },
      },
    }),
    db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
    db.vacancy.findMany({
      where: { status: { not: "CONCEPT" } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, title: true, companyName: true },
    }),
  ]);

  // Wie staat al in een open deal? Eén query voor de hele lijst.
  const deals = await db.deal.findMany({
    where: { status: "OPEN", candidateId: { in: kandidaten.map((c) => c.id) } },
    select: { candidateId: true },
  });
  const inPipeline = new Set(deals.map((d) => d.candidateId));

  return {
    rijen: kandidaten.map((c) => ({
      id: c.id,
      naam: `${c.firstName} ${c.lastName}`.trim(),
      foto: candidatePhotoSrc(c),
      headline: c.headline,
      discipline: c.discipline,
      locatie: c.location,
      telefoon: c.phone,
      email: c.email,
      linkedin: c.linkedinUrl,
      rating: c.rating,
      availability: c.availability,
      availableFrom: c.availableFrom?.toISOString() ?? null,
      interviewStatus: c.interviewStatus,
      bron: c.source,
      herkomst: herkomst(c),
      cv: Boolean(c.cvFileName),
      sollicitaties: c._count.applications,
      eerderBij: [...new Set(c.candidatePlacements.map((p) => p.company).filter(Boolean))],
      inPipeline: inPipeline.has(c.id),
      aangemaakt: c.createdAt.toISOString(),
      nieuw: c.createdAt >= vandaag,
    })),
    clients: clients.map((k) => ({ id: k.id, name: k.companyName })),
    vacancies: openVacancies.map((v) => ({ id: v.id, title: v.title, company: v.companyName })),
  };
}
