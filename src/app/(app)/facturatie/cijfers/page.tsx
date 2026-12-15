import { echteFacturatie } from "@/lib/livegang";
import { Weekrapport } from "./Weekrapport";
import Link from "next/link";
import { AlertTriangle, ArrowDownToLine, Download, FileSpreadsheet, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { invoicingOverview } from "@/lib/facturatie";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { DashboardChart } from "../../dashboard/DashboardChart";
import { SubmitButton } from "@/components/ui/submit-button";
import { Actie, BronSchakelaar, Melding, NogNiet, TestmodusBalk } from "../TestBron";
import { exportNaarOneDrive } from "./actions";
import RapportagePage from "../rapportage/page";
import KostenPage from "../kosten/page";

// ---------------------------------------------------------------------------
// FACTURATIE · CIJFERS (/facturatie/cijfers) — omzet, marge en kosten.
// Overzicht = kerncijfers + grafiek per maand. De volledige rapportage (btw,
// cashflow, steekproef) en de bedrijfskosten (met toevoegen) staan als tabblad
// eronder; hun oude adressen sturen hierheen door (next.config.ts).
// ---------------------------------------------------------------------------

export const metadata = { title: "Cijfers" };
export const dynamic = "force-dynamic";

const TABS = [
  ["overzicht", "Overzicht"],
  ["weken", "Per week"],
  ["rapportage", "Rapportage"],
  ["kosten", "Bedrijfskosten"],
] as const;

/** Testmodus: twaalf verzonnen maanden, zodat de grafiek er altijd staat. */
function testCijfers() {
  const maanden = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const perMonth = maanden.map((month, i) => {
    const omzet = 110_000 + i * 3_000;
    const inkoop = Math.round(omzet * 0.78);
    return { month, omzet, inkoop, marge: omzet - inkoop };
  });
  const omzet = perMonth.reduce((s, m) => s + m.omzet, 0);
  const marge = perMonth.reduce((s, m) => s + m.marge, 0);
  return { omzet, marge, margePct: Math.round((marge / omzet) * 100), openstaand: 48_210, overdue: 8_510, teBetalen: 29_944, perMonth };
}

export default async function CijfersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab : "overzicht";
  const echt = echteFacturatie(sp.bron);
  // De kerncijfers gaan over dit jaar; de export volgt hetzelfde jaar.
  const jaar = new Date().getFullYear();

  const tabs = (
    <div className={SEGMENT_GROEP}>
      {TABS.map(([k, label]) => (
        <Link key={k} href={`/facturatie/cijfers?tab=${k}${echt ? "&bron=echt" : ""}`} scroll={false} className={segmentVariants(tab === k)}>
          {label}
        </Link>
      ))}
    </div>
  );

  if (tab === "rapportage" || tab === "kosten") {
    const Pagina = tab === "rapportage" ? RapportagePage : KostenPage;
    return (
      <div className="space-y-5">
        {tabs}
        <Pagina searchParams={Promise.resolve(sp)} />
      </div>
    );
  }

  if (tab === "weken") return (
    <div className="space-y-4">
      <PageHeader title="Cijfers" description="Per werkweek · maandag t/m zondag" actions={
        <BronSchakelaar basePath="/facturatie/cijfers" echt={echt} extra={{ tab, week: sp.week }} />
      } />
      {tabs}
      {!echt && <TestmodusBalk />}
      <Weekrapport echt={echt} week={sp.week} />
    </div>
  );

  const c = echt
    ? await invoicingOverview().then((o) => ({
        ...o,
        perMonth: o.perMonth.map((m) => ({ month: m.label, omzet: m.omzet, inkoop: m.inkoop, marge: m.marge })),
      }))
    : testCijfers();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cijfers"
        description="Omzet, marge en wat er openstaat — dit jaar, per maand."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* De download werkt altijd; de cloudmap alleen als er een cloud gekoppeld is. */}
            <Actie
              href={echt ? `/api/facturatie/excel?jaar=${jaar}` : null}
              title="Download het factuuroverzicht als Excel"
            >
              <Download className="h-3.5 w-3.5" /> Excel downloaden
            </Actie>
            {echt ? (
              <form action={exportNaarOneDrive}>
                <input type="hidden" name="jaar" value={jaar} />
                <SubmitButton variant="outline" size="sm" pendingLabel="Wegschrijven…">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel naar OneDrive
                </SubmitButton>
              </form>
            ) : (
              <NogNiet title="In Testmodus wordt er niets weggeschreven — schakel naar Echte gegevens.">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel naar OneDrive
              </NogNiet>
            )}
            <BronSchakelaar basePath="/facturatie/cijfers" echt={echt} extra={{ tab: sp.tab }} />
          </div>
        }
      />
      {tabs}
      {!echt && <TestmodusBalk />}
      {sp.geexporteerd && (
        <Melding toon="groen">
          <strong>{sp.geexporteerd}</strong> staat in de cloudmap onder facturatie/{jaar}. Is er geen
          cloud gekoppeld, dan is hij alleen genoteerd — kijk bij Gegevens › Cloud.
        </Melding>
      )}
      {sp.fout === "geen-rechten" && (
        <Melding toon="rood">Alleen een beheerder kan dit overzicht exporteren (er staan tarieven en marges in).</Melding>
      )}
      {sp.fout === "export" && (
        <Melding toon="rood">Het Excel-bestand kon niet gemaakt worden. Er is niets weggeschreven.</Melding>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Omzet dit jaar" value={formatCurrency(c.omzet)} sub="excl. btw" icon={<TrendingUp />} accent="brand" />
        <StatCard label="Marge" value={formatCurrency(c.marge)} sub={formatPercent(c.margePct)} icon={<TrendingUp />} accent="green" />
        <StatCard label="Te ontvangen" value={formatCurrency(c.openstaand)} sub={`waarvan te laat ${formatCurrency(c.overdue)}`} icon={c.overdue > 0 ? <AlertTriangle /> : <ArrowDownToLine />} accent={c.overdue > 0 ? "red" : "slate"} />
        <StatCard label="Te betalen" value={formatCurrency(c.teBetalen)} sub="aan ZZP'ers" icon={<Wallet />} accent="amber" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Omzet, inkoop en marge per maand</CardTitle>
        </CardHeader>
        <CardContent>
          <DashboardChart data={c.perMonth} />
        </CardContent>
      </Card>
    </div>
  );
}
