import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownToLine, ArrowRight, CheckCircle2, SearchCheck, TrendingUp, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import {
  eersteStap,
  geldTegels,
  groepeerOpenstaand,
  inleverStand,
  openstaandTotaal,
  stapStatus,
  teBeslissen,
  verzendStand,
  type StapKey,
} from "@/lib/facturatie-flow";
import {
  TEST_CONCEPTEN,
  TEST_INLEVER_ROWS,
  TEST_MARGE_REGELS,
  TEST_OPEN_VERKOOP,
  TEST_WEEK_ROWS,
  testPayables,
  testTeBetalen,
  testTeOntvangen,
} from "@/lib/facturatie-testdata";
import { getWeekOverview, resolveWeek, verwerkDag, type WeekRow } from "@/lib/facturatie-week";
import { payableReceivedInvoices } from "@/lib/betalingen";
import { verzendControle } from "@/lib/verzendcontrole";
import { formatCurrency } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { WeekStrip } from "./WeekStrip";
import { BronSchakelaar, TestmodusBalk } from "./TestBron";
import { conceptFacturen } from "./concepten";

// ---------------------------------------------------------------------------
// DE FACTURATIE-HUB (/facturatie) — het overzicht waarmee de week begint.
//
// Vier cijfers boven, daaronder de vijf stappen in de volgorde waarin je ze
// doet: Inleveren → Uitzonderingen → Versturen → Betalen → Openstaand. De balk
// "Begin hier" wijst naar de eerste stap waar werk ligt, zodat je nooit zelf
// hoeft te zoeken waar je moet beginnen.
//
// Dit scherm KIJKT alleen: elke knop is een link naar de stap (of, in
// Testmodus, dood). Er wordt hier niets opgeslagen, verstuurd of betaald, en
// geen enkel bedrag zelf uitgerekend — dat doen de pure functies in
// src/lib/facturatie-flow.ts.
//
// Standaard staat de pagina in TESTMODUS (voorbeeldgegevens uit
// src/lib/facturatie-testdata.ts); `?bron=echt` laat de echte week zien.
// ---------------------------------------------------------------------------

export const metadata = { title: "Facturatie" };
export const dynamic = "force-dynamic";

/** Het illustratie-icoon per stap (zie `src/components/ui/app-icon.tsx`). */
const STAP_ICOON: Record<StapKey, AppIconName> = {
  inleveren: "tray",
  uitzonderingen: "search",
  versturen: "send",
  betalen: "coins",
  openstaand: "rapport",
};

/** Waar de knop van een stap naartoe gaat. */
const STAP_HREF: Record<StapKey, string> = {
  inleveren: "/facturatie/inleveren",
  uitzonderingen: "/facturatie/uitzonderingen",
  versturen: "/facturatie/versturen",
  betalen: "/facturatie/inkoop",
  openstaand: "/facturatie/openstaand",
};

/** De woorden op de knop — "Betalen" is al een werkwoord, "Openstaand" niet. */
const STAP_KNOP: Record<StapKey, string> = {
  inleveren: "Naar Inleveren",
  uitzonderingen: "Afhandelen",
  versturen: "Naar Versturen",
  betalen: "Naar Betalen",
  openstaand: "Bekijk openstaand",
};

/**
 * Parameters die bij het OUDE weekoverzicht horen: de uitkomst van zijn acties
 * (zie `actions.ts`, dat nog naar /facturatie terugstuurt) en zijn filters (het
 * dashboard en de meldingen linken daarmee naar binnen). Komt er zo'n parameter
 * binnen, dan hoort hij op het scherm dat hem kent — niet op de hub.
 */
const OUDE_RESULTATEN = [
  "filter",
  "q",
  "verwerkt",
  "facturen",
  "overgeslagen",
  "gekoppeld",
  "verwijderd",
  "weg",
  "fout",
  "allesklaar",
  "klaar",
  "factuur",
  "verzameld",
  "tab",
] as const;

