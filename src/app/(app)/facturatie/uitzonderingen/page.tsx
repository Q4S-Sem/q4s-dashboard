import { AlertTriangle, Mail, PauseCircle, PencilLine } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { teBeslissen, uitzonderingen } from "@/lib/facturatie-flow";
import { TEST_OPGEPAKT, TEST_WEEK_ROWS } from "@/lib/facturatie-testdata";
import { getWeekOverview, resolveWeek, verwerkDag, type WeekRow } from "@/lib/facturatie-week";
import { formatDate, formatHours } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { WeekStrip } from "../WeekStrip";
import { Actie, BronSchakelaar, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// STAP 2 — UITZONDERINGEN (proces A1).
//
// Wat klopt gaat vanzelf door; hier staat ALLEEN wat een mens moet beslissen.
// Belangrijkste bovenaan, de fout in gewone taal, en per regel drie wegen:
//
//   • Mail ZZP'er   → de bestaande conceptmail op het dossier
//   • Op wacht      → het dossier, waar de pauzeknop de week parkeert
//   • Zelf oplossen → het dossier: document links, velden rechts
//
// De volgorde komt uit de pure functie `uitzonderingen()`; dit scherm bepaalt
// niets zelf en schrijft niets. "Opgepakt door" bestaat nog niet in de
// database (zie docs/processen/A1-week-verwerken.md) en blijft bij echte
// gegevens dus leeg.
// ---------------------------------------------------------------------------

export const metadata = { title: "Uitzonderingen" };
export const dynamic = "force-dynamic";

/** De fouten van een regel als los lijstje, met "+n meer" als er meer zijn. */
function Problemen({ row }: { row: WeekRow }) {
  if (row.problemen.length === 0) {
    return (
      <span className="text-[13px] text-ink-500">
        {row.aantalWaarschuwingen === 1
          ? "1 opmerking om na te lezen"
          : `${row.aantalWaarschuwingen} opmerkingen om na te lezen`}
      </span>
    );
  }
  return (
    <ul className="space-y-0.5 text-[13px] text-ink-700">
      {row.problemen.map((p) => (
        <li key={p} className="flex gap-1.5">
          <span aria-hidden className="text-red-600">
            •
          </span>
          <span className="min-w-0">{p}</span>
        </li>
      ))}
      {row.aantalFouten > row.problemen.length && (
        <li className="text-ink-400">+{row.aantalFouten - row.problemen.length} meer</li>
      )}
    </ul>
  );
}

export default async function UitzonderingenPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; bron?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const now = new Date();

  const overzicht = echt ? await getWeekOverview(sp.week, now) : null;
  const week = overzicht?.week ?? resolveWeek(sp.week, sp.week ? now : verwerkDag(now));
  const rows: WeekRow[] = overzicht?.rows ?? TEST_WEEK_ROWS;

  const rijen = uitzonderingen(rows);
  const beslissen = teBeslissen(rows).length;
  // "Opgepakt door" bestaat alleen in Testmodus — bij echte gegevens is er nog
  // geen kolom om het in te bewaren, dus liever leeg dan verzonnen.
  const opgepakt = echt ? {} : TEST_OPGEPAKT;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Uitzonderingen"
        description={`Week ${week.isoWeek} · ${week.bereik} — alleen de weken waar iets aan de hand is. Belangrijkste bovenaan. Kies per regel één van de drie wegen; de rest gaat vanzelf door.`}
        actions={<BronSchakelaar basePath="/facturatie/uitzonderingen" echt={echt} extra={{ week: sp.week }} />}
      />

      {!echt && <TestmodusBalk />}

      <WeekStrip
        huidig={week.key}
        vandaag={ymd(now)}
        basePath="/facturatie/uitzonderingen"
        extra={{ bron: echt ? "echt" : undefined }}
      />

      {rijen.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="audit" size={28} />}
          title="Geen uitzonderingen. Alles wat binnenkwam klopte."
          description={`Er is in week ${week.isoWeek} niets dat een beslissing nodig heeft. Groene weken gaan vanzelf door naar Versturen.`}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-4">
            <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">
              {rijen.length === 1 ? "1 week wijkt af" : `${rijen.length} weken wijken af`}
            </h2>
            <Badge color={beslissen > 0 ? "red" : "slate"}>
              <AlertTriangle className="mr-1 h-3 w-3" />
              {beslissen === 1 ? "1 beslissing" : `${beslissen} beslissingen`}
            </Badge>
          </div>
          <Table>
            <THead>
              <TR>
                <TH>Persoon</TH>
                <TH className="hidden sm:table-cell text-right">Uren</TH>
                <TH>Wat is er mis</TH>
                <TH className="hidden lg:table-cell">Opgepakt door</TH>
                <TH className="text-right">Wat doe je ermee</TH>
              </TR>
            </THead>
            <TBody>
              {rijen.map((row) => {
                const dossier = echt ? row.href : null;
                return (
                  <TR key={row.key}>
                    <TD>
                      <span className="flex items-center gap-2.5">
                        <PersoonVierkant naam={row.naam} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink-900">{row.naam}</span>
                          <span className="block truncate text-xs text-ink-400">
                            {[row.klantNaam, row.locatie].filter(Boolean).join(" · ") ||
                              "geen klant gekoppeld"}
                          </span>
                        </span>
                      </span>
                    </TD>
                    <TD className="hidden sm:table-cell text-right">
                      {row.uren === null ? <span className="text-ink-300">—</span> : formatHours(row.uren)}
                    </TD>
                    <TD className="max-w-[22rem]">
                      <Problemen row={row} />
                      <span className="mt-1 flex flex-wrap gap-1">
                        {row.geaccepteerd && <Badge color="slate">Bewust geaccepteerd</Badge>}
                        {row.wachtkamerSinds && (
                          <Badge color="amber">Op wacht sinds {formatDate(row.wachtkamerSinds)}</Badge>
                        )}
                        {row.aantalFouten > 0 && row.aantalWaarschuwingen > 0 && (
                          <Badge color="amber">
                            {row.aantalWaarschuwingen === 1
                              ? "1 opmerking"
                              : `${row.aantalWaarschuwingen} opmerkingen`}
                          </Badge>
                        )}
                      </span>
                    </TD>
                    <TD className="hidden lg:table-cell">
                      {opgepakt[row.key] ? (
                        <span className="flex items-center gap-2">
                          <PersoonVierkant naam={opgepakt[row.key]} size="sm" />
                          <span className="text-[13px] text-ink-700">{opgepakt[row.key]}</span>
                        </span>
                      ) : (
                        <span className="text-[13px] text-ink-300">nog niemand</span>
                      )}
                    </TD>
                    <TD>
                      <span className="flex flex-wrap items-center justify-end gap-2">
                        <Actie
                          href={dossier && row.placementId ? `/facturatie/${row.placementId}/${week.key}/mail` : null}
                          title={`Stuur ${row.naam} de voorgeschreven mail met wat er mist`}
                        >
                          <Mail className="h-3.5 w-3.5" /> Mail ZZP&apos;er
                        </Actie>
                        <Actie
                          href={dossier}
                          title="Je regelt het zelf: zet de week met de pauzeknop in het dossier op wacht"
                        >
                          <PauseCircle className="h-3.5 w-3.5" /> Op wacht
                        </Actie>
                        <Actie
                          href={dossier}
                          variant="primary"
                          title="Open het dossier: document links, velden rechts"
                        >
                          <PencilLine className="h-3.5 w-3.5" /> Zelf oplossen
                        </Actie>
                      </span>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </Card>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <AppIcon name="search" size={18} />
        <span>
          Elke actie gebeurt op het dossier en wordt daar gelogd (wie, wanneer, oud → nieuw). Dit
          scherm wijst alleen de weg. &ldquo;Opgepakt door&rdquo; wordt pas echt bewaard bij de
          overstap — zie <code className="text-ink-500">docs/processen/A1-week-verwerken.md</code>.
        </span>
      </p>
    </div>
  );
}
