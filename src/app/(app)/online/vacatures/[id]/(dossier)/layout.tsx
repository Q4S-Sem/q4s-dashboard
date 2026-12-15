import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  Clock,
  Coins,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Kanban,
  MapPin,
  Megaphone,
  MoreHorizontal,
  Pencil,
  PencilLine,
  Sparkles,
  Trash2,
  Users,
  Users2,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DossierTabs } from "@/components/dossier-tabs";
import { Eigenschap, Initiaal, Pil } from "@/components/ui/lijst";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteVacancy } from "@/app/(app)/vacatures/actions";
import { publicVacancyUrl } from "@/lib/public-site";
import { formatDate } from "@/lib/utils";
import { STAND_LABEL, STAPPEN, STAP_LABEL, standen, type Stand } from "@/lib/online-flow";
import { getVacatureDossier, rijVan } from "./data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getVacatureDossier(id);
  return { title: d?.functie ?? "Vacature" };
}

export const dynamic = "force-dynamic";

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/** Waar de vacature staat, in één pil: de website is de buitenwereld. */
const WEBSITE_PIL: Record<"concept" | "gereed" | "online", { toon: "groen" | "amber" | "grijs"; label: string }> = {
  concept: { toon: "grijs", label: "Nog niet online" },
  gereed: { toon: "amber", label: "Klaar om online te zetten" },
  online: { toon: "groen", label: "Online op q4s.nl" },
};

const BOLLETJE: Record<Stand, string> = {
  klaar: "bg-emerald-500",
  bezig: "bg-amber-400",
  leeg: "bg-ink-200",
};

/**
 * Het vacature-dossier: kop met de vacature en zijn acties, de vier stappen van
 * de flow als tabbladen (Gegevens · Tekst · Website · Social) en rechts een
 * vaste rail met de stand van de flow en alle gegevens. Alleen de inhoud links
 * wisselt per tabblad. `bewerken/`, `match/` en `linkedin/` vallen buiten deze
 * route-groep (dat zijn eigen volle pagina's).
 */
