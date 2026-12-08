import Link from "next/link";
import { Users, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { afgelopen24Uur } from "@/lib/vandaag";
import { herkomst } from "@/lib/eu-herkomst";
import { candidatePhotoSrc } from "@/lib/people";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { SPOOR, type Spoor } from "@/lib/spoor";
import { weergaveVan, type KandidaatLijstRij } from "@/lib/kandidaten-lijst";
import { WervingFlow } from "./WervingFlow";
import { KandidatenTable } from "./KandidatenTable";

export type SP = {
  q?: string;
  discipline?: string;
  rating?: string;
  availability?: string;
  map?: string;
  error?: string;
};

/**
 * De talentpool van één spoor (Projecten of WNS+Deta vast): de hele lijst in de
 * v2-stijl. De oude mappen zijn weergaven geworden; de filters uit de URL
 * (?map=, ?q=, ?discipline=) blijven werken als beginstand, zodat de links uit
 * de werving-flow en oude bookmarks blijven kloppen.
 */
export async function AlleKandidaten({ sp, spoor }: { sp: SP; spoor: Spoor }) {
  const pad = SPOOR[spoor];
  const vandaag = afgelopen24Uur();

  const [kandidaten, clients, openVacancies] = await Promise.all([
    db.candidate.findMany({
      where: { spoor },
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

  const rijen: KandidaatLijstRij[] = kandidaten.map((c) => ({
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
  }));

  // Beginstand uit de URL: de werving-flow linkt naar ?map=beoordelen.
  const weergave = weergaveVan(sp.map);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {sp.error === "in-use" && (
        <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze kandidaat kan niet verwijderd worden zolang er sollicitaties aan gekoppeld zijn.
        </p>
      )}
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Nog geen kandidaten"
            description="Voeg je eerste kandidaat toe om de talentpool op te bouwen."
            action={
              <Link href={`/kandidaten/nieuw?spoor=${spoor}`} className={buttonVariants()}>
                <Plus className="h-4 w-4" /> Nieuwe kandidaat
              </Link>
            }
          />
        </div>
      ) : (
        <KandidatenTable
          kandidaten={rijen}
          titel={pad.label}
          nieuwHref={`/kandidaten/nieuw?spoor=${spoor}`}
          beginWeergave={weergave}
          beginZoek={sp.q?.trim() ?? ""}
          beginDiscipline={sp.discipline ?? ""}
          clients={clients.map((k) => ({ id: k.id, name: k.companyName }))}
          vacancies={openVacancies.map((v) => ({ id: v.id, title: v.title, company: v.companyName }))}
          flow={<WervingFlow spoor={spoor} actief={weergave === "beoordelen" ? "beoordelen" : "pool"} />}
        />
      )}
    </div>
  );
}
