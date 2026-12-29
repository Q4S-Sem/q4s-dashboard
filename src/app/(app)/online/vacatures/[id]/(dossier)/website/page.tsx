import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Coins,
  ExternalLink,
  Eye,
  Globe,
  MapPin,
  Megaphone,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Sectie } from "@/components/ui/lijst";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Actie } from "@/app/(app)/facturatie/TestBron";
import { pauseVacancy, publishVacancy, resumeVacancy } from "@/app/(app)/vacatures/actions";
import { VACANCY_STATUSES } from "@/lib/domain";
import { publicVacancyUrl } from "@/lib/public-site";
import { websiteFase } from "@/lib/online-flow";
import { websiteSecties } from "@/lib/vacature-teksten";
import { formatDateLong } from "@/lib/utils";
import { getVacatureDossier } from "../data";

// ---------------------------------------------------------------------------
// Tabblad 3 van 4 — WEBSITE: zo komt de vacature op q4s.nl te staan, en wat de
// pagina doet (weergaven, sollicitaties). Online zetten en offline halen doen
// hier hetzelfde als op de pagina Website: PAUSED ⇄ PUBLISHED, met bevestiging.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";

export default async function VacatureWebsitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getVacatureDossier(id);
  if (!d) notFound();

  const fase = websiteFase(d.websiteStatus ? { status: d.websiteStatus } : null);
  const online = d.websiteStatus === "PUBLISHED";
  const t = d.siteTekst;
  const secties = websiteSecties(t);
  const gevuld = secties.filter((s) => s.nodig && s.regels.length > 0).length;
  const praktisch = [
    { icoon: <MapPin className="h-3.5 w-3.5 text-ink-400" />, waarde: t.plaats },
    { icoon: <Briefcase className="h-3.5 w-3.5 text-ink-400" />, waarde: t.dienstverband },
    { icoon: <Coins className="h-3.5 w-3.5 text-ink-400" />, waarde: t.vergoeding },
    { icoon: <CalendarClock className="h-3.5 w-3.5 text-ink-400" />, waarde: t.duur },
  ].filter((p) => p.waarde);

  if (!d.vacatureId) {
    return (
      <div className="space-y-4">
        <div className="rounded-[10px] border border-dashed border-ink-200 px-5 py-8 text-center">
          <Globe className="mx-auto h-6 w-6 text-ink-300" />
          <p className="mt-2 text-[14px] font-bold text-ink-900">Deze vacature staat nog niet op de website</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-ink-500">
            De website-vacature ontstaat bij Website → Concept; daar wordt de tekst uitgewerkt en daarna zet je hem
            online op q4s.nl.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link href="/online/vacatures?stap=tekst" className={buttonVariants({ size: "sm" })}>
              Naar Website → Concept <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href={`/online/vacatures/${d.id}/tekst`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Eerst de tekst bekijken
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Waar hij staat + wat je er zou doen */}
      <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-ink-200 bg-white px-4 py-3">
        <StatusBadge options={VACANCY_STATUSES} value={d.websiteStatus ?? "CONCEPT"} />
        <span className="text-[13px] text-ink-500">
          {online
            ? `Online${d.gepubliceerdOp ? ` sinds ${formatDateLong(d.gepubliceerdOp)}` : ""}`
            : fase === "gereed"
              ? "De tekst staat klaar — nog niet online"
              : `Nog niet klaar voor de website (${gevuld} van de 3 secties gevuld)`}
        </span>
        <span className="flex items-center gap-1.5 text-[13px] text-ink-500 tabular-nums">
          <Eye className="h-3.5 w-3.5 text-ink-400" /> {d.bekeken}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {online && d.slug && (
            <a
              href={publicVacancyUrl(d.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Globe className="h-4 w-4" /> Bekijk op q4s.nl <ExternalLink className="h-3.5 w-3.5 text-ink-400" />
            </a>
          )}
          <Link href={`/vacatures/${d.vacatureId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Tekst bewerken
          </Link>
          {/* Zelfde schakelaar als op de pagina Website (status PAUSED ⇄ PUBLISHED):
              de tekst blijft altijd staan, alleen de zichtbaarheid op q4s.nl wijzigt. */}
          {online ? (
            <ConfirmSubmit
              action={pauseVacancy}
              id={d.vacatureId}
              hidden={{ terug: `/online/vacatures/${d.id}/website` }}
              trigger="button"
              variant="outline"
              size="sm"
              confirmVariant="danger"
              confirmLabel="Offline halen"
              icon={<Globe />}
              message={`“${t.functie || d.functie}” offline halen?`}
              description="De vacature verdwijnt direct van q4s.nl. De tekst blijft bewaard en je kunt hem altijd weer online zetten."
            >
              Offline halen
            </ConfirmSubmit>
          ) : gevuld < 3 ? (
            <Actie
              href={null}
              title={`Vul eerst de drie secties (nu ${gevuld} van de 3) — met een halve tekst hoort hij niet op q4s.nl.`}
            >
              <Globe className="h-4 w-4" /> Online zetten
            </Actie>
          ) : (
            <ConfirmSubmit
              action={d.websiteStatus === "PAUSED" ? resumeVacancy : publishVacancy}
              id={d.vacatureId}
              hidden={{ terug: `/online/vacatures/${d.id}/website` }}
              trigger="button"
              variant="primary"
              size="sm"
              confirmVariant="success"
              confirmLabel="Op de website zetten"
              icon={<Globe />}
              message={`“${t.functie || d.functie}” nu online zetten op q4s.nl?`}
              description="De vacature is daarna direct zichtbaar voor kandidaten. Je kunt hem altijd weer offline halen."
            >
              <Globe className="h-4 w-4" /> Online zetten
            </ConfirmSubmit>
          )}
        </div>
      </div>

      {/* Voorvertoning: zo komt hij op q4s.nl te staan */}
      <Sectie titel="Zo staat hij op q4s.nl">
        <Card className="px-5 py-5">
          <div className="space-y-1 border-b border-ink-100 pb-4">
            {d.opdrachtgever && (
              <p className="text-[11px] font-bold tracking-wide text-brand-700 uppercase">{d.opdrachtgever}</p>
            )}
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink-900">{t.functie || d.functie}</h2>
            {[d.vakgebied, t.plaats, t.dienstverband].filter(Boolean).length > 0 && (
              <p className="text-[12px] text-ink-500">
                {[d.vakgebied, t.plaats, t.dienstverband].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <div className="mt-5 space-y-5">
            {secties.every((s) => s.regels.length === 0) ? (
              <p className="rounded-[10px] border border-dashed border-ink-200 px-3 py-4 text-center text-[12.5px] text-ink-400">
                Er staat nog geen tekst op de pagina.
              </p>
            ) : (
              secties
                .filter((s) => s.regels.length > 0)
                .map((s) => (
                  <section key={s.titel}>
                    <h3 className="text-[11px] font-bold tracking-wider text-ink-900 uppercase">{s.titel}</h3>
                    {s.regels.length === 1 ? (
                      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-700">{s.regels[0]}</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {s.regels.map((r, i) => (
                          <li key={i} className="flex items-start gap-2 text-[13.5px] text-ink-700">
                            <CheckCircle2
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${s.titel === "Werkzaamheden" ? "text-brand-600" : "text-ink-300"}`}
                            />
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))
            )}

            {praktisch.length > 0 && (
              <div className="grid gap-2 rounded-[10px] bg-ink-50 p-3 text-[12.5px] text-ink-600">
                {praktisch.map((p, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    {p.icoon} {p.waarde}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      </Sectie>

      {/* Wat de pagina oplevert */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/website/vacatures/${d.vacatureId}/sollicitaties`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Users className="h-4 w-4" /> Sollicitaties {d.sollicitaties > 0 && d.sollicitaties}
        </Link>
        <Link
          href={`/online/vacatures/${d.id}/social`}
          className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}
        >
          <Megaphone className="h-4 w-4" /> Naar social <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
