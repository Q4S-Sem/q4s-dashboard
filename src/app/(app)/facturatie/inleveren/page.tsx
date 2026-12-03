import * as React from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Clock, Inbox, Mail, Send, Upload, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { cadansVanKlant, inleverStand, type InleverRij } from "@/lib/facturatie-flow";
import { TEST_INLEVER_ROWS } from "@/lib/facturatie-testdata";
import { cadansLabel, herinneringOp, periodeEinde } from "@/lib/inleverritme";
import { periodeVan } from "@/lib/factuur-periode";
import { getWeekOverview, resolveWeek, verwerkDag } from "@/lib/facturatie-week";
import { watMist } from "@/lib/facturatie-volgende";
import { HERINNERING_AFZENDER, herinneringMail } from "@/lib/timesheet-herinnering";
import { getCompanySettings, type CompanySettings } from "@/lib/settings";
import { cn, formatDateLong } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { WeekStrip } from "../WeekStrip";
import { Actie, BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// STAP 1 — INLEVEREN (proces A1).
//
// Iedereen heeft een eigen ritme: de één levert elke week in, de ander per
// maand. Het systeem weet per persoon wanneer er iets moet binnenkomen en zet
// op WOENSDAG 08:00 een herinnering klaar voor wie nog niets stuurde.
//
// Het ritme komt uit het facturatieritme van de klant (`Client.billingCycle`)
// via de pure functie `cadansVanKlant`; de herinneringsdatum uit
// src/lib/inleverritme.ts. De mail is dezelfde `herinneringMail` die ook echt
// verstuurd wordt — hier alleen als voorbeeld, want versturen kan in v2 niet.
// ---------------------------------------------------------------------------

export const metadata = { title: "Inleveren" };
export const dynamic = "force-dynamic";

/** Voorbeeld-afzendergegevens voor de mail in Testmodus (geen database). */
const TEST_SETTINGS: Pick<CompanySettings, "companyName" | "email" | "phone" | "website"> = {
  companyName: "Q4S Project Partners",
  email: "admin@q4s.nl",
  phone: "+31 (0)118 000 000",
  website: "q4s.nl",
};

/** Het bolletje + woord in de kolommen Timesheet / Factuur. */
function Stuk({ status }: { status: "binnen" | "wacht" | "nvt" }) {
  if (status === "nvt") return <span className="text-[13px] text-ink-300">— n.v.t.</span>;
  const ok = status === "binnen";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px]", ok ? "text-emerald-700" : "text-amber-700")}>
      {ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <Clock className="h-4 w-4 shrink-0" />}
      {ok ? "binnen" : "ontbreekt"}
    </span>
  );
}

/** De regels van de echte week, met het ritme van de klant erbij. */
async function echteRijen(weekParam: string | undefined, now: Date) {
  const { week, rows } = await getWeekOverview(weekParam, now);
  const ids = rows.flatMap((r) => (r.placementId ? [r.placementId] : []));
  const plaatsingen = ids.length
    ? await db.placement.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          startDate: true,
          client: { select: { billingCycle: true } },
          consultant: { select: { firstName: true } },
        },
      })
    : [];
  const perPlaatsing = new Map(plaatsingen.map((p) => [p.id, p]));

  const rijen: InleverRij[] = rows.flatMap((r) => {
    if (!r.placementId) return [];
    const p = perPlaatsing.get(r.placementId);
    const cycle = p?.client?.billingCycle ?? "WEEK";
    const cadans = cadansVanKlant(cycle, p?.startDate ?? week.monday);
    return [
      {
        key: r.key,
        naam: r.naam,
        voornaam: p?.consultant.firstName ?? r.naam.split(" ")[0],
        klantNaam: r.klantNaam,
        cadans,
        periodeLabel: periodeVan(week.monday, cycle).label,
        timesheetOntvangen: r.timesheetOntvangen,
        factuurOntvangen: r.factuurOntvangen,
        factuurNvt: r.factuurNvt,
        isZZP: r.isZZP,
        href: r.href,
      },
    ];
  });
  return { week, rijen };
}

