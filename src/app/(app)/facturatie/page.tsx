import { echteFacturatie, productie } from "@/lib/livegang";
import { currentUser } from "@/lib/session";
import * as React from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { db } from "@/lib/db";
import {
  cadansVanKlant,
  eersteStap,
  inleverStand,
  STAP_LABEL,
  stapStatus,
  teBeslissen,
  uitzonderingen,
  verzendStand,
  type InleverRij,
} from "@/lib/facturatie-flow";
import { TEST_CONCEPTEN, TEST_INLEVER_ROWS, TEST_OPGEPAKT, TEST_WEEK, TEST_WEEK_ROWS, testPayables } from "@/lib/facturatie-testdata";
import { getWeekOverview, opgepaktPerPlaatsing, resolveWeek, type WeekRow } from "@/lib/facturatie-week";
import { periodeVan } from "@/lib/factuur-periode";
import { payableReceivedInvoices, ZZP_PAYMENT_TERM_DAYS, type PayableRow } from "@/lib/betalingen";
import { betaalAdvies, teBetalen } from "@/lib/zzp-betalen";
import { verzendControle } from "@/lib/verzendcontrole";
import { cn, formatCurrency } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { Weekcontrole } from "./Weekcontrole";
import { WeekStrip } from "./WeekStrip";
import { Actie, BronSchakelaar, TestmodusBalk, bronHref } from "./TestBron";
import { UploadPaneel } from "./UploadPaneel";
import { conceptFacturen } from "./concepten";
import { LijstBetalen, LijstBinnen, LijstControleren, LijstVersturen } from "./DezeWeekLijsten";

// ---------------------------------------------------------------------------
// FACTURATIE · DEZE WEEK (/facturatie) — van urenstaat tot betaling op één scherm.
//
// Bovenaan de stappenbalk Binnen → Controleren → Versturen → Betalen met
// tellers; eronder de lijst van de gekozen stap (`?stap=`). Zonder keuze opent
// de eerste stap waar werk ligt. Alle tellingen komen uit de pure functies in
// src/lib; dit scherm haalt alleen op en toont.
//
// Standaard TESTMODUS (src/lib/facturatie-testdata.ts); `?bron=echt` = echte week,
// nog steeds alleen lezen (v2: ALLEEN_LEZEN in src/proxy.ts).
// ---------------------------------------------------------------------------

export const metadata = { title: "Deze week" };
export const dynamic = "force-dynamic";

type Stap = keyof typeof STAP_LABEL;
const STAPPEN = Object.keys(STAP_LABEL) as Stap[];

/** Testmodus: één factuur met een ander IBAN dan het dossier, zodat de blokkade te zien is. */
const TEST_IBAN_OP_FACTUUR: Record<string, string> = { "test-inkoop-2": "NL91INGB0001234567" };

/** De Binnen-regels van de echte week, met het ritme van de klant erbij. */
async function echteInleverRijen(rows: WeekRow[], monday: Date): Promise<InleverRij[]> {
  const ids = rows.flatMap((r) => (r.placementId ? [r.placementId] : []));
  const plaatsingen = ids.length
    ? await db.placement.findMany({
        where: { id: { in: ids } },
        select: { id: true, startDate: true, client: { select: { billingCycle: true } }, consultant: { select: { firstName: true } } },
      })
    : [];
  const per = new Map(plaatsingen.map((p) => [p.id, p]));
  return rows.flatMap((r) => {
    if (!r.placementId) return [];
    const p = per.get(r.placementId);
    const cycle = p?.client?.billingCycle ?? "WEEK";
    return [
      {
        key: r.key,
        naam: r.naam,
        voornaam: p?.consultant.firstName ?? r.naam.split(" ")[0],
        klantNaam: r.klantNaam,
        cadans: cadansVanKlant(cycle, p?.startDate ?? monday),
        periodeLabel: periodeVan(monday, cycle).label,
        timesheetOntvangen: r.timesheetOntvangen,
        factuurOntvangen: r.factuurOntvangen,
        factuurNvt: r.factuurNvt,
        opmerkingen: r.aantalFouten + r.aantalWaarschuwingen,
        isZZP: r.isZZP,
        href: r.href,
        consultantId: r.consultantId,
      },
    ];
  });
}

/** Weken terugkijken naar wat nog niet is vastgelegd (opgespaard insturen). */
const EERDER_WEKEN = 6;

