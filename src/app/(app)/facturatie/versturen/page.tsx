import * as React from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, FileText, Send, ShieldCheck, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { Textarea } from "@/components/ui/field";
import { Table, TBody, TD, TH, THead, TR, RowLink } from "@/components/ui/table";
import { verzendStand, type ConceptFactuur } from "@/lib/facturatie-flow";
import { TEST_CONCEPTEN } from "@/lib/facturatie-testdata";
import { verzendControle, type ControleStatus } from "@/lib/verzendcontrole";
import { cn, formatCurrency } from "@/lib/utils";
import { BronSchakelaar, NogNiet, Actie, TestmodusBalk } from "../TestBron";
import { conceptFacturen } from "../concepten";

// ---------------------------------------------------------------------------
// STAP 3 — VERSTUREN (proces A2).
//
// Geen factuur meer die terugkomt: elke conceptfactuur gaat eerst door de
// verzendcontrole (src/lib/verzendcontrole.ts) — PO-nummer, t.a.v., uren,
// timesheets, btw, dubbel. Een FOUT blokkeert de verstuurknop; een mens kan
// altijd overrulen mét notitie (dat gebeurt op de factuur zelf).
//
// Links de concepten, rechts het paneel van de gekozen factuur (`?f=<id>`,
// server-rendered — geen klik-logica in de browser). De controle wordt met
// dezelfde pure functie gedraaid in Testmodus en op echte gegevens; de invoer
// voor echte facturen komt uit ../concepten.ts.
// ---------------------------------------------------------------------------

export const metadata = { title: "Versturen" };
export const dynamic = "force-dynamic";

const PUNT_ICOON: Record<ControleStatus, React.ReactNode> = {
  ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />,
  letop: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />,
  fout: <XCircle className="h-4 w-4 shrink-0 text-red-600" />,
};

const PIL: Record<ControleStatus, "green" | "amber" | "red"> = {
  ok: "green",
  letop: "amber",
  fout: "red",
};