/** De marge-regels van de echte week: de uren naast de tarieven van de plaatsing. */
async function margeVanPlaatsingen(rows: WeekRow[]) {
  const ids = rows.flatMap((r) => (r.placementId ? [r.placementId] : []));
  if (ids.length === 0) return [];
  const tarieven = await db.placement.findMany({
    where: { id: { in: ids } },
    select: { id: true, costRate: true, chargeRate: true },
  });
  const perPlaatsing = new Map(tarieven.map((t) => [t.id, t]));
  return rows.flatMap((r) => {
    const t = r.placementId ? perPlaatsing.get(r.placementId) : undefined;
    return t ? [{ uren: r.uren, costRate: t.costRate, chargeRate: t.chargeRate }] : [];
  });
}

/** Alles wat de hub nodig heeft, uit de database. Haalt alleen op. */
async function echteBron(rows: WeekRow[]) {
  const [verkoop, payables, marge, concepten] = await Promise.all([
    db.invoice.findMany({
      where: { status: { in: ["SENT", "OVERDUE"] } },
      select: { total: true, status: true, dueDate: true, client: { select: { companyName: true } } },
    }),
    payableReceivedInvoices(),
    margeVanPlaatsingen(rows),
    conceptFacturen(),
  ]);
  return {
    verkoop: verkoop.map((f) => ({ total: f.total, status: f.status })),
    payables,
    marge,
    concepten,
    teOntvangen: verkoop.map((f) => ({ groep: f.client.companyName, bedrag: f.total, vervalt: f.dueDate })),
    teBetalen: payables.map((r) => ({ groep: r.consultantName, bedrag: r.total, vervalt: r.executionDate })),
  };
}

/** Dezelfde gegevens, verzonnen — zodat Testmodus exact dezelfde som maakt. */
function testBron(now: Date) {
  return {
    verkoop: [...TEST_OPEN_VERKOOP],
    payables: testPayables(now),
    marge: [...TEST_MARGE_REGELS],
    concepten: TEST_CONCEPTEN,
    teOntvangen: testTeOntvangen(now),
    teBetalen: testTeBetalen(now),
  };
}

