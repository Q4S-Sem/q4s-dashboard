import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, ClipboardList, FileDown, FileText, MessageSquare, Star } from "lucide-react";
import { buttonVariants, segmentVariants } from "@/components/ui/button";
import { CvPreviewButton } from "@/components/cv-preview-button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Kpi, KpiStrook, Pil, Sectie, Tijdlijn, type TijdlijnItem } from "@/components/ui/lijst";
import { APPLICATION_STATUSES, labelFor } from "@/lib/domain";
import { formatDate } from "@/lib/utils";
import { SPOOR, spoorVan } from "@/lib/spoor";
import { ratingPil, beschikbaarPil, interviewPil } from "@/lib/kandidaten-lijst";
import { RatingSelect } from "../../RatingSelect";
import { AvailabilitySelect } from "../../AvailabilitySelect";
import { InterviewSelect } from "../../InterviewSelect";
import { ExperienceView } from "../../ExperienceView";
import { saveCandidateInterviewDetails, laadCvIn, setCandidateSpoor } from "../../actions";
import { getCandidate } from "./data";

// CV inladen (AI-uitlezing, evt. tweede lezing met het sterke model) mag even duren.
export const maxDuration = 60;

/** Foutmelding die via ?error=... terugkomt van een server-action. */
function Fout({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{children}</p>;
}

/** Formatteer een datum als "YYYY-MM-DD" voor een <input type="date">. */
function toDateInputValue(d: Date | null): string {
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function KandidaatOverzichtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; cv?: string; reden?: string }>;
}) {
  const { id } = await params;
  const { error, cv, reden } = await searchParams;
  const c = await getCandidate(id);
  if (!c) notFound();

  const naam = `${c.firstName} ${c.lastName}`.trim();
  const spoor = spoorVan(c.spoor);
  const beoordeling = ratingPil(c.rating);
  const beschikbaar = beschikbaarPil(c.availability);
  const interview = interviewPil(c.interviewStatus);

  // Eén tijdlijn: sollicitaties, plaatsingen en notities, nieuwste eerst.
  const tijdlijn: TijdlijnItem[] = [
    ...c.applications.map((a) => ({
      id: `sol-${a.id}`,
      icoon: <ClipboardList />,
      tekst: `Sollicitatie${a.vacancy ? ` op ${a.vacancy.title}` : ""} · ${labelFor(APPLICATION_STATUSES, a.status)}`,
      wanneer: a.createdAt,
    })),
    ...c.candidatePlacements.map((p) => ({
      id: `pl-${p.id}`,
      icoon: <Briefcase />,
      tekst: `${p.role ?? "Plaatsing"} bij ${p.company}${p.startDate ? ` vanaf ${formatDate(p.startDate)}` : ""}`,
      wanneer: p.startDate ?? p.createdAt,
    })),
    ...c.crmNotes.map((n) => ({
      id: `n-${n.id}`,
      icoon: <MessageSquare />,
      tekst: `${n.author?.name ? `${n.author.name}: ` : ""}${n.body}`,
      wanneer: n.createdAt,
    })),
  ]
    .sort((a, b) => b.wanneer.getTime() - a.wanneer.getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {error === "in-use" && (
        <Fout>Deze kandidaat kan niet verwijderd worden zolang er sollicitaties aan gekoppeld zijn.</Fout>
      )}
      {error === "geen-cv" && <Fout>Er hangt nog geen CV aan deze kandidaat. Voeg het toe bij het tabblad CV.</Fout>}
      {error === "cv-lezen" && (
        <Fout>
          Het CV kon niet uitgelezen worden{reden ? ` (${reden})` : ""}. Probeer het opnieuw of vul de gegevens zelf in.
        </Fout>
      )}
      {error === "foto" && <Fout>Kies een afbeelding om te uploaden.</Fout>}
      {error === "foto-groot" && <Fout>De foto is te groot (max. 5 MB).</Fout>}
      {error === "foto-type" && <Fout>Alleen JPG, PNG of WebP.</Fout>}
      {cv === "ingeladen" && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          CV ingeladen — lege velden zijn aangevuld. Controleer ze en geef een beoordeling.
        </p>
      )}

      <KpiStrook>
        <Kpi label="Beoordeling" waarde={beoordeling.label} sub="oordeel van Q4S" leeg={c.rating === "ONBEKEND"} />
        <Kpi
          label="Beschikbaar"
          waarde={beschikbaar.label}
          sub={c.availability === "BINNENKORT" && c.availableFrom ? `vanaf ${formatDate(c.availableFrom)}` : "volgens de kandidaat"}
          leeg={c.availability === "ONBEKEND"}
        />
        <Kpi
          label="Sollicitaties"
          waarde={String(c.applications.length)}
          sub={c.applications.length > 0 ? "op onze vacatures" : "nog niet gesolliciteerd"}
          leeg={c.applications.length === 0}
        />
        <Kpi
          label="Plaatsingen"
          waarde={String(c.candidatePlacements.length)}
          sub={c.candidatePlacements.length > 0 ? "eerdere opdrachten" : "nog niet geplaatst"}
          leeg={c.candidatePlacements.length === 0}
        />
      </KpiStrook>

      {/* Status wijzigen: de drie kiezers slaan direct op. */}
      <Sectie titel="Status bijwerken">
        <div className="grid gap-3 rounded-[10px] border border-ink-200 px-4 py-3.5 sm:grid-cols-3">
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink-500">
              <Star className="h-3.5 w-3.5 text-ink-400" /> Beoordeling
            </p>
            <RatingSelect id={c.id} value={c.rating} className="w-full" />
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-500">Beschikbaarheid</p>
            <AvailabilitySelect id={c.id} value={c.availability} className="w-full" />
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-500">Interview met Q4S</p>
            <InterviewSelect id={c.id} value={c.interviewStatus} className="w-full" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[10px] border border-ink-200 px-4 py-3">
          <span className="text-[12.5px] font-semibold text-ink-500">Spoor</span>
          <form action={setCandidateSpoor} className="flex gap-1.5">
            <input type="hidden" name="id" value={c.id} />
            {(["PROJECT", "VAST"] as const).map((s) => (
              <button
                key={s}
                type="submit"
                name="spoor"
                value={s}
                aria-pressed={spoor === s}
                className={segmentVariants(spoor === s, "h-7 text-xs")}
              >
                {SPOOR[s].label}
              </button>
            ))}
          </form>
          <span className="ml-auto flex items-center gap-1.5">
            <Pil toon={interview.toon}>{interview.label}</Pil>
            {c.interviewDate && <span className="text-[12.5px] text-ink-500">{formatDate(c.interviewDate)}</span>}
          </span>
        </div>
      </Sectie>

      <Sectie titel="Cv" link={{ href: `/kandidaten/${c.id}/cv`, label: "Cv-mapje" }}>
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-ink-200 px-4 py-3 text-[13px]">
          <FileText className="h-4 w-4 shrink-0 text-ink-400" />
          {c.cvFileName ? (
            <>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{c.cvOriginalName ?? "cv"}</span>
              <CvPreviewButton
                src={`/api/cv/${c.id}`}
                name={c.cvOriginalName ?? `CV ${naam}`}
                mime={c.cvMimeType ?? ""}
                label="Bekijken"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              />
              <form action={laadCvIn}>
                <input type="hidden" name="id" value={c.id} />
                <SubmitButton size="sm" variant="outline" pendingLabel="Cv lezen…">
                  <FileDown className="h-4 w-4" /> Opnieuw inlezen
                </SubmitButton>
              </form>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-ink-500">Nog geen cv toegevoegd.</span>
              <Link href={`/kandidaten/${c.id}/cv`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <FileDown className="h-4 w-4" /> Cv toevoegen
              </Link>
            </>
          )}
        </div>
      </Sectie>

      {c.experienceSummary && c.experienceSummary.trim() && (
        <Sectie titel="Werkervaring">
          <div className="rounded-[10px] border border-ink-200 px-4 py-3 text-[13px]">
            <ExperienceView summary={c.experienceSummary} />
          </div>
        </Sectie>
      )}

      <Sectie titel="Activiteit" link={{ href: `/kandidaten/${c.id}/notities`, label: "Notitie schrijven" }}>
        {c.notes && (
          <p className="mb-3 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">
            {c.notes}
          </p>
        )}
        {tijdlijn.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nog geen sollicitaties, plaatsingen of notities.</p>
        ) : (
          <Tijdlijn items={tijdlijn} />
        )}
      </Sectie>

      {c.interviewStatus !== "NONE" && (
        <Sectie titel="Interview met Q4S">
          <form action={saveCandidateInterviewDetails} className="space-y-4 rounded-[10px] border border-ink-200 p-4">
            <input type="hidden" name="id" value={c.id} />
            <Field label="Datum interview" htmlFor="interviewDate">
              <Input
                id="interviewDate"
                name="interviewDate"
                type="date"
                className="max-w-[220px]"
                defaultValue={toDateInputValue(c.interviewDate)}
              />
            </Field>
            <Field label="Notities bij het interview" htmlFor="interviewNotes">
              <Textarea
                id="interviewNotes"
                name="interviewNotes"
                rows={5}
                defaultValue={c.interviewNotes ?? ""}
                placeholder="Bijv. sterke indruk, per direct beschikbaar, wil richting offshore…"
              />
            </Field>
            <div className="flex justify-end">
              <SubmitButton size="sm" pendingLabel="Opslaan…">Opslaan</SubmitButton>
            </div>
          </form>
        </Sectie>
      )}
    </div>
  );
}