export default async function VersturenPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string; f?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";

  const concepten: ConceptFactuur[] = echt ? await conceptFacturen() : TEST_CONCEPTEN;
  const standen = new Map(concepten.map((c) => [c.id, verzendStand(verzendControle(c.invoer))]));
  const klaar = concepten.filter((c) => standen.get(c.id)?.mag);
  const geblokkeerd = concepten.length - klaar.length;

  // Zonder keuze: de eerste factuur die vastloopt — daar ligt het werk.
  const gekozen =
    concepten.find((c) => c.id === sp.f) ??
    concepten.find((c) => !standen.get(c.id)?.mag) ??
    concepten[0] ??
    null;
  const punten = gekozen ? verzendControle(gekozen.invoer) : [];
  const stand = gekozen ? standen.get(gekozen.id)! : null;

  const rijHref = (id: string) =>
    echt ? `/facturatie/versturen?bron=echt&f=${id}` : `/facturatie/versturen?f=${id}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Klaar om te versturen"
        description="Elke factuur is gecontroleerd op wat klanten laat terugsturen: PO-nummer, t.a.v., uren, timesheets, btw, dubbel. Groen gaat in één klik de deur uit; rood blijft staan tot het is opgelost."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NogNiet
              variant="primary"
              title="In v2 gaat er niets naar een klant. Versturen doe je op Verkoopfacturen."
            >
              <Send className="h-3.5 w-3.5" />
              {klaar.length === 1
                ? "Verstuur 1 goedgekeurde factuur"
                : `Verstuur ${klaar.length} goedgekeurde facturen`}
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/versturen" echt={echt} extra={{ f: sp.f }} />
          </div>
        }
      />

      {!echt && <TestmodusBalk />}

      {concepten.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="send" size={28} />}
          title="Geen conceptfacturen"
          description="Een concept ontstaat zodra alle weken van de klantperiode zijn goedgekeurd. Leg eerst de groene weken vast bij Week verwerken."
          action={<Actie href="/facturatie/week-verwerken">Naar Week verwerken (oud)</Actie>}
        />
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start">
          {/* Links: de concepten met hun controle-pil. */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-4">
              <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">
                {concepten.length === 1 ? "1 conceptfactuur" : `${concepten.length} conceptfacturen`}
              </h2>
              <Badge color="green">{klaar.length} klaar</Badge>
              {geblokkeerd > 0 && <Badge color="red">{geblokkeerd} geblokkeerd</Badge>}
            </div>
            <Table>
              <THead>
                <TR>
                  <TH>Persoon · klant</TH>
                  <TH className="hidden sm:table-cell">Periode</TH>
                  <TH className="text-right">Bedrag</TH>
                  <TH>Controle</TH>
                </TR>
              </THead>
              <TBody>
                {concepten.map((c) => {
                  const s = standen.get(c.id)!;
                  return (
                    <TR
                      key={c.id}
                      className={cn("cursor-pointer", c.id === gekozen?.id && "bg-brand-50 hover:bg-brand-50")}
                    >
                      <TD>
                        <RowLink href={rijHref(c.id)}>{c.naam}</RowLink>
                        <span className="block truncate text-xs text-ink-400">{c.klantNaam}</span>
                      </TD>
                      <TD className="hidden sm:table-cell">{c.periodeLabel}</TD>
                      <TD className="text-right font-medium text-ink-900">{formatCurrency(c.bedrag)}</TD>
                      <TD>
                        <Badge color={PIL[s.toon]}>{s.label}</Badge>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </Card>

          {/* Rechts: de verzendcontrole van de gekozen factuur. */}
          {gekozen && stand && (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-4">
                <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" />
                <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">Verzendcontrole</h2>
                <Badge color={PIL[stand.toon]}>{stand.mag ? "mag versturen" : "geblokkeerd"}</Badge>
              </div>
              <p className="border-b border-ink-100 px-4 py-2.5 text-[13px] text-ink-500">
                {gekozen.naam} · {gekozen.klantNaam} · {gekozen.periodeLabel} ·{" "}
                <span className="font-medium text-ink-900">{formatCurrency(gekozen.bedrag)}</span>
              </p>
              <ul className="divide-y divide-ink-100">
                {punten.map((p) => (
                  <li
                    key={p.key}
                    className={cn(
                      "flex items-start gap-2.5 px-4 py-2.5 text-[13px]",
                      p.status === "fout" && "bg-red-50/60",
                    )}
                  >
                    {PUNT_ICOON[p.status]}
                    <span className="min-w-0 flex-1 text-ink-700">{p.tekst}</span>
                  </li>
                ))}
                {gekozen.nietTeBepalen.map((t) => (
                  <li key={t} className="flex items-start gap-2.5 px-4 py-2.5 text-[13px]">
                    <CircleDashed className="h-4 w-4 shrink-0 text-ink-300" />
                    <span className="min-w-0 flex-1 text-ink-400">{t} — niet te bepalen</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 p-4">
                <Actie href={echt && gekozen.href ? `${gekozen.href}/pdf` : null} title="De factuur als PDF">
                  <FileText className="h-3.5 w-3.5" /> Bekijk PDF
                </Actie>
                <Actie href={echt ? gekozen.href : null} title="De factuur openen en aanpassen">
                  Open factuur
                </Actie>
                <NogNiet
                  variant="primary"
                  title={
                    stand.mag
                      ? "In v2 gaat er niets naar een klant. Versturen doe je op de factuur zelf."
                      : "Geblokkeerd door de verzendcontrole: los de fout eerst op."
                  }
                >
                  <Send className="h-3.5 w-3.5" /> Versturen
                </NogNiet>
              </div>
              {!stand.mag && (
                <div className="border-t border-ink-100 bg-ink-50 p-4">
                  <p className="text-[13px] font-semibold text-ink-900">
                    Toch versturen{" "}
                    <span className="font-normal text-ink-400">· notitie verplicht, wordt gelogd</span>
                  </p>
                  <Textarea
                    name="notitie"
                    rows={2}
                    disabled
                    className="mt-2"
                    placeholder="Bijv. klant bevestigde per mail dat het PO-nummer later volgt"
                    aria-label="Notitie bij het overrulen"
                  />
                  <div className="mt-2 flex justify-end">
                    <NogNiet
                      variant="primary"
                      title="Overrulen gebeurt op de factuur zelf; v2 kijkt alleen mee."
                    >
                      Versturen met notitie
                    </NogNiet>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <AppIcon name="send" size={18} />
        <span>
          Dit scherm controleert en kijkt mee; er gaat niets de deur uit. Versturen, aanpassen en
          overrulen gebeurt op de factuur zelf bij Verkoopfacturen — mét notitie en logregel.
        </span>
      </p>
    </div>
  );
}
