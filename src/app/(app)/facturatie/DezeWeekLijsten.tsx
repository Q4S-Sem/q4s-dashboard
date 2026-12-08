import * as React from "react";
import { FileText, Landmark, Mail, PauseCircle, PencilLine, Send, Upload, BellRing } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ActieCel, ActieKop } from "@/components/ui/acties";
import type { ConceptFactuur, InleverRij } from "@/lib/facturatie-flow";
import type { VerzendStand } from "@/lib/facturatie-flow";
import type { WeekRow } from "@/lib/facturatie-week";
import type { BetaalAdvies } from "@/lib/zzp-betalen";
import type { PayableRow } from "@/lib/betalingen";
import { cadansLabel } from "@/lib/inleverritme";
import { formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { Actie, NogNiet } from "./TestBron";

// ---------------------------------------------------------------------------
// De vier lijsten onder de stappenbalk van "Deze week". Alleen tonen: tellen en
// beslissen gebeurt in src/lib (facturatie-flow, verzendcontrole, zzp-betalen).
// Knoppen staan per actie in een eigen <ActieCel> (uitlijnregel eigenaar).
// ---------------------------------------------------------------------------

function Kop({ titel, aantal, children }: { titel: string; aantal: number; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-3">
      <h2 className="text-[15px] font-semibold text-ink-900">{titel}</h2>
      <Badge color="slate">{aantal}</Badge>
      <span className="flex-1" />
      {children}
    </div>
  );
}

function Persoon({ naam, sub }: { naam: string; sub: string | null }) {
  return (
    <span className="flex items-center gap-2.5">
      <PersoonVierkant naam={naam} size="sm" />
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink-900">{naam}</span>
        <span className="block truncate text-xs text-ink-400">{sub || "geen klant gekoppeld"}</span>
      </span>
    </span>
  );
}

const Vinkje = ({ aan }: { aan: boolean }) => (
  <input type="checkbox" defaultChecked={aan} disabled={!aan} aria-label="Meenemen" className="h-4 w-4 accent-brand-600" />
);

// --- 1. Binnen --------------------------------------------------------------

export function LijstBinnen({ rijen, echt }: { rijen: InleverRij[]; echt: boolean }) {
  const mist = rijen.filter((r) => !r.timesheetOntvangen || (!r.factuurNvt && !r.factuurOntvangen));
  if (mist.length === 0)
    return <EmptyState icon={<AppIcon name="tray" size={28} />} title="Alles is binnen" description="Van iedereen zijn de urenstaat en (waar nodig) de factuur ontvangen." />;
  return (
    <Card className="overflow-hidden">
      <Kop titel="Nog niet binnen" aantal={mist.length} />
      <Table>
        <THead>
          <TR>
            <TH>Persoon · klant</TH>
            <TH className="hidden md:table-cell">Ritme</TH>
            <TH className="hidden md:table-cell">Periode</TH>
            <TH>Mist</TH>
            <ActieKop aantal={2} />
          </TR>
        </THead>
        <TBody>
          {mist.map((r) => (
            <TR key={r.key}>
              <TD><Persoon naam={r.naam} sub={r.klantNaam} /></TD>
              <TD className="hidden md:table-cell">{cadansLabel(r.cadans)}</TD>
              <TD className="hidden md:table-cell">{r.periodeLabel}</TD>
              <TD>
                <span className="flex flex-wrap gap-1">
                  {!r.timesheetOntvangen && <Badge color="amber">urenstaat</Badge>}
                  {!r.factuurNvt && !r.factuurOntvangen && <Badge color="amber">factuur</Badge>}
                </span>
              </TD>
              <ActieCel>
                <Actie href={echt ? r.href : null} title="Urenstaat of factuur zelf toevoegen in het dossier">
                  <Upload className="h-3.5 w-3.5" /> Uploaden
                </Actie>
              </ActieCel>
              <ActieCel>
                <NogNiet title="Herinneringen gaan automatisch op woensdag 08:00; handmatig versturen komt bij livegang.">
                  <BellRing className="h-3.5 w-3.5" /> Herinneren
                </NogNiet>
              </ActieCel>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

// --- 2. Controleren ---------------------------------------------------------

export function LijstControleren({
  rijen,
  weekKey,
  echt,
  opgepakt,
}: {
  rijen: WeekRow[];
  weekKey: string;
  echt: boolean;
  opgepakt: Record<string, string>;
}) {
  if (rijen.length === 0)
    return <EmptyState icon={<AppIcon name="audit" size={28} />} title="Geen uitzonderingen" description="Alles wat binnenkwam klopt met de urenstaat en het contract. Groene weken gaan vanzelf door." />;
  return (
    <Card className="overflow-hidden">
      <Kop titel="Uitzonderingen" aantal={rijen.length} />
      <Table>
        <THead>
          <TR>
            <TH>Persoon · klant</TH>
            <TH>Wat klopt niet</TH>
            <TH className="hidden md:table-cell text-right">Uren</TH>
            <TH className="hidden lg:table-cell">Wie</TH>
            <ActieKop aantal={3} />
          </TR>
        </THead>
        <TBody>
          {rijen.map((r) => {
            const dossier = echt && r.placementId ? `/facturatie/${r.placementId}/${weekKey}` : null;
            return (
              <TR key={r.key}>
                <TD><Persoon naam={r.naam} sub={[r.klantNaam, r.locatie].filter(Boolean).join(" · ")} /></TD>
                <TD className="max-w-[24rem]">
                  {r.problemen.length > 0 ? (
                    <ul className="space-y-0.5 text-[13px] text-ink-700">
                      {r.problemen.map((p) => (
                        <li key={p} className="flex gap-1.5"><span aria-hidden className="text-red-600">•</span><span>{p}</span></li>
                      ))}
                      {r.aantalFouten > r.problemen.length && <li className="text-ink-400">+{r.aantalFouten - r.problemen.length} meer</li>}
                    </ul>
                  ) : (
                    <span className="text-[13px] text-ink-500">{r.aantalWaarschuwingen} opmerking(en) om na te lezen</span>
                  )}
                  {r.wachtkamerSinds && <Badge color="amber" className="mt-1">Op wacht sinds {formatDate(r.wachtkamerSinds)}</Badge>}
                </TD>
                <TD className="hidden md:table-cell text-right">{r.uren === null ? "—" : formatHours(r.uren)}</TD>
                <TD className="hidden lg:table-cell">
                  {opgepakt[r.key] ? (
                    <span className="text-[13px] text-ink-700">{opgepakt[r.key]}</span>
                  ) : (
                    <NogNiet title="Oppakken wordt bewaard bij livegang.">Oppakken</NogNiet>
                  )}
                </TD>
                <ActieCel>
                  <Actie href={dossier ? `${dossier}/mail` : null} title={`Stuur ${r.naam} de afwijking`}>
                    <Mail className="h-3.5 w-3.5" /> Mailen
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={dossier} title="Parkeer de week met een notitie (in het dossier)">
                    <PauseCircle className="h-3.5 w-3.5" /> Op wacht
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={dossier} variant="primary" title="Open de controle: urenstaat, factuur en contract naast elkaar">
                    <PencilLine className="h-3.5 w-3.5" /> Aanpassen
                  </Actie>
                </ActieCel>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </Card>
  );
}

// --- 3. Versturen -----------------------------------------------------------

export function LijstVersturen({
  concepten,
  standen,
  echt,
}: {
  concepten: ConceptFactuur[];
  standen: Map<string, VerzendStand>;
  echt: boolean;
}) {
  const klaar = concepten.filter((c) => standen.get(c.id)?.mag).length;
  if (concepten.length === 0)
    return <EmptyState icon={<AppIcon name="send" size={28} />} title="Nog geen conceptfacturen" description="Een concept ontstaat zodra alle weken van de klantperiode zijn goedgekeurd." />;
  const kleur = { ok: "green", letop: "amber", fout: "red" } as const;
  return (
    <Card className="overflow-hidden">
      <Kop titel="Klaar om te versturen" aantal={concepten.length}>
        <NogNiet variant="primary" title="In v2 gaat er niets naar een klant.">
          <Send className="h-3.5 w-3.5" /> Verstuur {klaar} {klaar === 1 ? "factuur" : "facturen"}
        </NogNiet>
      </Kop>
      <Table>
        <THead>
          <TR>
            <TH className="w-10" />
            <TH>Klant · persoon</TH>
            <TH className="hidden md:table-cell">Periode</TH>
            <TH className="text-right">Bedrag</TH>
            <TH>Controle</TH>
            <ActieKop aantal={2} />
          </TR>
        </THead>
        <TBody>
          {concepten.map((c) => {
            const s = standen.get(c.id)!;
            return (
              <TR key={c.id}>
                <TD><Vinkje aan={s.mag} /></TD>
                <TD><Persoon naam={c.klantNaam} sub={c.naam} /></TD>
                <TD className="hidden md:table-cell">{c.periodeLabel}</TD>
                <TD className="text-right font-medium text-ink-900">{formatCurrency(c.bedrag)}</TD>
                <TD><Badge color={kleur[s.toon]}>{s.label}</Badge></TD>
                <ActieCel>
                  <Actie href={echt && c.href ? `${c.href}/pdf` : null} title="De factuur als PDF">
                    <FileText className="h-3.5 w-3.5" /> PDF
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={echt ? c.href : null} title="Factuur openen en aanpassen">
                    <PencilLine className="h-3.5 w-3.5" /> Openen
                  </Actie>
                </ActieCel>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </Card>
  );
}

// --- 4. Betalen -------------------------------------------------------------

export type BetaalRegel = PayableRow & { advies: BetaalAdvies; kiesbaar: boolean };

export function LijstBetalen({ regels, aantal, totaal }: { regels: BetaalRegel[]; aantal: number; totaal: number }) {
  const zichtbaar = regels.filter((r) => r.advies.stap === "betalen" || r.advies.stap === "blokkade");
  if (zichtbaar.length === 0)
    return <EmptyState icon={<AppIcon name="coins" size={28} />} title="Niets te betalen" description="Er vervalt deze week geen goedgekeurde ZZP-factuur." />;
  const kleur = { betalen: "green", blokkade: "red", wacht: "amber", later: "slate", betaald: "slate" } as const;
  return (
    <Card className="overflow-hidden">
      <Kop titel="ZZP'ers nu betalen" aantal={aantal}>
        <span className="text-[13px] text-ink-500">{formatCurrency(totaal)}</span>
        <NogNiet variant="primary" title="SEPA-bestanden maken kan bij livegang; v2 kijkt alleen mee.">
          <Landmark className="h-3.5 w-3.5" /> SEPA-bestand maken ({aantal})
        </NogNiet>
      </Kop>
      <Table>
        <THead>
          <TR>
            <TH className="w-10" />
            <TH>ZZP&apos;er</TH>
            <TH className="hidden md:table-cell">Vervalt</TH>
            <TH>Waarom</TH>
            <TH className="text-right">Bedrag</TH>
            <ActieKop aantal={1} />
          </TR>
        </THead>
        <TBody>
          {zichtbaar.map((r) => (
            <TR key={r.id}>
              <TD><Vinkje aan={r.kiesbaar} /></TD>
              <TD><Persoon naam={r.consultantName} sub={r.number} /></TD>
              <TD className="hidden md:table-cell">{r.advies.vervaldatum ? formatDate(r.advies.vervaldatum) : "—"}</TD>
              <TD><Badge color={kleur[r.advies.stap]}>{r.advies.reden}</Badge></TD>
              <TD className="text-right font-medium text-ink-900">{formatCurrency(r.total)}</TD>
              <ActieCel>
                {r.advies.stap === "blokkade" ? (
                  <NogNiet variant="primary" title="IBAN bevestigen gebeurt in het dossier van de persoon (bij livegang).">
                    Oplossen
                  </NogNiet>
                ) : null}
              </ActieCel>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