export default async function FacturatieHub({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;

  // "Week verwerken" is verhuisd, maar zijn acties, het dashboard en de
  // meldingen sturen je nog naar /facturatie. Komt zo'n parameter binnen, dan
  // hoort hij op het scherm dat hem kent: doorsturen, parameters en al.
  if (OUDE_RESULTATEN.some((k) => sp[k] !== undefined)) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v !== undefined && k !== "bron") q.set(k, v);
    const qs = q.toString();
    redirect(qs ? `/facturatie/week-verwerken?${qs}` : "/facturatie/week-verwerken");
  }

  const echt = sp.bron === "echt";
  const now = new Date();

  // Zonder gekozen week: de verwerkweek = vorige week (net als Week verwerken).
  const overzicht = echt ? await getWeekOverview(sp.week, now) : null;
  const week = overzicht?.week ?? resolveWeek(sp.week, sp.week ? now : verwerkDag(now));
  const rows: WeekRow[] = overzicht?.rows ?? TEST_WEEK_ROWS;

  const bron = echt ? await echteBron(rows) : testBron(now);

  const tegels = geldTegels({
    verkoop: bron.verkoop,
    inkoop: bron.payables.map((p) => ({ amount: p.total, status: p.status })),
    marge: bron.marge,
  });

  // De vijf stappen: alle getallen komen uit dezelfde pure functies die de
  // stap-pagina's zelf gebruiken, dus de teller en de lijst kunnen niet botsen.
  const inleverRijen = echt ? rows.filter((r) => r.placementId) : TEST_INLEVER_ROWS;
  const standen = bron.concepten.map((c) => verzendStand(verzendControle(c.invoer)));
  const ontvangen = openstaandTotaal(groepeerOpenstaand(bron.teOntvangen, now));
  const betalen = openstaandTotaal(groepeerOpenstaand(bron.teBetalen, now));
  const uitzonderingAantal = teBeslissen(rows).length;

  const stappen = stapStatus({
    inleveren: inleverStand(inleverRijen),
    uitzonderingen: uitzonderingAantal,
    versturen: {
      klaar: standen.filter((s) => s.mag).length,
      geblokkeerd: standen.filter((s) => !s.mag).length,
    },
    betalen: { open: betalen.aantal, teLaat: betalen.teLaat },
    openstaand: { bedrag: ontvangen.bedrag, teLaat: ontvangen.teLaat },
  });
  const begin = eersteStap(stappen);

  // Testmodus reist mee naar de nieuwe stappen; "Betalen" is de bestaande
  // inkooplijst en kent die schakelaar niet, dus die krijgt hem ook niet.
  const stapHref = (key: StapKey) =>
    echt && key !== "betalen" ? `${STAP_HREF[key]}?bron=echt` : STAP_HREF[key];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Facturatie"
        description={`Week ${week.isoWeek} · ${week.bereik} — wat klopt gaat vanzelf door. Jij kijkt naar de afwijkingen en klikt op versturen of betalen.`}
        actions={<BronSchakelaar basePath="/facturatie" echt={echt} extra={{ week: sp.week }} />}
      />

      {!echt && <TestmodusBalk />}

      <WeekStrip
        huidig={week.key}
        vandaag={ymd(now)}
        basePath="/facturatie"
        extra={{ bron: echt ? "echt" : undefined }}
      />

      {/* Begin hier: de eerste stap met werk. Niets te doen = één groene regel. */}
      {begin ? (
        <Link
          href={stapHref(begin.key)}
          className="group flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 transition-colors hover:border-brand-600 sm:flex-row sm:items-center"
        >
          <AppIcon name={STAP_ICOON[begin.key]} size={34} animate />
          <span className="min-w-0 flex-1">
            <span className="block text-[11.5px] font-semibold uppercase tracking-[0.05em] text-brand-700">
              Begin hier
            </span>
            <span className="block text-[15px] font-semibold text-ink-900">
              {begin.titel}
            </span>
            <span className="block text-[13px] text-ink-600">{begin.regel}</span>
          </span>
          <span className={buttonVariants({ size: "sm", className: "w-full shrink-0 sm:w-auto" })}>
            {STAP_KNOP[begin.key]} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      ) : (
        <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Niets te doen in week {week.isoWeek}. Alles is binnen, nagekeken, verstuurd en betaald.</span>
        </p>
      )}

      {/* De cijferstrook: vier getallen, verder niets. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Te ontvangen"
          value={formatCurrency(tegels.teOntvangen)}
          sub="van klanten"
          icon={<ArrowDownToLine />}
          accent="green"
        />
        <StatCard
          label="Te betalen"
          value={formatCurrency(tegels.teBetalen)}
          sub="aan freelancers"
          icon={<Wallet />}
          accent="amber"
        />
        <StatCard
          label={`Marge week ${week.isoWeek}`}
          value={formatCurrency(tegels.marge)}
          sub="uren × (verkoop − inkoop)"
          icon={<TrendingUp />}
          accent="brand"
        />
        <StatCard
          label="Uitzonderingen"
          value={uitzonderingAantal}
          sub={uitzonderingAantal === 1 ? "week te beslissen" : "weken te beslissen"}
          icon={<SearchCheck />}
          accent={uitzonderingAantal > 0 ? "red" : "slate"}
        />
      </div>

      {/* De vijf stappen, in werkvolgorde. Op een telefoon onder elkaar. */}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {stappen.map((stap, i) => (
          <Card key={stap.key} className="group flex min-w-0 flex-col gap-3 p-4">
            <div className="flex min-w-0 items-start gap-3">
              <AppIcon name={STAP_ICOON[stap.key]} size={34} animate />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
                  <span className="text-ink-300 tabular-nums">{i + 1}.</span>
                  <span className="truncate">{stap.titel}</span>
                  {stap.werk && (
                    <Badge color={stap.key === "uitzonderingen" ? "red" : "amber"}>{stap.aantal}</Badge>
                  )}
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-600">{stap.regel}</p>
              </div>
            </div>
            <Link
              href={stapHref(stap.key)}
              className={buttonVariants({
                variant: stap.werk ? "primary" : "outline",
                size: "sm",
                className: "mt-auto w-full",
              })}
            >
              {STAP_KNOP[stap.key]} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>
        ))}
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Dit overzicht kijkt alleen mee. Niets bereikt een klant, een freelancer of de bank zonder dat
          je daar zelf op <strong className="font-semibold text-ink-600">Versturen</strong> of{" "}
          <strong className="font-semibold text-ink-600">SEPA-batch</strong> klikt. De oude weg blijft
          bestaan onder{" "}
          <Link href="/facturatie/week-verwerken" className="font-semibold text-ink-600 underline underline-offset-2">
            Week verwerken (oud)
          </Link>
          .
        </span>
      </p>
    </div>
  );
}
