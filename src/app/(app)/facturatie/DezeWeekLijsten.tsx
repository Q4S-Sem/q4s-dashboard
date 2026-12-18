import * as React from "react";
import { ChevronDown, FileText, Landmark, Mail, PencilLine, Receipt, Send, Upload, BellRing } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { RowLink, Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ActieCel, ActieKop } from "@/components/ui/acties";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { SubmitButton } from "@/components/ui/submit-button";
import { afwijkingSamenvatting, type Afwijking } from "@/lib/afwijking-tekst";
import { inleverKleur, type ConceptFactuur, type InleverRij } from "@/lib/facturatie-flow";
import type { VerzendStand } from "@/lib/facturatie-flow";
import type { WeekRow } from "@/lib/facturatie-week";
import type { BetaalAdvies } from "@/lib/zzp-betalen";
import type { PayableRow } from "@/lib/betalingen";
import { cadansLabel } from "@/lib/inleverritme";
import { cn, formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { Actie, NogNiet } from "./TestBron";
import { pakAfwijkingOp } from "./actions";
import { verstuurGoedgekeurdeConcepten } from "./verkoop/actions";
import { KLANTMAIL_UIT } from "@/lib/send-invoice";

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

/** `eerder` = weken vóór deze periode die nog niet zijn vastgelegd (opgespaard insturen). */
export function LijstBinnen({ rijen, eerder = [], weekKey, echt }: { rijen: InleverRij[]; eerder?: InleverRij[]; weekKey: string; echt: boolean }) {
  return (
    <div className="space-y-5">
      {rijen.length === 0 ? (
        <EmptyState icon={<AppIcon name="tray" size={28} />} title="Niemand te verwachten" description="Er loopt deze periode geen plaatsing waarvoor iets binnen moet komen." />
      ) : (
        <InleverKaart titel="Inleveren" rijen={rijen} weekKey={weekKey} echt={echt} />
      )}
      {eerder.length > 0 && <InleverKaart titel="Eerdere open weken" rijen={eerder} weekKey={weekKey} echt={echt} />}
    </div>
  );
}

function InleverKaart({ titel, rijen, weekKey, echt }: { titel: string; rijen: InleverRij[]; weekKey: string; echt: boolean }) {
  const open = rijen.filter((r) => !inleverKleur(r)).length;
  return (
    <Card className="overflow-hidden">
      <Kop titel={titel} aantal={rijen.length}>
        <span className="text-[13px] text-ink-500">{open === 0 ? "Alles is binnen" : `${open} nog niet binnen`}</span>
      </Kop>
      <Table className="q4s-cards q4s-week">
        <THead>
          <TR>
            <TH>Persoon · klant</TH>
            <TH className="hidden md:table-cell">Ritme</TH>
            <TH className="hidden md:table-cell">Periode</TH>
            <TH>Status</TH>
            <ActieKop aantal={2} />
          </TR>
        </THead>
        <TBody>
          {rijen.map((r) => {
            const kleur = inleverKleur(r);
            return (
              <TR
                key={r.key}
                className={cn(
                  kleur === "groen" && "bg-emerald-100 hover:bg-emerald-200",
                  kleur === "oranje" && "bg-orange-100 hover:bg-orange-200",
                )}
              >
                <TD data-label="Persoon · klant">
                  {echt && r.href ? (
                    <RowLink href={r.href} className="block">
                      <Persoon naam={r.naam} sub={r.klantNaam} />
                    </RowLink>
                  ) : (
                    <Persoon naam={r.naam} sub={r.klantNaam} />
                  )}
                </TD>
                <TD data-label="Ritme" className="hidden md:table-cell">{cadansLabel(r.cadans)}</TD>
                <TD data-label="Periode" className="hidden md:table-cell">{r.periodeLabel}</TD>
                <TD data-label="Status">
                  <span className="flex flex-wrap gap-1">
                    {!r.timesheetOntvangen && <Badge color="amber">urenstaat</Badge>}
                    {!r.factuurNvt && !r.factuurOntvangen && <Badge color="amber">factuur</Badge>}
                    {kleur === "groen" && <Badge color="green">compleet</Badge>}
                    {kleur === "oranje" && (
                      <Badge color="amber">{r.opmerkingen === 1 ? "1 opmerking" : `${r.opmerkingen} opmerkingen`}</Badge>
                    )}
                  </span>
                </TD>
                <ActieCel>
                  <Actie href={echt ? r.href : null} title="Urenstaat of factuur bekijken of toevoegen in het dossier">
                    <Upload className="h-3.5 w-3.5" /> {kleur ? "Openen" : "Uploaden"}
                  </Actie>
                </ActieCel>
                <ActieCel>
                  {/* Nooit zelf mailen: dit opent het CONCEPT, dat de mens naleest
                      en vanuit zijn eigen mailclient verstuurt. */}
                  {!kleur && (
                    <Actie
                      href={echt && r.consultantId ? `/facturatie/herinnering?persoon=${r.consultantId}&week=${r.weekKey ?? weekKey}&bron=echt` : null}
                      title={`Herinnering voor ${r.naam} klaarzetten — je verstuurt hem zelf`}
                    >
                      <BellRing className="h-3.5 w-3.5" /> Herinneren
                    </Actie>
                  )}
                </ActieCel>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </Card>
  );
}

// --- 2. Controleren: de lijst "Afwijkingen" ---------------------------------

/** ✗ bij een fout, ! bij een opmerking. */
function Ernst({ fout }: { fout: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mt-[3px] grid h-[15px] w-[15px] shrink-0 place-items-center rounded-sm text-[10px] font-bold text-white",
        fout ? "bg-red-600" : "bg-amber-500",
      )}
    >
      {fout ? "✗" : "!"}
    </span>
  );
}

/** Eén afwijking als regel, met de uitleg eronder. */
function AfwijkingRegel({ a }: { a: Afwijking }) {
  return (
    <li className="flex items-start gap-2">
      <Ernst fout={a.ernst === "fout"} />
      <span className="min-w-0">
        <span className="block text-[13px] text-ink-800">{a.tekst}</span>
        {a.uitleg && <span className="block text-xs leading-snug text-ink-500">{a.uitleg}</span>}
      </span>
    </li>
  );
}

/**
 * ALLES WAT MIS IS GEGAAN, op één lijst: per persoon in mensentaal wat er niet
 * klopt (uit `afwijkingen()`), met in vaste kolommen wat je ermee kunt doen —
 * de documenten openen, opnieuw uploaden, de freelancer om een correctie vragen
 * of het zelf aanpassen op de weekpagina.
 */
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
    return (
      <EmptyState
        icon={<AppIcon name="audit" size={28} />}
        title="Niets mis gegaan"
        description="Alles wat binnenkwam klopt met de urenstaat en het contract. Groene weken gaan vanzelf door."
      />
    );
  return (
    <Card className="overflow-hidden">
      <Kop titel="Afwijkingen" aantal={rijen.length}>
        <span className="text-[13px] text-ink-500">Vraag de freelancer om aan te passen, of pas het zelf aan.</span>
      </Kop>
      <Table className="q4s-cards q4s-week">
        <THead>
          <TR>
            <TH>Persoon · klant</TH>
            <TH>Wat klopt niet</TH>
            <TH className="hidden xl:table-cell">Wie</TH>
            <ActieKop aantal={5} />
          </TR>
        </THead>
        <TBody>
          {rijen.map((r) => {
            const dossier = echt && r.placementId ? `/facturatie/${r.placementId}/${weekKey}` : null;
            const factuurDoc = echt && r.receivedInvoiceId ? `/api/ontvangen-factuur/${r.receivedInvoiceId}` : null;
            const timesheetDoc = echt && r.inboxId ? `/api/inbox/${r.inboxId}` : null;
            return (
              <TR key={r.key}>
                <TD data-label="Persoon · klant">
                  <Persoon naam={r.naam} sub={[r.klantNaam, r.locatie].filter(Boolean).join(" · ")} />
                </TD>
                <TD data-label="Wat klopt niet" className="max-w-[30rem] whitespace-normal text-left">
                  {r.afwijkingen.length > 0 ? (
                    // Dicht = één regel (eigenaar: anders worden de balken te lang);
                    // klik om alles met uitleg te zien. Native <details>, geen JS.
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start gap-2 rounded-md py-0.5 hover:text-ink-900 [&::-webkit-details-marker]:hidden">
                        <Ernst fout={r.afwijkingen.some((a) => a.ernst === "fout")} />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-ink-800 group-open:font-semibold">
                          {r.afwijkingen[0].tekst}
                        </span>
                        {r.afwijkingen.length > 1 && (
                          <span className="shrink-0 rounded-full bg-ink-100 px-1.5 text-[11px] font-semibold tabular-nums text-ink-600">
                            +{r.afwijkingen.length - 1}
                          </span>
                        )}
                        <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform group-open:rotate-180" />
                      </summary>
                      <ul className="mt-2 space-y-1.5 border-l-2 border-ink-100 pl-3">
                        {r.afwijkingen.map((a) => (
                          <AfwijkingRegel key={a.id} a={a} />
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <span className="text-[13px] text-ink-500">{afwijkingSamenvatting(r.afwijkingen)}</span>
                  )}
                  {r.wachtkamerSinds && (
                    <Badge color="amber" className="mt-1.5">
                      Op wacht sinds {formatDate(r.wachtkamerSinds)}
                    </Badge>
                  )}
                </TD>
                <TD data-label="Wie" className="hidden xl:table-cell">
                  {(r.placementId && opgepakt[r.placementId]) ? (
                    <span className="text-[13px] text-ink-700">{opgepakt[r.placementId]}</span>
                  ) : echt && r.placementId ? (
                    // Je eigen naam komt van de sessie, niet uit dit formulier.
                    <form action={pakAfwijkingOp}>
                      <input type="hidden" name="placementId" value={r.placementId} />
                      <input type="hidden" name="week" value={weekKey} />
                      <SubmitButton variant="outline" size="sm" pendingLabel="Bezig…">
                        Oppakken
                      </SubmitButton>
                    </form>
                  ) : (
                    <NogNiet title="In Testmodus wordt er niets bewaard — schakel naar Echte gegevens.">
                      Oppakken
                    </NogNiet>
                  )}
                </TD>
                <ActieCel>
                  <Actie href={factuurDoc} title="De factuur van de freelancer openen">
                    <Receipt className="h-3.5 w-3.5" /> Factuur
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={timesheetDoc} title="De urenstaat openen">
                    <FileText className="h-3.5 w-3.5" /> Timesheet
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={dossier ? `${dossier}?stap=documenten` : null} title="Een beter exemplaar uploaden">
                    <Upload className="h-3.5 w-3.5" /> Uploaden
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={dossier ? `${dossier}/mail` : null} title={`Mailconcept voor ${r.naam} met de afwijkingen erin`}>
                    <Mail className="h-3.5 w-3.5" /> Vraag aanpassing
                  </Actie>
                </ActieCel>
                <ActieCel>
                  <Actie href={dossier ? `${dossier}#waarden` : null} variant="primary" title="Zelf aanpassen in het dashboard">
                    <PencilLine className="h-3.5 w-3.5" /> Zelf aanpassen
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
  weekKey,
  echt,
}: {
  concepten: ConceptFactuur[];
  standen: Map<string, VerzendStand>;
  weekKey: string;
  echt: boolean;
}) {
  const klaar = concepten.filter((c) => standen.get(c.id)?.mag).length;
  if (concepten.length === 0)
    return <EmptyState icon={<AppIcon name="send" size={28} />} title="Nog geen conceptfacturen" description="Een concept ontstaat zodra alle weken van de klantperiode zijn goedgekeurd." />;
  const kleur = { ok: "green", letop: "amber", fout: "red" } as const;
  return (
    <Card className="overflow-hidden">
      <Kop titel="Klaar om te versturen" aantal={concepten.length}>
        {echt && KLANTMAIL_UIT ? (
          <span className="text-sm text-ink-600">Klantmail staat uit. Open de conceptmail per factuur.</span>
        ) : echt && klaar > 0 ? (
          // De server bepaalt zélf opnieuw welke facturen mee mogen; dit is een
          // bevestigde klik, geen automaat. KLANTMAIL_UIT houdt alles nog tegen.
          <ConfirmSubmit
            action={verstuurGoedgekeurdeConcepten}
            hidden={{ week: weekKey }}
            trigger="button"
            variant="primary"
            size="sm"
            confirmVariant="primary"
            confirmLabel="Ja, versturen"
            message={`${klaar} factu${klaar === 1 ? "ur" : "ren"} naar de klant versturen?`}
            description="De factuur-PDF gaat per e-mail naar de administratie van de klant en komt daarna op 'Verzonden' te staan. Alleen de facturen zonder fouten gaan mee — de controle wordt op de server nog een keer gedraaid."
          >
            <span className="inline-flex items-center gap-2">
              <Send className="h-3.5 w-3.5" /> Verstuur {klaar} {klaar === 1 ? "factuur" : "facturen"}
            </span>
          </ConfirmSubmit>
        ) : (
          <NogNiet
            variant="primary"
            title={echt ? "Geen enkel concept is foutvrij: los eerst de controlepunten op." : "In Testmodus gaat er niets naar een klant — schakel naar Echte gegevens."}
          >
            <Send className="h-3.5 w-3.5" /> Verstuur {klaar} {klaar === 1 ? "factuur" : "facturen"}
          </NogNiet>
        )}
      </Kop>
      <Table className="q4s-cards q4s-week">
        <THead>
          <TR>
            <TH className="w-10" />
            <TH>Klant · persoon</TH>
            <TH className="hidden md:table-cell">Periode</TH>
            <TH className="text-right">Bedrag</TH>
            <TH>Controle</TH>
            <ActieKop aantal={3} />
          </TR>
        </THead>
        <TBody>
          {concepten.map((c) => {
            const s = standen.get(c.id)!;
            return (
              <TR key={c.id}>
                <TD data-label="Meenemen"><Vinkje aan={s.mag} /></TD>
                <TD data-label="Klant · persoon"><Persoon naam={c.klantNaam} sub={c.naam} /></TD>
                <TD data-label="Periode" className="hidden md:table-cell">{c.periodeLabel}</TD>
                <TD data-label="Bedrag" className="text-right font-medium text-ink-900">{formatCurrency(c.bedrag)}</TD>
                <TD data-label="Controle"><Badge color={kleur[s.toon]}>{s.label}</Badge></TD>
                <ActieCel>
                  <Actie href={echt && c.href ? `${c.href}/mail` : null} title="Mail en bijlagen controleren zonder te versturen">
                    <Mail className="h-3.5 w-3.5" /> Conceptmail
                  </Actie>
                </ActieCel>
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

export function LijstBetalen({ regels, aantal, totaal, echt }: { regels: BetaalRegel[]; aantal: number; totaal: number; echt: boolean }) {
  const zichtbaar = regels.filter((r) => r.advies.stap === "betalen" || r.advies.stap === "blokkade");
  if (zichtbaar.length === 0)
    return <EmptyState icon={<AppIcon name="coins" size={28} />} title="Niets te betalen" description="Er vervalt deze week geen goedgekeurde ZZP-factuur." />;
  const kleur = { betalen: "green", blokkade: "red", wacht: "amber", later: "slate", betaald: "slate" } as const;
  return (
    <Card className="overflow-hidden">
      <Kop titel="ZZP'ers nu betalen" aantal={aantal}>
        <span className="text-[13px] text-ink-500">{formatCurrency(totaal)}</span>
        {/* Een DOWNLOAD, geen betaling: het bestand keur je in de bank zelf goed. */}
        <Actie
          href={echt && aantal > 0 ? "/api/betalingen/sepa" : null}
          variant="primary"
          title={
            echt
              ? "Download het SEPA-betaalbestand (pain.001) — goedkeuren doe je in je bank"
              : "In Testmodus is er niets te betalen — schakel naar Echte gegevens."
          }
        >
          <Landmark className="h-3.5 w-3.5" /> SEPA-bestand maken ({aantal})
        </Actie>
      </Kop>
      <Table className="q4s-cards q4s-week">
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
              <TD data-label="Meenemen"><Vinkje aan={r.kiesbaar} /></TD>
              <TD data-label="ZZP’er"><Persoon naam={r.consultantName} sub={r.number} /></TD>
              <TD data-label="Vervalt" className="hidden md:table-cell">{r.advies.vervaldatum ? formatDate(r.advies.vervaldatum) : "—"}</TD>
              <TD data-label="Waarom"><Badge color={kleur[r.advies.stap]}>{r.advies.reden}</Badge></TD>
              <TD data-label="Bedrag" className="text-right font-medium text-ink-900">{formatCurrency(r.total)}</TD>
              <ActieCel>
                {r.advies.stap === "blokkade" ? (
                  <Actie
                    href={echt ? `/werknemers/${r.consultantId}/bewerken#iban` : null}
                    variant="primary"
                    title={`Het dossier van ${r.consultantName} openen om ${r.advies.reden.toLowerCase()} op te lossen`}
                  >
                    Oplossen
                  </Actie>
                ) : null}
              </ActieCel>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
