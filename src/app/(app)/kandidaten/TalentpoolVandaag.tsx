import { db } from "@/lib/db";
import { afgelopen24Uur } from "@/lib/vandaag";
import { herkomst } from "@/lib/eu-herkomst";
import { candidatePhotoSrc } from "@/lib/people";
import { SPOOR, type Spoor } from "@/lib/spoor";
import type { BinnenRij } from "@/lib/binnen-lijst";
import { WervingFlow } from "./WervingFlow";
import { BinnenTable } from "./BinnenTable";

/**
 * Stap 1 van de werving: alleen wie de AFGELOPEN 24 UUR binnenkwam (cv
 * gestuurd / aangemeld) of solliciteerde — ook wat gisteravond laat kwam. De
 * hele pool staat op /kandidaten/alle. Eén regel per gebeurtenis: een nieuwe
 * kandidaat (met z'n eventuele sollicitatie erbij) of een sollicitatie van
 * iemand die we al kenden.
 */
export async function TalentpoolVandaag({ spoor }: { spoor: Spoor }) {
  const pad = SPOOR[spoor];
  const nu = new Date();
  const sinds = afgelopen24Uur();

  const [nieuw, sollicitaties] = await Promise.all([
    db.candidate.findMany({
      where: { createdAt: { gte: sinds }, spoor },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, firstName: true, lastName: true, photoFileName: true, headline: true,
        discipline: true, location: true, phone: true, email: true, source: true, rating: true,
        createdAt: true,
      },
    }),
    db.application.findMany({
      where: { createdAt: { gte: sinds }, candidate: { spoor } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, createdAt: true, vacancyId: true,
        vacancy: { select: { title: true } },
        candidate: {
          select: {
            id: true, firstName: true, lastName: true, photoFileName: true, headline: true,
            discipline: true, location: true, phone: true, email: true, source: true, rating: true,
          },
        },
      },
    }),
  ]);

  // Staat iemand al als lead op díe vacature in de pipeline? Eén query.
  const inPipeline = new Set(
    (
      await db.deal.findMany({
        where: { status: "OPEN", candidateId: { in: sollicitaties.map((a) => a.candidate.id) } },
        select: { candidateId: true, vacancyId: true },
      })
    ).map((d) => `${d.candidateId}:${d.vacancyId}`),
  );

  const nieuwIds = new Set(nieuw.map((c) => c.id));
  // De sollicitatie van een nieuwe kandidaat hoort bij diens eigen regel; alleen
  // sollicitaties van bekende kandidaten krijgen een eigen regel.
  const bijNieuwe = new Map(sollicitaties.filter((a) => nieuwIds.has(a.candidate.id)).map((a) => [a.candidate.id, a]));

  const rijen: BinnenRij[] = [
    ...nieuw.map((c) => {
      const sol = bijNieuwe.get(c.id);
      return {
        sleutel: c.id,
        kandidaatId: c.id,
        naam: `${c.firstName} ${c.lastName}`.trim(),
        foto: candidatePhotoSrc(c),
        headline: c.headline,
        discipline: c.discipline,
        locatie: c.location,
        telefoon: c.phone,
        email: c.email,
        bron: c.source,
        rating: c.rating,
        buitenEu: herkomst(c) === "BUITEN_EU",
        soort: sol ? ("sollicitatie" as const) : ("cv" as const),
        vacature: sol?.vacancy?.title ?? null,
        wanneer: c.createdAt.toISOString(),
        applicationId: sol?.vacancyId ? sol.id : null,
        inPipeline: Boolean(sol && inPipeline.has(`${c.id}:${sol.vacancyId}`)),
      };
    }),
    ...sollicitaties
      .filter((a) => !nieuwIds.has(a.candidate.id))
      .map((a) => ({
        sleutel: a.id,
        kandidaatId: a.candidate.id,
        naam: `${a.candidate.firstName} ${a.candidate.lastName}`.trim(),
        foto: candidatePhotoSrc(a.candidate),
        headline: a.candidate.headline,
        discipline: a.candidate.discipline,
        locatie: a.candidate.location,
        telefoon: a.candidate.phone,
        email: a.candidate.email,
        // Een bekende kandidaat beoordeel je in z'n dossier, niet opnieuw in de inbox.
        bron: null,
        rating: null,
        buitenEu: herkomst(a.candidate) === "BUITEN_EU",
        soort: "opnieuw" as const,
        vacature: a.vacancy?.title ?? null,
        wanneer: a.createdAt.toISOString(),
        applicationId: a.vacancyId ? a.id : null,
        inPipeline: inPipeline.has(`${a.candidate.id}:${a.vacancyId}`),
      })),
  ];

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <BinnenTable
        rijen={rijen}
        titel={pad.label}
        nieuwHref={`/kandidaten/nieuw?spoor=${spoor}`}
        alleHref={pad.alle}
        terug={pad.basis}
        nu={nu.toISOString()}
        flow={<WervingFlow spoor={spoor} actief="binnen" />}
      />
    </div>
  );
}
