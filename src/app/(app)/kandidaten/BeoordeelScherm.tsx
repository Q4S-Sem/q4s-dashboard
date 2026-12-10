import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { herkomst } from "@/lib/eu-herkomst";
import { candidatePhotoSrc } from "@/lib/people";
import {
  opWachttijd, mapVan,
  type BeoordeelRij, type BeoordeelSpoor, type VoorzetBron,
} from "@/lib/beoordelen";
import { dubbelen } from "@/lib/beoordelen-dubbel";
import { Beoordelen } from "./Beoordelen";

// ---------------------------------------------------------------------------
// De gegevens achter het scherm BEOORDELEN. Eén plek, zodat /kandidaten (en
// /vast, hetzelfde scherm met de chip Vast) niet uit elkaar gaan lopen.
//
// Wat er binnenkomt: iedereen die nog op een oordeel wacht (ONBEKEND) en wie
// als twijfel is geparkeerd (REDELIJK). Het EU-filter is al over de lijst heen:
// buiten de EU/EER gaat naar de eigen map, onbekende herkomst blijft in de
// wachtrij (met een grijs label). Niets wordt gewist.
// ---------------------------------------------------------------------------

/** De beoordelingen die nog werk zijn; "goed" staat in de talentpool. */
const WACHT = ["ONBEKEND", "REDELIJK"];

/**
 * Hoeveel vacaturetekst de voorzet meeneemt. De kernvelden (titel, eisen,
 * samenvatting) gaan er helemaal in; van de rauwe tekst het begin — genoeg om
 * te zien of het vakgebied past, en het scheelt een halve pagina per vacature
 * in wat het scherm meekrijgt.
 */
const VACATURE_TEKST = 1000;
/** En hoeveel open vacatures we tegen een cv leggen (nieuwste eerst). */
const VACATURES_MAX = 40;

export async function BeoordeelScherm({
  spoor,
  sp,
}: {
  spoor: BeoordeelSpoor;
  sp: { map?: string; q?: string };
}) {
  const nu = new Date();
  const where: Prisma.CandidateWhereInput = {
    rating: { in: WACHT },
    ...(spoor === "ALLES" ? {} : { spoor }),
  };

  const [kandidaten, bekend, vacatures] = await Promise.all([
    db.candidate.findMany({
      where,
      select: {
        id: true, firstName: true, lastName: true, photoFileName: true, headline: true,
        discipline: true, location: true, phone: true, email: true, source: true, rating: true,
        availability: true, availableFrom: true, experienceSummary: true, spoor: true,
        cvFileName: true, cvOriginalName: true, cvMimeType: true, createdAt: true,
        // De laatste sollicitatie bepaalt hoe hij binnenkwam ("Cv ingestuurd"
        // of "Sollicitatie: Lasser").
        applications: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { vacancy: { select: { title: true } } },
        },
      },
    }),
    // Alle bekende contactgegevens, voor de dubbel-melding. Alleen lezen.
    db.candidate.findMany({
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, createdAt: true },
    }),
    db.vacancy.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: VACATURES_MAX,
      select: {
        id: true, title: true, discipline: true, location: true, requirements: true,
        summary: true, rawText: true, companyName: true,
        client: { select: { companyName: true } },
      },
    }),
  ]);

  // Wie staat al op een open pipeline-kaart? Eén query voor de hele lijst.
  const inPipeline = new Set(
    (
      await db.deal.findMany({
        where: { status: "OPEN", candidateId: { in: kandidaten.map((c) => c.id) } },
        select: { candidateId: true },
      })
    ).map((d) => d.candidateId),
  );

  const rijen: BeoordeelRij[] = kandidaten
    .map((c) => ({
      id: c.id,
      naam: `${c.firstName} ${c.lastName}`.trim(),
      voornaam: c.firstName,
      foto: candidatePhotoSrc(c),
      headline: c.headline,
      discipline: c.discipline,
      locatie: c.location,
      telefoon: c.phone,
      email: c.email,
      bron: c.source,
      rating: c.rating,
      herkomst: herkomst(c),
      beschikbaarheid: c.availability,
      beschikbaarVanaf: c.availableFrom?.toISOString() ?? null,
      soort: (c.applications.length > 0 ? "sollicitatie" : "cv") as BeoordeelRij["soort"],
      vacature: c.applications[0]?.vacancy?.title ?? null,
      inPipeline: inPipeline.has(c.id),
      cv: c.cvFileName ? { naam: c.cvOriginalName ?? "cv", mime: c.cvMimeType } : null,
      ervaring: c.experienceSummary,
      binnen: c.createdAt.toISOString(),
      spoor: c.spoor,
    }))
    .sort(opWachttijd);

  const bron: VoorzetBron[] = vacatures.map((v) => ({
    id: v.id,
    title: v.title,
    discipline: v.discipline,
    location: v.location,
    requirements: v.requirements,
    summary: v.summary,
    rawText: v.rawText.slice(0, VACATURE_TEKST),
    bedrijf: v.client?.companyName ?? (v.companyName?.trim() || null),
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <Beoordelen
        rijen={rijen}
        dubbel={dubbelen(
          rijen,
          bekend.map((c) => ({
            id: c.id,
            naam: `${c.firstName} ${c.lastName}`.trim(),
            email: c.email,
            phone: c.phone,
            binnen: c.createdAt.toISOString(),
          })),
        )}
        vacatures={bron}
        nu={nu.toISOString()}
        spoor={spoor}
        beginMap={mapVan(sp.map)}
        beginZoek={sp.q?.trim() ?? ""}
      />
    </div>
  );
}
