import * as React from "react";
import { ArrowDownToLine, BellRing, Landmark, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { groepeerOpenstaand, openstaandTotaal, type OpenGroep, type OpenRegel } from "@/lib/facturatie-flow";
import { testTeBetalen, testTeOntvangen } from "@/lib/facturatie-testdata";
import { payableReceivedInvoices } from "@/lib/betalingen";
import { vervalLabel } from "@/lib/facturatie-lijsten";
import { cn, formatCurrency } from "@/lib/utils";
import { Actie, BronSchakelaar, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// STAP 5 — OPENSTAAND (proces A4).
//
// Twee kolommen, twee vragen: wie moet ONS nog betalen (open verkoopfacturen
// per klant) en wie moeten WIJ nog betalen (goedgekeurde freelancerfacturen
// per ZZP'er). Beide op dezelfde regel gesorteerd: wat het eerst vervalt
// bovenaan, dus wat te laat is staat automatisch boven.
//
// Groeperen, optellen en sorteren doet de pure functie `groepeerOpenstaand`;
// dit scherm haalt alleen op en zet het neer.
// ---------------------------------------------------------------------------

export const metadata = { title: "Openstaand" };
export const dynamic = "force-dynamic";

const TOON: Record<"rood" | "oranje" | "grijs" | "groen", string> = {
  rood: "font-medium text-red-700",
  oranje: "font-medium text-amber-700",
  grijs: "text-ink-400",
  groen: "text-emerald-700",
};

/** Eén kolom: kop, de groepen, en een voet met het totaal. */
function Kolom({
  titel,
  uitleg,
  icon,
  groepen,
  wie,
  now,
  voet,
  leeg,
}: {
  titel: string;
  uitleg: string;
  icon: React.ReactNode;
  groepen: OpenGroep[];
  /** Kop van de eerste kolom: "Klant" of "ZZP'er". */
  wie: string;
  now: Date;
  voet: React.ReactNode;
  leeg: string;
}) {
  const totaal = openstaandTotaal(groepen);
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-4">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600 [&_svg]:h-4 [&_svg]:w-4">
          {icon}
        </span>
        <h2 className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-ink-900">{titel}</span>
          <span className="block text-xs text-ink-400">{uitleg}</span>
        </h2>
        {totaal.teLaat > 0 && (
          <Badge color="red">{totaal.teLaat === 1 ? "1 te laat" : `${totaal.teLaat} te laat`}</Badge>
        )}
      </div>
      {groepen.length === 0 ? (
        <p className="px-4 py-6 text-[13px] text-ink-400">{leeg}</p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{wie}</TH>
              <TH className="hidden sm:table-cell text-right">Facturen</TH>
              <TH className="text-right">Bedrag</TH>
              <TH>Eerste vervaldatum</TH>
            </TR>
          </THead>
          <TBody>
            {groepen.map((g) => {
              const label = vervalLabel(g.eerste, false, now);
              return (
                <TR key={g.naam}>
                  <TD>
                    <span className="flex items-center gap-2.5">
                      <PersoonVierkant naam={g.naam} size="sm" />
                      <span className="min-w-0 truncate font-medium text-ink-900">{g.naam}</span>
                    </span>
                  </TD>
                  <TD className="hidden sm:table-cell text-right">{g.aantal}</TD>
                  <TD className="text-right font-medium text-ink-900">{formatCurrency(g.bedrag)}</TD>
                  <TD>
                    <span className={cn("text-[13px]", TOON[label.toon])}>{label.tekst}</span>
                    {g.teLaat > 0 && g.aantal > 1 && (
                      <span className="block text-xs text-red-700">
                        {g.teLaat} van {g.aantal} te laat
                      </span>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-ink-100 p-4">
        <span className="min-w-0 flex-1 text-[13px] text-ink-500">
          {totaal.aantal === 1 ? "1 factuur" : `${totaal.aantal} facturen`} ·{" "}
          <strong className="font-semibold tabular-nums text-ink-900">{formatCurrency(totaal.bedrag)}</strong>
        </span>
        {voet}
      </div>
    </Card>
  );
}

export default async function OpenstaandPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const now = new Date();

  let teOntvangen: OpenRegel[];
  let teBetalen: OpenRegel[];
  if (echt) {
    const [verkoop, payables] = await Promise.all([
      db.invoice.findMany({
        where: { status: { in: ["SENT", "OVERDUE"] } },
        select: { total: true, dueDate: true, client: { select: { companyName: true } } },
      }),
      payableReceivedInvoices(),
    ]);
    teOntvangen = verkoop.map((f) => ({ groep: f.client.companyName, bedrag: f.total, vervalt: f.dueDate }));
    teBetalen = payables.map((p) => ({ groep: p.consultantName, bedrag: p.total, vervalt: p.executionDate }));
  } else {
    teOntvangen = testTeOntvangen(now);
    teBetalen = testTeBetalen(now);
  }

  const ontvangen = groepeerOpenstaand(teOntvangen, now);
  const betalen = groepeerOpenstaand(teBetalen, now);
  const totOntvangen = openstaandTotaal(ontvangen);
  const totBetalen = openstaandTotaal(betalen);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Openstaand"
        description="Wie moet ons nog betalen en wie moeten wij nog betalen. Wat het eerst vervalt staat bovenaan, dus wat te laat is staat boven."
        actions={<BronSchakelaar basePath="/facturatie/openstaand" echt={echt} />}
      />

      {!echt && <TestmodusBalk />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Te ontvangen"
          value={formatCurrency(totOntvangen.bedrag)}
          sub="van klanten"
          icon={<ArrowDownToLine />}
          accent="green"
        />
        <StatCard
          label="Te betalen"
          value={formatCurrency(totBetalen.bedrag)}
          sub="aan freelancers"
          icon={<Wallet />}
          accent="amber"
        />
        <StatCard
          label="Saldo"
          value={formatCurrency(Math.round((totOntvangen.bedrag - totBetalen.bedrag) * 100) / 100)}
          sub="te ontvangen − te betalen"
          icon={<Landmark />}
          accent="brand"
        />
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2 xl:items-start">
        <Kolom
          titel="Te ontvangen"
          uitleg="verstuurde verkoopfacturen die nog niet betaald zijn"
          icon={<ArrowDownToLine />}
          groepen={ontvangen}
          wie="Klant"
          now={now}
          leeg="Niets openstaand: alle verstuurde facturen zijn betaald."
          voet={
            <Actie href={echt ? "/facturatie/verkoop?tab=telaat" : null} title="De te late facturen met de herinneringsknop">
              <BellRing className="h-3.5 w-3.5" /> Herinneringen
            </Actie>
          }
        />
        <Kolom
          titel="Te betalen"
          uitleg="goedgekeurde freelancerfacturen, 30 dagen na factuurdatum"
          icon={<Wallet />}
          groepen={betalen}
          wie="ZZP'er"
          now={now}
          leeg="Geen goedgekeurde freelancerfactuur open."
          voet={
            <Actie href={echt ? "/facturatie/inkoop" : null} title="De betaallijst met de SEPA-export">
              <Landmark className="h-3.5 w-3.5" /> Naar Betalen
            </Actie>
          }
        />
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <AppIcon name="rapport" size={18} />
        <span>
          Dit overzicht kijkt alleen mee. Een herinnering naar een klant en een betaling aan een
          freelancer gaan alleen vanaf hun eigen scherm, na een bewuste klik.
        </span>
      </p>
    </div>
  );
}
