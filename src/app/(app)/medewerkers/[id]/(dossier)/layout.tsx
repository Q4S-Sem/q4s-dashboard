import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Pencil, MoreHorizontal, Mail, Phone, Briefcase, Clock, Wallet, FileText, StickyNote,
  Trophy, LayoutGrid, CalendarDays, Hash, Landmark, CreditCard, Percent, Timer, Plane, Users, Cake,
  MapPin, BriefcaseBusiness,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { DossierTabs } from "@/components/dossier-tabs";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { EMPLOYEE_DEPARTMENTS, EMPLOYEE_EMPLOYMENT_TYPES, labelFor } from "@/lib/domain";
import { formatCurrency, formatDate, round2 } from "@/lib/utils";
import { deleteEmployee } from "../../actions";
import { currentUser } from "@/lib/session";
import { getEmployee, getNotesCount, getRecruiterPlacements } from "./data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getEmployee(id);
  return { title: m ? `${m.firstName} ${m.lastName}` : "Medewerker" };
}

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/**
 * Het personeelsdossier (v2): kop met acties, de mapjes van het dossier, en
 * rechts een vaste rail met alle persoons-, contract- en pensioengegevens.
 * Alleen de inhoud links wisselt per mapje. `bewerken/` valt bewust buiten
 * deze route-groep.
 */
export default async function MedewerkerDossierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = (await currentUser())?.role === "ADMIN";
  const [m, notes, geplaatst] = await Promise.all([
    getEmployee(id),
    getNotesCount(id),
    admin ? getRecruiterPlacements(id) : [],
  ]);
  if (!m) notFound();

  const naam = `${m.firstName} ${m.lastName}`.trim();
  const detacheringen = m.detachering?.placements ?? [];
  const lopend = detacheringen.filter((p) => p.status === "ACTIVE");
  const plaats = [m.postalCode, m.city].filter(Boolean).join(" ");
  const adres = [m.address, plaats].filter(Boolean).join(", ");
  const pensioenBijdrage =
    m.pensionEmployeePct != null || m.pensionEmployerPct != null
      ? `${m.pensionEmployeePct ?? "—"}% / ${m.pensionEmployerPct ?? "—"}%`
      : null;

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/medewerkers" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Medewerkers
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{naam}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  {m.jobTitle && <span className="flex items-center gap-1.5"><BriefcaseBusiness />{m.jobTitle}</span>}
                  <span className="flex items-center gap-1.5">
                    <Users />{labelFor(EMPLOYEE_DEPARTMENTS, m.department)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Timer />{labelFor(EMPLOYEE_EMPLOYMENT_TYPES, m.employmentType)}
                  </span>
                  {!m.active ? (
                    <Pil toon="grijs">Uit dienst</Pil>
                  ) : (
                    <Pil toon={lopend.length > 0 ? "groen" : "grijs"}>
                      {lopend.length > 0 ? `${lopend.length} gedetacheerd` : "In dienst"}
                    </Pil>
                  )}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {m.phone && (
                  <a href={`tel:${m.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Phone className="h-4 w-4" /> Bellen
                  </a>
                )}
                {m.email && (
                  <a href={`mailto:${m.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Mail className="h-4 w-4" /> Mailen
                  </a>
                )}
                <Link href={`/medewerkers/${m.id}/detachering`} className={buttonVariants({ size: "sm" })}>
                  <Briefcase className="h-4 w-4" /> Detacheren
                </Link>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/medewerkers/${m.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Gegevens bewerken
                    </Link>
                    <ConfirmSubmit
                      action={deleteEmployee}
                      id={m.id}
                      message={`Medewerker "${naam}" verwijderen? Verlof, bonussen en beoordelingen gaan mee.`}
                    >
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <div className="mt-4">
              <DossierTabs
                base={`/medewerkers/${m.id}`}
                label="Personeelsdossier"
                tabs={[
                  { seg: "", label: "Overzicht", icon: <LayoutGrid className="h-4 w-4" /> },
                  { seg: "detachering", label: "Detachering", icon: <Briefcase className="h-4 w-4" />, count: detacheringen.length },
                  { seg: "uren", label: "Uren & verlof", icon: <Clock className="h-4 w-4" />, count: m.worklogs.length + m.leaves.length },
                  { seg: "beloning", label: "Beloning", icon: <Wallet className="h-4 w-4" />, count: m.payslips.length + m.bonuses.length },
                  // Alleen recruiters (of wie al iemand heeft weggezet) krijgen het mapje Bonus.
                  ...(admin && (m.department === "RECRUITMENT" || geplaatst.length > 0)
                    ? [{ seg: "bonus", label: "Bonus", icon: <Trophy className="h-4 w-4" />, count: geplaatst.length }]
                    : []),
                  { seg: "documenten", label: "Documenten", icon: <FileText className="h-4 w-4" />, count: m.documents.length },
                  { seg: "notities", label: "Notities", icon: <StickyNote className="h-4 w-4" />, count: notes },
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
              Persoon
              <Link href={`/medewerkers/${m.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<Mail />} label="E-mail">
              {m.email ? (
                <a href={`mailto:${m.email}`} title={m.email} className="text-brand-700 hover:underline">{m.email}</a>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<Phone />} label="Telefoon">
              {m.phone ? <a href={`tel:${m.phone}`} className="hover:underline">{m.phone}</a> : null}
            </Eigenschap>
            <Eigenschap icoon={<Cake />} label="Geboortedatum">
              {m.dateOfBirth ? formatDate(m.dateOfBirth) : null}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Adres">
              {adres ? <span title={adres}>{adres}</span> : null}
            </Eigenschap>
            <Eigenschap icoon={<Hash />} label="BSN">{m.bsn}</Eigenschap>
            <Eigenschap icoon={<CreditCard />} label="IBAN">{m.iban}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Contract</h2>
            <Eigenschap icoon={<Timer />} label="Dienstverband">
              {labelFor(EMPLOYEE_EMPLOYMENT_TYPES, m.employmentType)}
            </Eigenschap>
            <Eigenschap icoon={<FileText />} label="Contractvorm">{m.contractType}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="In dienst">
              {m.startDate ? formatDate(m.startDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Uit dienst">
              {m.endDate ? formatDate(m.endDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Uren per week">{`${round2(m.hoursPerWeek)} u`}</Eigenschap>
            <Eigenschap icoon={<Wallet />} label="Maandsalaris">
              {m.monthlySalary > 0 ? formatCurrency(round2(m.monthlySalary)) : null}
            </Eigenschap>
            <Eigenschap icoon={<Plane />} label="Vakantierecht">
              {`${round2(m.vacationDaysPerYear)} dagen/jaar`}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Pensioen</h2>
            <Eigenschap icoon={<Landmark />} label="Regeling">{m.pensionScheme}</Eigenschap>
            <Eigenschap icoon={<Hash />} label="Deelnemersnr.">{m.pensionNumber}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Sinds">
              {m.pensionStart ? formatDate(m.pensionStart) : null}
            </Eigenschap>
            <Eigenschap icoon={<Percent />} label="Bijdrage wn/wg">{pensioenBijdrage}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Noodcontact</h2>
            <Eigenschap icoon={<Users />} label="Naam">{m.emergencyName}</Eigenschap>
            <Eigenschap icoon={<Phone />} label="Telefoon">
              {m.emergencyPhone ? <a href={`tel:${m.emergencyPhone}`} className="hover:underline">{m.emergencyPhone}</a> : null}
            </Eigenschap>
          </section>
        </aside>
      </div>
    </div>
  );
}