export default async function InleverenPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; bron?: string; mail?: string; auto?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const now = new Date();

  const data = echt ? await echteRijen(sp.week, now) : null;
  const week = data?.week ?? resolveWeek(sp.week, sp.week ? now : verwerkDag(now));
  const rijen: InleverRij[] = data?.rijen ?? TEST_INLEVER_ROWS;

  const stand = inleverStand(rijen);
  // Wie stuurde nog helemaal niets? Dát zijn de herinneringen van woensdag.
  const herinneren = rijen.filter((r) => !r.timesheetOntvangen && !r.factuurOntvangen);
  // De vaste herinneringsdag: woensdag 08:00 na de eerste maandag na de week.
  const woensdag = herinneringOp(periodeEinde({ soort: "week" }, week.monday));

  const settings = echt ? await getCompanySettings() : TEST_SETTINGS;
  const gekozen = sp.mail ? herinneren.find((r) => r.key === sp.mail) : undefined;
  const voorbeeld = gekozen
    ? herinneringMail(
        { voornaam: gekozen.voornaam, isoWeek: week.isoWeek, bereik: week.bereik, isZZP: gekozen.isZZP },
        settings,
      )
    : null;

  const houd = { week: sp.week, bron: echt ? "echt" : undefined, auto: sp.auto };
  const link = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...houd, ...over })) if (v) q.set(k, v);
    const qs = q.toString();
    return qs ? `/facturatie/inleveren?${qs}` : "/facturatie/inleveren";
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inleveren & herinneringen"
        description={`Week ${week.isoWeek} · ${week.bereik} — iedereen heeft een eigen ritme. Het systeem weet per persoon wanneer er iets moet binnenkomen en zet op woensdag 08:00 een herinnering klaar voor wie nog niets stuurde.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Actie
              href={echt ? `/facturatie/week-verwerken?week=${week.mondayParam}` : null}
              title="Een urenstaat of factuur zelf toevoegen en aan een persoon koppelen"
            >
              <Upload className="h-3.5 w-3.5" /> Handmatig uploaden
            </Actie>
            <BronSchakelaar basePath="/facturatie/inleveren" echt={echt} extra={{ week: sp.week, auto: sp.auto }} />
          </div>
        }
      />

      {!echt && <TestmodusBalk />}

      <WeekStrip
        huidig={week.key}
        vandaag={ymd(now)}
        basePath="/facturatie/inleveren"
        extra={{ bron: echt ? "echt" : undefined, auto: sp.auto }}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Verwacht deze periode"
          value={stand.verwacht}
          sub={stand.verwacht === 1 ? "persoon" : "mensen"}
          icon={<Users />}
          accent="slate"
        />
        <StatCard
          label="Binnen"
          value={`${stand.binnen} / ${stand.verwacht}`}
          sub="timesheet én factuur"
          icon={<CheckCircle2 />}
          accent="green"
          progress={stand.verwacht ? stand.binnen / stand.verwacht : 0}
        />
        <StatCard
          label="Herinnering klaar"
          value={herinneren.length}
          sub={`woensdag ${formatDateLong(woensdag)} 08:00`}
          icon={<Mail />}
          accent={herinneren.length > 0 ? "amber" : "slate"}
        />
      </div>

      {/* Blok 1: de herinneringen die klaarstaan. */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 sm:flex-row sm:items-center">
          <h2 className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold text-ink-900">
            <Mail className="h-4 w-4 shrink-0 text-brand-600" />
            <span className="min-w-0">
              Herinneringen klaar voor woensdag {formatDateLong(woensdag)} 08:00
            </span>
          </h2>
          <div className="flex flex-col items-start gap-1">
            <div className={SEGMENT_GROEP}>
              <Link href={link({ auto: undefined })} scroll={false} className={segmentVariants(!sp.auto)}>
                Ik klik zelf op versturen
              </Link>
              <Link href={link({ auto: "1" })} scroll={false} className={segmentVariants(sp.auto === "1")}>
                Automatisch om 08:00
              </Link>
            </div>
            <span className="text-[11px] text-ink-400">Keuze per bedrijf — wordt nog niet opgeslagen.</span>
          </div>
        </div>
        {herinneren.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-6 text-[13px] text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> Niemand hoeft een herinnering: van iedereen
            kwam er al iets binnen.
          </p>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Persoon</TH>
                <TH className="hidden sm:table-cell">Ritme</TH>
                <TH>Mist</TH>
                <TH className="hidden md:table-cell">Periode</TH>
                <TH className="text-right">Actie</TH>
              </TR>
            </THead>
            <TBody>
              {herinneren.map((r) => (
                <TR key={r.key}>
                  <TD>
                    <span className="flex items-center gap-2.5">
                      <PersoonVierkant naam={r.naam} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink-900">{r.naam}</span>
                        <span className="block truncate text-xs text-ink-400">
                          {r.klantNaam ?? "geen klant gekoppeld"}
                        </span>
                      </span>
                    </span>
                  </TD>
                  <TD className="hidden sm:table-cell">{cadansLabel(r.cadans)}</TD>
                  <TD>
                    <Badge color="amber">
                      {watMist({
                        timesheetOntvangen: r.timesheetOntvangen,
                        factuurOntvangen: r.factuurOntvangen,
                        factuurNvt: r.factuurNvt,
                        vastgelegd: false,
                        inkoopStatus: null,
                        verkoopStatus: null,
                      })
                        .filter((s) => s === "Urenstaat" || s === "Factuur freelancer")
                        .join(" + ")
                        .toLowerCase() || "niets"}
                    </Badge>
                  </TD>
                  <TD className="hidden md:table-cell">{r.periodeLabel}</TD>
                  <TD>
                    <span className="flex flex-wrap items-center justify-end gap-2">
                      <Actie href={link({ mail: r.key })} title={`De herinneringsmail voor ${r.naam}`}>
                        <Mail className="h-3.5 w-3.5" /> Bekijk mail
                      </Actie>
                      <NogNiet
                        variant="primary"
                        title="Versturen kan pas als de herinnering live gaat — v2 kijkt alleen mee."
                      >
                        <Send className="h-3.5 w-3.5" /> Versturen
                      </NogNiet>
                    </span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        {voorbeeld && gekozen && (
          <div className="border-t border-ink-100 bg-ink-50 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="flex-1 text-[13px] font-semibold text-ink-900">
                Herinnering (concept) · {gekozen.naam}
              </h3>
              <Actie href={link({ mail: undefined })}>Sluiten</Actie>
            </div>
            <div className="mt-3 rounded-lg border border-ink-200 bg-white p-4 text-[13px] leading-relaxed text-ink-700">
              <dl className="grid gap-x-4 gap-y-1 border-b border-ink-100 pb-3 sm:grid-cols-[5rem_1fr]">
                <dt className="text-ink-400">Van</dt>
                <dd className="text-ink-900">{HERINNERING_AFZENDER}</dd>
                <dt className="text-ink-400">Onderwerp</dt>
                <dd className="font-medium text-ink-900">{voorbeeld.subject}</dd>
              </dl>
              <p className="mt-3 font-semibold text-ink-900">{voorbeeld.content.heading}</p>
              <p className="mt-2">{voorbeeld.content.greeting}</p>
              {voorbeeld.content.paragraphs?.map((p) => (
                <p key={p} className="mt-2">
                  {p}
                </p>
              ))}
              <dl className="mt-3 grid gap-x-4 gap-y-1 border-t border-ink-100 pt-3 sm:grid-cols-[5rem_1fr]">
                {voorbeeld.content.summary?.map((s) => (
                  <React.Fragment key={s.label}>
                    <dt className="text-ink-400">{s.label}</dt>
                    <dd className="text-ink-900">{s.value}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Actie href={echt ? "/facturatie/herinnering" : null}>
                Bekijk de echte opmaak
              </Actie>
              <NogNiet variant="primary" title="Versturen kan pas als de herinnering live gaat.">
                <Send className="h-3.5 w-3.5" /> Versturen
              </NogNiet>
            </div>
          </div>
        )}
      </Card>

      {/* Blok 2: wie levert wanneer in, en wat is er al binnen. */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 p-4">
          <CalendarCheck className="h-4 w-4 shrink-0 text-brand-600" />
          <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">Wie levert wanneer</h2>
          <span className="hidden text-xs text-ink-400 sm:block">ritme volgt het facturatieritme van de klant</span>
        </div>
        {rijen.length === 0 ? (
          <EmptyState
            className="border-0"
            icon={<Inbox className="h-6 w-6" />}
            title="Niemand geplaatst in deze week"
            description="Er loopt in deze week geen plaatsing, dus er hoeft ook niets ingeleverd te worden."
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Persoon</TH>
                <TH>Ritme</TH>
                <TH className="hidden md:table-cell">Periode</TH>
                <TH>Timesheet</TH>
                <TH>Factuur</TH>
                <TH className="text-right">Dossier</TH>
              </TR>
            </THead>
            <TBody>
              {rijen.map((r) => (
                <TR key={r.key}>
                  <TD>
                    <span className="flex items-center gap-2.5">
                      <PersoonVierkant naam={r.naam} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink-900">{r.naam}</span>
                        <span className="block truncate text-xs text-ink-400">
                          {r.klantNaam ?? "geen klant gekoppeld"}
                        </span>
                      </span>
                    </span>
                  </TD>
                  <TD>
                    <Badge>{cadansLabel(r.cadans)}</Badge>
                  </TD>
                  <TD className="hidden md:table-cell">{r.periodeLabel}</TD>
                  <TD>
                    <Stuk status={r.timesheetOntvangen ? "binnen" : "wacht"} />
                  </TD>
                  <TD>
                    <Stuk
                      status={r.factuurNvt ? "nvt" : r.factuurOntvangen ? "binnen" : "wacht"}
                    />
                  </TD>
                  <TD className="text-right">
                    <Actie href={echt ? r.href : null}>Bekijk</Actie>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <AppIcon name="tray" size={18} />
        <span>
          Het ritme per persoon (elke N weken, half jaar) en de keuze
          &ldquo;automatisch versturen&rdquo; krijgen hun eigen plek in de database bij de overstap;
          tot die tijd volgt het ritme de klant en klik je zelf op versturen. Zie{" "}
          <code className="text-ink-500">docs/processen/A1-week-verwerken.md</code>.
        </span>
      </p>
    </div>
  );
}