export default async function VacatureDossierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const d = await getVacatureDossier(id);
  if (!d) notFound();

  const st = standen(rijVan(d));
  const fase = d.websiteStatus === "PUBLISHED" ? "online" : st.website === "bezig" ? "gereed" : "concept";
  const pil = WEBSITE_PIL[fase];
  const meta = [d.vakgebied, d.plaats].filter(Boolean);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link
              href="/online/vacatures"
              className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Vacatures
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={d.functie} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{d.functie}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  {d.opdrachtgever &&
                    (d.klantId ? (
                      <Link href={`/klanten/${d.klantId}`} className="flex items-center gap-1.5 hover:text-ink-900">
                        <Briefcase />
                        {d.opdrachtgever}
                      </Link>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <Briefcase />
                        {d.opdrachtgever}
                      </span>
                    ))}
                  {meta.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      <MapPin />
                      {meta.join(" · ")}
                    </span>
                  )}
                  <Pil toon={pil.toon}>{pil.label}</Pil>
                  {d.kandidaat && (
                    <span className="flex items-center gap-1.5">
                      <Users2 />
                      {d.kandidaat}
                      {d.fase && <span className="text-ink-400">· {d.fase}</span>}
                    </span>
                  )}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {d.dealId && !d.kandidaatId && (
                  <Link
                    href={`/online/vacatures/${d.dealId}/match`}
                    title="Laat AI de best passende kandidaten uit de talentpool zoeken"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <Sparkles className="h-4 w-4" /> Zoek kandidaat
                  </Link>
                )}
                {d.slug && d.websiteStatus === "PUBLISHED" && (
                  <a
                    href={publicVacancyUrl(d.slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <Globe className="h-4 w-4" /> Bekijk op q4s.nl
                    <ExternalLink className="h-3.5 w-3.5 text-ink-400" />
                  </a>
                )}
                {d.vacatureId && (
                  <Link
                    href={`/website/vacatures/${d.vacatureId}/sollicitaties`}
                    className={buttonVariants({ size: "sm" })}
                  >
                    <Users className="h-4 w-4" /> Sollicitaties {d.sollicitaties > 0 && d.sollicitaties}
                  </Link>
                )}
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden",
                    })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    {d.dealId && (
                      <Link
                        href={`/online/vacatures/${d.dealId}/bewerken`}
                        className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas"
                      >
                        <Pencil className="h-4 w-4 text-ink-400" /> Gegevens bewerken
                      </Link>
                    )}
                    {d.vacatureId && (
                      <Link
                        href={`/vacatures/${d.vacatureId}`}
                        className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas"
                      >
                        <PencilLine className="h-4 w-4 text-ink-400" /> Website-tekst uitwerken
                      </Link>
                    )}
                    {/* Verwijderen gaat over de website-vacature; een vacature-deal
                        zonder website-vacature hoort in CRM thuis en wordt daar
                        weggegooid, met de pipeline erbij. */}
                    <div className="px-1 pt-1">
                      {d.vacatureId ? (
                        <ConfirmSubmit
                          action={deleteVacancy}
                          id={d.vacatureId}
                          message={`Website-vacature “${d.functie}” verwijderen?`}
                          description={
                            d.dealId
                              ? "De vacature verdwijnt van q4s.nl en uit de lijst. De vacature-deal in CRM blijft staan."
                              : "De vacature verdwijnt van q4s.nl en uit de lijst."
                          }
                          trigger="button"
                          variant="ghost"
                          confirmVariant="danger"
                          size="sm"
                        >
                          <Trash2 className="h-4 w-4" /> Verwijderen
                        </ConfirmSubmit>
                      ) : (
                        <Link
                          href={`/crm/deals/${d.dealId}`}
                          title="Deze vacature is een deal in CRM; daar gooi je hem weg."
                          className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full" })}
                        >
                          <Trash2 className="h-4 w-4" /> Verwijderen in CRM
                        </Link>
                      )}
                    </div>
                  </div>
                </details>
              </div>
            </div>
            <div className="mt-4">
              <DossierTabs
                base={`/online/vacatures/${d.id}`}
                label="Vacature-dossier"
                tabs={[
                  { seg: "", label: "Gegevens", icon: <FileText className="h-4 w-4" /> },
                  { seg: "tekst", label: "Tekst", icon: <PencilLine className="h-4 w-4" /> },
                  { seg: "website", label: "Website", icon: <Globe className="h-4 w-4" /> },
                  {
                    seg: "social",
                    label: "Social",
                    icon: <Megaphone className="h-4 w-4" />,
                    count: d.posts.length,
                  },
                ]}
              />
            </div>
          </div>
          <div className="px-6 py-6 lg:px-7">{children}</div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>Van vacature naar online</h2>
            {/* Dezelfde vier stappen als op het overzicht, met dezelfde regels. */}
            <ol className="space-y-1">
              {STAPPEN.map((s) => (
                <li key={s} className="flex items-center gap-2.5 py-1">
                  <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${BOLLETJE[st[s]]}`} />
                  <span className="text-[13px] font-semibold text-ink-900">{STAP_LABEL[s]}</span>
                  <span className="ml-auto text-[12px] text-ink-500">{STAND_LABEL[st[s]]}</span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2 className={RAILKOP}>
              Vacature
              {d.dealId && (
                <Link
                  href={`/online/vacatures/${d.dealId}/bewerken`}
                  title="Bewerken"
                  className="ml-auto text-ink-400 hover:text-ink-900"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Link>
              )}
            </h2>
            <Eigenschap icoon={<Briefcase />} label="Opdrachtgever">
              {d.opdrachtgever}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Standplaats">
              {d.plaats}
            </Eigenschap>
            <Eigenschap icoon={<PencilLine />} label="Vakgebied">
              {d.vakgebied}
            </Eigenschap>
            <Eigenschap icoon={<Briefcase />} label="Dienstverband">
              {d.dienstverband}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Uren per week">
              {d.uren ? `${d.uren} uur` : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarClock />} label="Duur">
              {d.duur}
            </Eigenschap>
            <Eigenschap icoon={<Coins />} label="Tarief / salaris">
              {d.tarief}
            </Eigenschap>
            <Eigenschap icoon={<Users />} label="Posities">
              {d.posities > 1 ? d.posities : null}
            </Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>Werving</h2>
            <Eigenschap icoon={<Users2 />} label="Kandidaat">
              {d.kandidaatId && d.kandidaat ? (
                <Link href={`/kandidaten/${d.kandidaatId}`} className="hover:underline">
                  {d.kandidaat}
                </Link>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<Kanban />} label="Fase">
              {d.kandidaat ? d.fase : d.dealId ? "Nog geen kandidaat" : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarClock />} label="Verwachte start">
              {d.start ? formatDate(d.start) : null}
            </Eigenschap>
            <Eigenschap icoon={<Users />} label="Contactpersoon">
              {d.contactpersoon ? (
                <Link href={`/crm/contacten/${d.contactpersoon.id}`} className="hover:underline">
                  {d.contactpersoon.naam}
                </Link>
              ) : null}
            </Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>Online</h2>
            <Eigenschap icoon={<Globe />} label="Website">
              <Pil toon={pil.toon}>{pil.label}</Pil>
            </Eigenschap>
            <Eigenschap icoon={<Eye />} label="Bekeken">
              {d.bekeken > 0 ? d.bekeken : null}
            </Eigenschap>
            <Eigenschap icoon={<Users />} label="Sollicitaties">
              {d.sollicitaties > 0 ? d.sollicitaties : null}
            </Eigenschap>
            <Eigenschap icoon={<Megaphone />} label="LinkedIn">
              {STAND_LABEL[st.social]}
            </Eigenschap>
            <Eigenschap icoon={<Briefcase />} label="Binnengekomen via">
              {d.bron}
            </Eigenschap>
            <Eigenschap icoon={<CalendarClock />} label="Bijgewerkt">
              {formatDate(d.bijgewerkt)}
            </Eigenschap>
          </section>
        </aside>
      </div>
    </div>
  );
}