/** Eerdere weken met een plaatsing die nog niet zijn vastgelegd of gefactureerd. */
async function eerdereOpenWeken(monday: Date, now: Date): Promise<InleverRij[]> {
  // ponytail: één weekoverzicht per week (6 zware queries); één gerichte query als dit traag wordt.
  const weken = await Promise.all(
    Array.from({ length: EERDER_WEKEN }, (_, i) =>
      getWeekOverview(resolveWeek(null, new Date(monday.getTime() - (i + 1) * 7 * 86_400_000)).key, now),
    ),
  );
  const rijen = await Promise.all(
    weken.map(async ({ week, rows }) =>
      (await echteInleverRijen(rows.filter((r) => !r.vastgelegd && !r.gefactureerd), week.monday)).map((r) => ({
        ...r,
        key: `${week.key}:${r.key}`,
        periodeLabel: `week ${week.isoWeek}`,
        weekKey: week.key,
      })),
    ),
  );
  return rijen.flat();
}

export default async function DezeWeekPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);
  const broncontrole = productie(process.env.VERCEL_ENV) && (await currentUser())?.role === "ADMIN";
  const now = new Date();
  // Het sleepvlak staat dicht tot je op Uploaden klikt (en alleen bij echte gegevens).
  const toonUpload = echt && sp.upload === "1";

  const overzicht = echt ? await getWeekOverview(sp.week, now) : null;
  const week = overzicht?.week ?? resolveWeek(sp.week || TEST_WEEK, now);
  const rows: WeekRow[] = overzicht?.rows ?? TEST_WEEK_ROWS;

  const [inleverRijen, concepten, payables, bonnen] = echt
    ? await Promise.all([
        echteInleverRijen(rows, week.monday), conceptFacturen(), payableReceivedInvoices(),
        db.expense.count({ where: {
          date: { gte: week.monday, lte: week.sunday }, rebill: true, invoiceLineId: null, status: { not: "REJECTED" },
        }}),
      ])
    : [TEST_INLEVER_ROWS, TEST_CONCEPTEN, testPayables(now), 0];

  // ponytail: betaalafspraak per persoon staat nog niet in de database (A3, livegang) →
  // iedereen 30 dagen; IBAN op de factuur alleen in Testmodus. Echt: Contract.zzpBetaalSoort.
  const ibanOpFactuur = echt ? {} : TEST_IBAN_OP_FACTUUR;
  const betalen = teBetalen(
    payables,
    (p: PayableRow) =>
      betaalAdvies(
        { status: p.status, number: p.number, issueDate: p.issueDate, ibanFactuur: ibanOpFactuur[p.id] ?? null, ibanDossier: p.iban, klant: "nietGekoppeld" },
        { soort: "termijn", dagen: ZZP_PAYMENT_TERM_DAYS },
        now,
      ),
    (p) => p.total,
  );

  const standen = new Map(concepten.map((c) => [c.id, verzendStand(verzendControle(c.invoer))]));
  const klaar = [...standen.values()].filter((s) => s.mag).length;
  const controle = uitzonderingen(rows);
  // Wie welke afwijking heeft opgepakt (één query voor de hele lijst).
  const opgepakt = echt
    ? await opgepaktPerPlaatsing(controle.flatMap((r) => (r.placementId ? [r.placementId] : [])), week.key)
    : TEST_OPGEPAKT;

  const stappen = stapStatus({
    inleveren: inleverStand(inleverRijen),
    uitzonderingen: teBeslissen(rows).length,
    versturen: { klaar, geblokkeerd: concepten.length - klaar },
    betalen: { open: betalen.aantal, teLaat: betalen.regels.filter((r) => r.kiesbaar && r.advies.vervaldatum && r.advies.vervaldatum < now).length },
    openstaand: { bedrag: 0, teLaat: 0 },
  }).filter((s): s is typeof s & { key: Stap } => s.key !== "openstaand");

  const gekozen: Stap = STAPPEN.includes(sp.stap as Stap) ? (sp.stap as Stap) : (eersteStap(stappen)?.key as Stap) ?? "inleveren";
  const eerder = echt && gekozen === "inleveren" ? await eerdereOpenWeken(week.monday, now) : [];
  const stand = inleverStand(inleverRijen);
  const sub: Record<Stap, string> = {
    inleveren: stand.verwacht === 0 ? "niemand verwacht" : `van ${stand.verwacht} binnen`,
    uitzonderingen: `${teBeslissen(rows).length} te beslissen`,
    versturen: formatCurrency(concepten.filter((c) => standen.get(c.id)?.mag).reduce((s, c) => s + c.bedrag, 0)),
    betalen: formatCurrency(betalen.totaal),
  };
  const getal: Record<Stap, string> = {
    inleveren: `${stand.binnen} / ${stand.verwacht}`,
    uitzonderingen: String(controle.length),
    versturen: String(klaar),
    betalen: String(betalen.aantal),
  };
  const href = (stap: Stap) => bronHref("/facturatie", echt, { week: sp.week, stap });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Deze week"
        description={`Week ${week.isoWeek} · ${week.bereik} · Controleer de uren en facturen per plaatsing.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {broncontrole && <Actie href="/facturatie/broncontrole">Broncontrole 2026</Actie>}
            {/* Klappt het sleepvlak open; het uitlezen zelf doet UploadPaneel. */}
            <Actie
              href={echt ? bronHref("/facturatie", echt, { week: sp.week, stap: sp.stap, upload: toonUpload ? undefined : "1" }) : null}
              title={
                echt
                  ? "Urenstaten en ZZP-facturen erbij slepen; ze worden uitgelezen en aan de juiste persoon gekoppeld"
                  : "In Testmodus wordt er niets opgeslagen — schakel naar Echte gegevens."
              }
            >
              <Upload className="h-3.5 w-3.5" /> Uploaden
            </Actie>
            <BronSchakelaar basePath="/facturatie" echt={echt} extra={{ week: sp.week, stap: sp.stap, upload: sp.upload }} />
          </div>
        }
      />

      {!echt && <TestmodusBalk>Dezelfde voorbeelddossiers worden in iedere week getoond.</TestmodusBalk>}

      {toonUpload && <UploadPaneel week={week.key} />}

      <WeekStrip huidig={week.key} vandaag={ymd(now)} basePath="/facturatie" extra={{ bron: echt ? "echt" : undefined, stap: sp.stap }} />

      <Weekcontrole key={week.key} rows={rows} week={week.key} echt={echt} los={overzicht?.losseUploads ?? []} bonnen={bonnen} />
      <nav className="grid grid-cols-2 overflow-hidden rounded-lg border border-ink-200 bg-white md:grid-cols-4" aria-label="Stappen">
        {stappen.map((s, i) => {
          const actief = s.key === gekozen;
          const klaarStap = !s.werk;
          return (
            <Link
              key={s.key}
              href={href(s.key)}
              scroll={false}
              aria-current={actief ? "step" : undefined}
              className={cn(
                "relative flex flex-col gap-1 border-ink-100 px-4 py-3.5 transition-colors hover:bg-ink-50 [&:not(:last-child)]:border-r",
                actief && "bg-brand-50 hover:bg-brand-50 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-brand-600",
              )}
            >
              <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-500">
                <span
                  className={cn(
                    "grid h-5 w-5 place-items-center rounded-full text-[11px]",
                    actief ? "bg-brand-600 text-white" : klaarStap ? "bg-emerald-600 text-white" : "bg-ink-100 text-ink-700",
                  )}
                >
                  {klaarStap && !actief ? "✓" : i + 1}
                </span>
                {STAP_LABEL[s.key]}{(s.key === "versturen" || s.key === "betalen") && " · alle weken"}
              </span>
              <span className="text-[22px] font-semibold tabular-nums text-ink-900">{getal[s.key]}</span>
              <span className="text-[12.5px] text-ink-500">{sub[s.key]}</span>
              {s.key === "inleveren" && stand.verwacht > 0 && (
                <span className="mt-1 h-1 overflow-hidden rounded-full bg-ink-100">
                  <span className="block h-full bg-emerald-600" style={{ width: `${Math.round((stand.binnen / stand.verwacht) * 100)}%` }} />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {gekozen === "inleveren" && <LijstBinnen rijen={inleverRijen} eerder={eerder} weekKey={week.key} echt={echt} />}
      {gekozen === "uitzonderingen" && <LijstControleren rijen={controle} weekKey={week.key} echt={echt} opgepakt={opgepakt} />}
      {gekozen === "versturen" && <LijstVersturen concepten={concepten} standen={standen} weekKey={week.key} echt={echt} />}
      {gekozen === "betalen" && <LijstBetalen regels={betalen.regels} aantal={betalen.aantal} totaal={betalen.totaal} echt={echt} />}

      {!echt && <p className="text-xs text-ink-500">Testmodus · er worden geen facturen verstuurd of betalingen uitgevoerd.</p>}
    </div>
  );
}
