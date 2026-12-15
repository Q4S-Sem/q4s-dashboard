import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Plus, Mail, MailWarning, CheckCircle2, AlertTriangle, Award, FileText, X, Pencil,
  MoreHorizontal, Phone, BellRing, CalendarDays, Timer, MapPin, Wrench, ShieldCheck, Clock, Sparkles,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { consultantEmail } from "@/lib/consultant-email";
import { getCompanySettings } from "@/lib/settings";
import { isVisionConfigured } from "@/lib/ai";
import { DISCIPLINES, EMPLOYMENT_TYPES, labelFor } from "@/lib/domain";
import { Initiaal, Pil, Eigenschap, Kpi, KpiStrook, Sectie, SECTIE_TABEL, SECTIE_TH, SECTIE_TD } from "@/components/ui/lijst";
import { buttonVariants, BEWERK_ICOON } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import {
  vervalPil, statusVan, telling, eerstvolgende, type CertMapRij,
} from "@/lib/certificeringen-lijst";
import { getActivities } from "@/lib/activities";
import { ActivityFeed } from "@/components/activity/ActivityFeed";
import { CertAddForm } from "../CertAddForm";
import { CertFileButton } from "../CertFileButton";
import {
  sendCertificateReminder, deleteCertificate, deleteCertificateFile,
  addCertificate, uploadCertificateFile, toggleAiExtract,
} from "../actions";

export const metadata = { title: "Certificaten — medewerker" };
export const dynamic = "force-dynamic";

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

const max = (...d: (Date | null | undefined)[]) =>
  d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);

/**
 * De certificatenmap van één gedetacheerde persoon, in dossier-stijl: kop met
 * acties, KPI-strook, de certificatentabel en rechts een rail met de
 * persoonsgegevens en de documentstatus. De knoppen "Certificaat" (kop) en
 * "Certificaat toevoegen" (rail) springen naar het toevoegformulier onderaan;
 * uploaden gaat per rij rechtstreeks via `uploadCertificateFile`.
 */
