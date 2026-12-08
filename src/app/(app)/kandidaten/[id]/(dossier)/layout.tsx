import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Briefcase, CalendarDays, ClipboardList, ExternalLink, FileText, IdCard, LayoutGrid,
  Mail, MapPin, MessageSquare, MoreHorizontal, Pencil, Star, Users,
} from "lucide-react";
import { db } from "@/lib/db";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { PhoneButton } from "@/components/ui/phone-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { DossierTabs } from "@/components/dossier-tabs";
import { Pil, Eigenschap } from "@/components/ui/lijst";
import { CANDIDATE_SOURCES, DISCIPLINES, labelFor } from "@/lib/domain";
import { formatDate } from "@/lib/utils";
import { person } from "@/lib/people";
import { SPOOR, spoorVan } from "@/lib/spoor";
import { ratingPil, beschikbaarPil, interviewPil } from "@/lib/kandidaten-lijst";
import { deleteCandidate } from "../../actions";
import { PipelineButton } from "../../PipelineButton";
import { createDealFromCandidate } from "../../../crm/deals/actions";
import { getCandidate, getDossierCounts } from "./data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCandidate(id);
  return { title: c ? `${c.firstName} ${c.lastName}` : "Kandidaat" };
}

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/**
 * Het kandidaatdossier (v2): kop met contact- en pipeline-acties, de mapjes, en
 * rechts een vaste rail met contact (telefoon pas na een klik), beoordeling,
 * beschikbaarheid en het cv. Alleen de inhoud links wisselt per mapje;
 * `bewerken/` valt bewust buiten deze route-groep.
 */
