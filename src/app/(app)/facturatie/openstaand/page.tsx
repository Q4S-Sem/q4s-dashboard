import { echteFacturatie } from "@/lib/livegang";
import * as React from "react";
import { AlertTriangle, ArrowDownToLine, BellRing, Landmark, Phone, Upload, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ActieCel, ActieKop } from "@/components/ui/acties";
import { db } from "@/lib/db";
import { groepeerOpenstaand, openstaandTotaal, type OpenGroep, type OpenRegel } from "@/lib/facturatie-flow";
import { testTeBetalen, testTeOntvangen } from "@/lib/facturatie-testdata";
import { payableReceivedInvoices } from "@/lib/betalingen";
import { telHref } from "@/lib/contact-link";
import { vervalLabel } from "@/lib/facturatie-lijsten";
import { cn, formatCurrency } from "@/lib/utils";
import { Actie, BronSchakelaar, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// FACTURATIE · OPENSTAAND (proces A4).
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
  acties,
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
  /** Vaste actieknoppen per regel (elk een eigen cel, uitlijnregel). */
  acties?: (g: OpenGroep) => React.ReactNode[];
}) {
  const aantalActies = acties && groepen.length ? acties(groepen[0]).length : 0;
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
              {aantalActies > 0 && <ActieKop aantal={aantalActies} />}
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
                  {acties?.(g).map((a, i) => <ActieCel key={i}>{a}</ActieCel>)}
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
  const echt = echteFacturatie(sp.bron);
  const now = new Date();

  let teOntvangen: OpenRegel[];
  let teBetalen: OpenRegel[];
  if (echt) {
    const [verkoop, payables] = await Promise.all([
      db.invoice.findMany({
        where: { status: { in: ["SENT", "OVERDUE"] } },
        select: { id: true, total: true, dueDate: true, client: { select: { companyName: true, phone: true } } },
      }),
      payableReceivedInvoices(),
    ]);
    teOntvangen = verkoop.map((f) => ({
      groep: f.client.companyName,
      bedrag: f.total,
      vervalt: f.dueDate,
      telefoon: f.client.phone,
      id: f.id,
    }));
    teBetalen = payables.map((p) => ({ groep: p.consultantName, bedrag: p.total, vervalt: p.executionDate }));
  } else {
    teOntvangen = testTeOntvangen(now);
    teBetalen = testTeBetalen(now);
  }

  const ontvangen = groepeerOpenstaand(teOntvangen, now);
  const betalen = groepeerOpenstaand(teBetalen, now);
  const totOntvangen = openstaandTotaal(ontvangen);
  const totBetalen = openstaandTotaal(betalen);
  const binnen30 = (r: OpenRegel) => !r.vervalt || r.vervalt.getTime() <= now.getTime() + 30 * 86_400_000;
  const som = (rs: OpenRegel[]) => rs.filter(binnen30).reduce((s, r) => s + r.bedrag, 0);
  const saldo30 = Math.round((som(teOntvangen) - som(teBetalen)) * 100) / 100;
  const teLaatBedrag = teOntvangen.filter((r) => r.vervalt && r.vervalt < now).reduce((s, r) => s + r.bedrag, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Openstaand"
        description="Wie moet ons nog betalen en wie moeten wij nog betalen. Bankafschrift inlezen zet alles in één keer op betaald."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Het inlezen zelf staat op Inkoop: één plek voor de voorstellen én
                de knop die de aangevinkte regels afboekt. */}
            <Actie
              href={echt ? "/facturatie/inkoop?bron=echt&bank=1" : null}
              title={
                echt
                  ? "Een CAMT.053-afschrift inlezen op Inkoop; je ziet eerst de voorstellen en bepaalt zelf wat er op betaald gaat"
                  : "In Testmodus wordt er niets afgeboekt — schakel naar Echte gegevens."
              }
            >
              <Upload className="h-3.5 w-3.5" /> Bankafschrift inlezen
            </Actie>
            <BronSchakelaar basePath="/facturatie/openstaand" echt={echt} />
          </div>
        }
      />

      {!echt && <TestmodusBalk />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Te ontvangen"
          value={formatCurrency(totOntvangen.bedrag)}
          sub="van klanten"
          icon={<ArrowDownToLine />}
          accent="green"
        />
        <StatCard
          label="Te laat"
          value={formatCurrency(teLaatBedrag)}
          sub={totOntvangen.teLaat === 1 ? "1 factuur" : `${totOntvangen.teLaat} facturen`}
          icon={<AlertTriangle />}
          accent={teLaatBedrag > 0 ? "red" : "slate"}
        />
        <StatCard
          label="Te betalen"
          value={formatCurrency(totBetalen.bedrag)}
          sub="aan freelancers"
          icon={<Wallet />}
          accent="amber"
        />
        <StatCard
          label="Saldo komende 30 dagen"
          value={formatCurrency(saldo30)}
          sub="ontvangen − betalen"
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
            // /facturatie/facturen stuurt door naar Inkoop (next.config.ts) — dit
            // gaat over VERKOOP, dus rechtstreeks naar die lijst.
            <Actie href={echt ? "/facturatie/verkoop?bron=echt" : null} title="De verkoopfacturen, met de te late bovenaan">
              Te late facturen bekijken
            </Actie>
          }
          acties={(g) => [
            <Actie
              key="bel"
              href={echt ? telHref(g.telefoon) : null}
              title={
                !echt
                  ? "In Testmodus staan er geen echte nummers — schakel naar Echte gegevens."
                  : g.telefoon
                    ? `${g.naam} bellen op ${g.telefoon}`
                    : `Er staat geen telefoonnummer bij ${g.naam} — vul dat aan in het klantdossier`
              }
            >
              <Phone className="h-3.5 w-3.5" /> Bellen
            </Actie>,
            g.teLaat > 0 ? (
              // Naar de factuur die het lángst te laat is: daar staat de knop die
              // de herinnering verstuurt, met bevestiging en de PDF erbij.
              <Actie
                key="her"
                href={echt && g.langstTeLaatId ? `/facturatie/verkoop/${g.langstTeLaatId}` : null}
                variant="primary"
                title={
                  echt
                    ? `De langst te late factuur van ${g.naam} openen om de betalingsherinnering te versturen`
                    : "In Testmodus wordt er niemand gemaild — schakel naar Echte gegevens."
                }
              >
                <BellRing className="h-3.5 w-3.5" /> Herinnering
              </Actie>
            ) : null,
          ]}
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
            <Actie href={echt ? "/facturatie?bron=echt&stap=betalen" : "/facturatie?stap=betalen"} title="Deze week › Betalen, met het SEPA-bestand">
              <Landmark className="h-3.5 w-3.5" /> Naar betalen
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