export default async function MedewerkerCertificatenPage({
  params,
  searchParams,
}: {
  params: Promise<{ consultantId: string }>;
  searchParams: Promise<{ ok?: string; error?: string; reminded?: string }>;
}) {
  const { consultantId } = await params;
  const sp = await searchParams;
  const nu = new Date();

  const c = await db.consultant.findUnique({
    where: { id: consultantId },
    include: { certificates: { orderBy: { createdAt: "desc" } } },
  });
  if (!c) notFound();

  const [activities, { email, bron: emailBron }, settings] = await Promise.all([
    getActivities("consultant", c.id),
    consultantEmail(c.id),
    getCompanySettings(),
  ]);
  const aiConfigured = isVisionConfigured();
  const aiEnabled = settings.aiAutoExtract;

  const naam = `${c.firstName} ${c.lastName}`.trim();
  const map: CertMapRij = {
    id: c.id,
    naam,
    functie: labelFor(DISCIPLINES, c.discipline),
    href: `/certificeringen/${c.id}`,
    eigen: false,
    email,
    telefoon: c.phone,
    certificaten: c.certificates.map((ct) => ({
      id: ct.id,
      naam: ct.name,
      nummer: ct.number,
      uitgever: ct.issuer,
      vervalt: ct.expiryDate?.toISOString() ?? null,
      afgegeven: ct.issuedDate?.toISOString() ?? null,
      herinnerd: ct.reminderSentAt?.toISOString() ?? null,
      bestand: Boolean(ct.fileName),
      toegevoegd: ct.createdAt.toISOString(),
    })),
    laatsteWijziging: null,
  };
  const t = telling(map, nu);
  // Het meest urgente certificaat bovenaan; zonder einddatum onderaan.
  const certs = [...map.certificaten].sort((a, b) => (a.vervalt ?? "9999").localeCompare(b.vervalt ?? "9999"));
  const kop = t.totaal === 0 ? { label: "Geen certificaten", toon: "grijs" as const } : vervalPil(eerstvolgende(map), nu);
  const laatsteHerinnering = max(...c.certificates.map((ct) => ct.reminderSentAt));

  const banner: { toon: "ok" | "let"; tekst: string } | null =
    sp.ok === "file"
      ? { toon: "ok", tekst: "Certificaatbestand geüpload." }
      : sp.ok
        ? { toon: "ok", tekst: "Certificaat toegevoegd." }
        : sp.reminded === "sim"
          ? {
              toon: "ok",
              tekst:
                "Herinnering klaargezet (klaarzet-modus): de e-mail is samengesteld maar nog niet echt verstuurd. Stel SMTP in om echt te versturen.",
            }
          : sp.reminded === "live"
            ? { toon: "ok", tekst: "Herinnering verstuurd naar de medewerker." }
            : sp.error === "naam"
              ? { toon: "let", tekst: "Vul een naam in voor het certificaat." }
              : sp.error === "noemail"
                ? { toon: "let", tekst: "Geen e-mailadres bekend — vul het in bij de werknemer." }
                : sp.error === "send"
                  ? { toon: "let", tekst: "Versturen mislukt — controleer de SMTP-instellingen." }
                  : sp.error === "upload"
                    ? { toon: "let", tekst: "Kies een bestand om te uploaden." }
                    : sp.error === "filesize"
                      ? { toon: "let", tekst: "Het bestand is te groot." }
                      : null;

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/certificeringen" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Certificeringen
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{naam}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  <span className="flex items-center gap-1.5"><Wrench />{labelFor(DISCIPLINES, c.discipline)}</span>
                  <span className={cn("flex items-center gap-1.5", !email && "text-amber-600 [&_svg]:text-amber-600")}>
                    {email ? <Mail /> : <MailWarning />}
                    {email ?? "geen e-mailadres"}
                    {emailBron === "medewerker" && <span className="text-ink-300">· uit Medewerkers</span>}
                  </span>
                  <Pil toon={kop.toon}>{kop.label}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {email && (
                  <a href={`mailto:${email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Mail className="h-4 w-4" /> Mailen
                  </a>
                )}
                <a
                  href="#certificaat-toevoegen"
                  title="Naar het toevoegformulier onderaan deze map"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Plus className="h-4 w-4" /> Certificaat
                </a>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/werknemers/${c.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Gegevens bewerken
                    </Link>
                    <Link href={`/werknemers/${c.id}`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <FileText className="h-4 w-4 text-ink-400" /> Volledig dossier
                    </Link>
                  </div>
                </details>
              </div>
            </div>
            <p className="mt-3 pb-4 text-[13px] text-ink-500">
              Certificatenmap — certificaten, verloopdatums en verstuurde herinneringen.
            </p>
          </div>

          <div className="space-y-6 px-6 py-6 lg:px-7">
            {banner && (
              <p
                className={cn(
                  "flex items-start gap-2 rounded-lg px-4 py-3 text-sm",
                  banner.toon === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800",
                )}
              >
                {banner.toon === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                {banner.tekst}
              </p>
            )}

            <KpiStrook>
              <Kpi label="Certificaten" waarde={String(t.totaal)} sub={t.zonderDatum > 0 ? `${t.zonderDatum} zonder einddatum` : "in de map"} leeg={t.totaal === 0} />
              <Kpi label="Geldig" waarde={String(t.geldig)} sub="langer dan 60 dagen" leeg={t.geldig === 0} />
              <Kpi label="Verloopt binnenkort" waarde={String(t.binnenkort)} sub="binnen 60 dagen" leeg={t.binnenkort === 0} />
              <Kpi label="Verlopen" waarde={String(t.verlopen)} sub={t.verlopen > 0 ? "actie nodig" : "niets verlopen"} leeg={t.verlopen === 0} />
            </KpiStrook>

            <Sectie titel="Certificaten" aantal={t.totaal}>
              {certs.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
                  Nog geen certificaten in deze map.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-ink-200">
                  <table className={SECTIE_TABEL}>
                    <thead>
                      <tr>
                        <th className={SECTIE_TH}>Certificaat</th>
                        <th className={SECTIE_TH}>Uitgever</th>
                        <th className={SECTIE_TH}>Afgegeven</th>
                        <th className={SECTIE_TH}>Vervalt</th>
                        <th className={SECTIE_TH}>Bestand</th>
                        <th className={cn(SECTIE_TH, "text-right")}>Herinnerd</th>
                        <th className={SECTIE_TH} />
                      </tr>
                    </thead>
                    <tbody>
                      {certs.map((ct) => {
                        const pil = vervalPil(ct.vervalt, nu);
                        const st = statusVan(ct.vervalt, nu);
                        const herinneren = st === "expiring" || st === "expired";
                        return (
                          <tr key={ct.id} className="hover:[&>td]:bg-ink-50">
                            <td className={SECTIE_TD}>
                              <Link href={`/certificeringen/cert/${ct.id}`} className="font-semibold text-ink-900 hover:underline">
                                {ct.naam}
                              </Link>
                              {ct.nummer && <span className="ml-2 text-[12px] text-ink-400">nr. {ct.nummer}</span>}
                            </td>
                            <td className={cn(SECTIE_TD, "text-ink-600")}>
                              {ct.uitgever ?? <span className="text-ink-300">—</span>}
                            </td>
                            <td className={cn(SECTIE_TD, "text-ink-500 tabular-nums")}>
                              {ct.afgegeven ? formatDate(ct.afgegeven) : <span className="text-ink-300">—</span>}
                            </td>
                            <td className={SECTIE_TD} title={ct.vervalt ? formatDate(ct.vervalt) : undefined}>
                              <Pil toon={pil.toon}>{pil.label}</Pil>
                            </td>
                            <td className={SECTIE_TD}>
                              {/* Vaste plekken: bestand bekijken + weghalen, of een dode uploadknop. */}
                              {ct.bestand ? (
                                <span className="inline-flex items-center gap-0.5">
                                  <a
                                    href={`/api/certificates/${ct.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Bestand bekijken"
                                    className={ICOON}
                                  >
                                    <FileText />
                                  </a>
                                  <ConfirmSubmit
                                    action={deleteCertificateFile}
                                    id={ct.id}
                                    message="Bestand verwijderen?"
                                    description="Het certificaat zelf blijft staan, alleen de scan gaat weg."
                                    trigger="icon"
                                    icon={<X className="h-[15px] w-[15px]" />}
                                    iconClassName={ICOON}
                                  >
                                    Bestand verwijderen
                                  </ConfirmSubmit>
                                </span>
                              ) : (
                                <CertFileButton
                                  certId={ct.id}
                                  action={uploadCertificateFile}
                                  label="Uploaden"
                                  title="Scan of PDF bij dit certificaat uploaden"
                                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                                />
                              )}
                            </td>
                            <td className={cn(SECTIE_TD, "text-right text-ink-500 tabular-nums")}>
                              {ct.herinnerd ? formatDate(ct.herinnerd) : <span className="text-ink-300">—</span>}
                            </td>
                            <td className={cn(SECTIE_TD, "w-[108px] text-right")}>
                              {/* Vaste plekken: herinneren, bewerken, verwijderen. */}
                              <span className="inline-grid grid-cols-3 items-center gap-0.5">
                                {herinneren && email ? (
                                  <form action={sendCertificateReminder}>
                                    <input type="hidden" name="id" value={ct.id} />
                                    <SubmitButton size="icon" variant="ghost" pendingLabel="…" title="Herinnering mailen" aria-label="Herinnering mailen">
                                      <BellRing className="h-4 w-4" />
                                    </SubmitButton>
                                  </form>
                                ) : herinneren ? (
                                  <Link href={`/werknemers/${c.id}/bewerken`} title="Geen e-mailadres — aanvullen" className={cn(ICOON, "text-amber-600")}>
                                    <MailWarning />
                                  </Link>
                                ) : (
                                  <span />
                                )}
                                <Link href={`/certificeringen/cert/${ct.id}`} title="Bewerken" aria-label="Bewerken" className={ICOON}>
                                  <Pencil />
                                </Link>
                                <ConfirmSubmit
                                  action={deleteCertificate}
                                  id={ct.id}
                                  message={`Certificaat "${ct.naam}" verwijderen?`}
                                  trigger="icon"
                                  iconClassName={cn(ICOON, "hover:text-red-700")}
                                >
                                  Verwijderen
                                </ConfirmSubmit>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Sectie>

            {/* Toevoegen staat onderaan in de brede kolom: het formulier heeft de
                breedte nodig die de rail niet heeft. De knoppen in de kop en in
                de rail springen hierheen. */}
            <section id="certificaat-toevoegen" className="scroll-mt-6">
              <h3 className="mb-2.5 flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink-900">
                Certificaat toevoegen
                <form action={toggleAiExtract} className="ml-auto">
                  <input type="hidden" name="back" value={`/certificeringen/${c.id}`} />
                  <button
                    type="submit"
                    title={
                      aiConfigured
                        ? "Automatisch uitlezen aan/uit zetten"
                        : "Automatisch uitlezen aan/uit (vereist ook GEMINI_API_KEY of ANTHROPIC_API_KEY)"
                    }
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-1.5 transition-colors",
                      aiEnabled
                        ? "border-brand-200 bg-brand-50 hover:bg-brand-100"
                        : "border-ink-200 bg-white hover:bg-ink-50",
                    )}
                  >
                    <Sparkles className={cn("h-4 w-4 shrink-0", aiEnabled ? "text-brand-600" : "text-ink-400")} />
                    <span className={cn("text-[13px] font-semibold", aiEnabled ? "text-brand-800" : "text-ink-500")}>
                      AI uitlezen
                    </span>
                    <span
                      className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                        aiEnabled ? "bg-brand-600" : "bg-ink-300",
                      )}
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                          aiEnabled ? "translate-x-[18px]" : "translate-x-0.5",
                        )}
                      />
                    </span>
                    <span className="sr-only">{aiEnabled ? "aan" : "uit"}</span>
                  </button>
                </form>
              </h3>
              <div className="rounded-[10px] border border-ink-200 p-4">
                <CertAddForm
                  consultantId={c.id}
                  addAction={addCertificate}
                  aiConfigured={aiConfigured}
                  aiEnabled={aiEnabled}
                />
              </div>
            </section>

            <ActivityFeed
              entityType="consultant"
              entityId={c.id}
              path={`/certificeringen/${c.id}`}
              activities={activities}
            />
          </div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>
              Persoon
              <Link href={`/werknemers/${c.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<Mail />} label="E-mail">
              {email ? (
                <a href={`mailto:${email}`} title={email} className="text-brand-700 hover:underline">{email}</a>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<Phone />} label="Telefoon">
              {c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : null}
            </Eigenschap>
            <Eigenschap icoon={<Wrench />} label="Discipline">{labelFor(DISCIPLINES, c.discipline)}</Eigenschap>
            <Eigenschap icoon={<Timer />} label="Dienstverband">
              {labelFor(EMPLOYMENT_TYPES, c.employmentType)}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Plaats">{c.city}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="In dienst">
              {c.startDate ? formatDate(c.startDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Contract tot">
              {c.contractEnd ? formatDate(c.contractEnd) : null}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Documentstatus</h2>
            <Eigenschap icoon={<Award />} label="Certificaten">{String(t.totaal)}</Eigenschap>
            <Eigenschap icoon={<ShieldCheck />} label="Geldig">{t.geldig > 0 ? String(t.geldig) : null}</Eigenschap>
            <Eigenschap icoon={<AlertTriangle />} label="Verloopt">
              {t.binnenkort > 0 ? <span className="text-amber-700">{t.binnenkort}</span> : null}
            </Eigenschap>
            <Eigenschap icoon={<AlertTriangle />} label="Verlopen">
              {t.verlopen > 0 ? <span className="text-red-700">{t.verlopen}</span> : null}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Zonder einddatum">
              {t.zonderDatum > 0 ? String(t.zonderDatum) : null}
            </Eigenschap>
            <Eigenschap icoon={<FileText />} label="Met bestand">
              {map.certificaten.filter((x) => x.bestand).length || null}
            </Eigenschap>
            <Eigenschap icoon={<BellRing />} label="Laatst herinnerd">
              {laatsteHerinnering ? formatDate(laatsteHerinnering) : null}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Toevoegen</h2>
            <p className="mb-2 text-[12.5px] text-ink-500">
              {aiConfigured && aiEnabled
                ? "Kies een scan of PDF; de velden worden automatisch ingevuld en zijn daarna nog aan te passen."
                : "Vul de velden in het formulier onderaan in; een scan of PDF mag er meteen bij."}
            </p>
            <a
              href="#certificaat-toevoegen"
              className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full sm:w-auto" })}
            >
              <Plus className="h-4 w-4" /> Certificaat toevoegen
            </a>
          </section>
        </aside>
      </div>
    </div>
  );
}