export default async function KandidaatDossierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [candidate, counts, clients, vacancies] = await Promise.all([
    getCandidate(id),
    getDossierCounts(id),
    db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
    db.vacancy.findMany({
      where: { status: { not: "CONCEPT" } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, title: true, companyName: true },
    }),
  ]);
  if (!candidate) notFound();

  const naam = `${candidate.firstName} ${candidate.lastName}`.trim();
  const spoor = spoorVan(candidate.spoor);
  // Dezelfde pillen als in de lijst: één bron voor label en kleur.
  const beoordeling = ratingPil(candidate.rating);
  const beschikbaar = beschikbaarPil(candidate.availability);
  const interview = interviewPil(candidate.interviewStatus);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href={SPOOR[spoor].alle} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> {SPOOR[spoor].label}
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Avatar {...person(candidate)} size="lg" />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{naam}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  {candidate.headline && <span className="flex items-center gap-1.5"><Briefcase />{candidate.headline}</span>}
                  {candidate.discipline && (
                    <span className="flex items-center gap-1.5"><IdCard />{labelFor(DISCIPLINES, candidate.discipline)}</span>
                  )}
                  {candidate.location && <span className="flex items-center gap-1.5"><MapPin />{candidate.location}</span>}
                  <Pil toon={beoordeling.toon}>{beoordeling.label}</Pil>
                  <Pil toon={beschikbaar.toon}>{beschikbaar.label}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <PhoneButton phone={candidate.phone} name={naam} />
                {candidate.email && (
                  <a href={`mailto:${candidate.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Mail className="h-4 w-4" /> Mailen
                  </a>
                )}
                {/* Pipeline rechtsboven: de belangrijkste volgende stap. */}
                <PipelineButton
                  action={createDealFromCandidate}
                  candidateId={candidate.id}
                  candidateName={naam}
                  clients={clients.map((k) => ({ id: k.id, name: k.companyName }))}
                  vacancies={vacancies.map((v) => ({ id: v.id, title: v.title, company: v.companyName }))}
                />
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/kandidaten/${candidate.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Gegevens bewerken
                    </Link>
                    <ConfirmSubmit action={deleteCandidate} id={candidate.id} message={`Kandidaat "${naam}" verwijderen?`}>
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <div className="mt-4">
              <DossierTabs
                base={`/kandidaten/${candidate.id}`}
                label="Kandidaatdossier"
                tabs={[
                  { seg: "", label: "Overzicht", icon: <LayoutGrid className="h-4 w-4" /> },
                  { seg: "plaatsingen", label: "Plaatsingen", icon: <Briefcase className="h-4 w-4" />, count: counts.placements },
                  { seg: "sollicitaties", label: "Sollicitaties", icon: <ClipboardList className="h-4 w-4" />, count: counts.applications },
                  { seg: "cv", label: "CV", icon: <FileText className="h-4 w-4" /> },
                  { seg: "notities", label: "Notities", icon: <MessageSquare className="h-4 w-4" />, count: counts.notes },
                ]}
              />
            </div>
          </div>
          <div className="px-6 py-6 lg:px-7">{children}</div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>
              Contact
              <Link href={`/kandidaten/${candidate.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            {/* Telefoonnummer blijft achter een knop: persoonsgegeven. */}
            <div className="-mx-1.5 grid min-h-8 grid-cols-[118px_minmax(0,1fr)] items-center rounded-md px-1.5">
              <span className="flex items-center gap-2 text-[12.5px] text-ink-500">Telefoon</span>
              <span><PhoneButton phone={candidate.phone} name={naam} /></span>
            </div>
            <Eigenschap icoon={<Mail />} label="E-mail">
              {candidate.email ? (
                <a href={`mailto:${candidate.email}`} title={candidate.email} className="text-brand-700 hover:underline">{candidate.email}</a>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Plaats">{candidate.location}</Eigenschap>
            <Eigenschap icoon={<ExternalLink />} label="LinkedIn">
              {candidate.linkedinUrl ? (
                <a href={candidate.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                  Profiel
                </a>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<ClipboardList />} label="Bron">{labelFor(CANDIDATE_SOURCES, candidate.source)}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Toegevoegd">{formatDate(candidate.createdAt)}</Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>Beoordeling</h2>
            <Eigenschap icoon={<Star />} label="Oordeel">
              <Pil toon={beoordeling.toon}>{beoordeling.label}</Pil>
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Beschikbaar">
              <Pil toon={beschikbaar.toon}>{beschikbaar.label}</Pil>
            </Eigenschap>
            {candidate.availability === "BINNENKORT" && candidate.availableFrom && (
              <Eigenschap icoon={<CalendarDays />} label="Vanaf">{formatDate(candidate.availableFrom)}</Eigenschap>
            )}
            <Eigenschap icoon={<Users />} label="Interview">
              <Pil toon={interview.toon}>{interview.label}</Pil>
            </Eigenschap>
            {candidate.interviewDate && (
              <Eigenschap icoon={<CalendarDays />} label="Interviewdatum">{formatDate(candidate.interviewDate)}</Eigenschap>
            )}
            <Eigenschap icoon={<IdCard />} label="Spoor">{SPOOR[spoor].label}</Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>
              Cv
              <Link href={`/kandidaten/${candidate.id}/cv`} title="Naar het cv-mapje" className="ml-auto text-ink-400 hover:text-ink-900">
                <FileText className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<FileText />} label="Bestand">
              {candidate.cvFileName ? (
                <Link href={`/kandidaten/${candidate.id}/cv`} className="text-brand-700 hover:underline">
                  {candidate.cvOriginalName ?? "cv"}
                </Link>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<FileText />} label="Q4S-profiel">
              {candidate.cvProfile ? `bijgewerkt ${formatDate(candidate.cvProfile.updatedAt)}` : null}
            </Eigenschap>
            <Eigenschap icoon={<ClipboardList />} label="Sollicitaties">
              {counts.applications > 0 ? String(counts.applications) : null}
            </Eigenschap>
            <Eigenschap icoon={<Briefcase />} label="Plaatsingen">
              {counts.placements > 0 ? String(counts.placements) : null}
            </Eigenschap>
          </section>
        </aside>
      </div>
    </div>
  );
}
