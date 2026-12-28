import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileText, Mail, PauseCircle, PencilLine, PlayCircle, Receipt, RefreshCw, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants, ICOON_GROEP, ICOON_KNOP } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Initiaal, Pil } from "@/components/ui/lijst";
import { RAILKOP } from "@/components/ui/lijst-shell";
import { OkIcoon, Vergelijking } from "@/components/ui/vergelijking";
import { Textarea } from "@/components/ui/field";
import { DocumentViewer } from "@/components/document-viewer";
import { getWeekDossier, vrijeWeken, weekEntityId } from "@/lib/facturatie-week";
import { db } from "@/lib/db";
import { weekSlotVanDatum } from "@/lib/week-koppeling";
import { afwijkingen, type Afwijking } from "@/lib/afwijking-tekst";
import { cn, formatCurrency, formatHours } from "@/lib/utils";
import { StapUpload } from "./StapUpload";
import { CorrectieFormulier } from "./CorrectieFormulier";
import { DossierDocument } from "./DossierDocument";
import { akkoordNaarVerkoopfactuur, zetNietGewerkt, naarWachtkamer, uitWachtkamer, verwijderEnOpnieuw } from "./actions";

// ---------------------------------------------------------------------------
// DE WEEKPAGINA van één persoon in één week, in twee fases:
//   1 Documenten — alleen de timesheet en de factuur (uploaden + bekijken).
//      Zodra beide binnen zijn, opent vanzelf fase 2.
//   2 Controle — LINKS het document (tabs Timesheet | Factuur, inline preview),
//      RECHTS de rail: de cijfers van de week, de contract-check (✓ groen,
//      ✗ rood met verwacht vs. gevonden), wat er verder niet klopt in mensentaal
//      en de velden die je kunt aanpassen.
//
// De actiebalk staat sticky bovenaan en blijft altijd in beeld: Mail freelancer ·
// Op wacht · Waarden aanpassen · Toch goedkeuren (met verplichte notitie).
//
// ALLEEN LEZEN: alles komt uit getWeekDossier, dat de pure controle-machine
// (src/lib/facturatie-checks.ts) draait; de teksten komen uit
// src/lib/afwijking-tekst.ts. De knoppen onderaan zijn de enige plekken waar
// iets verandert, en elk daarvan is een expliciete handeling van een mens.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ placementId: string; week: string }>;
}) {
  const { placementId, week } = await params;
  const dossier = await getWeekDossier(placementId, week);
  return { title: dossier ? `${dossier.row.naam} · ${dossier.week.label}` : "Dossier" };
}

export default async function DossierPage({
  params,
  searchParams,
}: {
  params: Promise<{ placementId: string; week: string }>;
  searchParams: Promise<{ stap?: string; geblokkeerd?: string; wachtkamer?: string; fout?: string; andereWeek?: string; van?: string }>;
}) {
  const { placementId, week } = await params;
  const sp = await searchParams;
  const dossier = await getWeekDossier(placementId, week);
  if (!dossier) notFound();

  const { row, checks, comparison, akkoorden, accepteerReden, geld } = dossier;
  const wk = dossier.week.key;
  const documentenBinnen = row.timesheetOntvangen && (row.factuurNvt || row.factuurOntvangen);
  // Fase: documenten tot beide binnen zijn (of als je er bewust naar teruggaat).
  const fase = !row.vastgelegd && (!documentenBinnen || sp.stap === "documenten") ? "documenten" : "controle";

  // Niets in deze week, maar wél net uitgelezen documenten van deze persoon die (volgens
  // het document zelf) bij een ANDERE week horen? Dan staan ze daar — wijs de weg.
  const elders = !documentenBinnen ? await documentenElders(row.consultantId, wk) : [];

  const leeg = !row.timesheetOntvangen && !row.factuurOntvangen;
  const nietGewerkt = leeg && (await vrijeWeken()).has(weekEntityId(placementId, wk));

  const afwijkend = comparison.filter((r) => !r.ok);
  const akkoordSet = new Set(akkoorden);
  const fouten = checks.filter((c) => c.level === "error");
  const letOp = checks.filter((c) => c.level === "warn" && !akkoordSet.has(c.id));
  const openFouten = fouten.length > 0 && !accepteerReden;
  // Alleen de inhoudelijke blokkade telt; fouten los je op met een reden in de Akkoord-balk.
  const onvolledig = checks.some((c) => c.id === "contract-compleet");
  const blokkade = openFouten && !onvolledig && !row.gefactureerd ? null : dossier.akkoordGeblokkeerd;
  const inOrde = checks.filter((c) => c.level === "ok" || akkoordSet.has(c.id)).length;

  // De contract-check toont de vergelijkingstabel; de lijst eronder vertelt in
  // mensentaal alles wat die tabel NIET al zegt (`vergelijking-*` valt dus weg).
  const overig = afwijkingen({
    checks,
    comparison,
    timesheetOntvangen: row.timesheetOntvangen,
    factuurOntvangen: row.factuurOntvangen,
    factuurNvt: row.factuurNvt,
    akkoorden,
  }).filter((a) => !a.id.startsWith("vergelijking-"));

  const status: { label: string; toon: "groen" | "amber" | "rood" | "grijs" } = row.gefactureerd
    ? { label: "Gefactureerd", toon: "groen" }
    : row.vastgelegd
      ? { label: "Akkoord", toon: "groen" }
      : fase === "documenten"
        ? { label: "Documenten", toon: "grijs" }
        : openFouten
          ? { label: fouten.length === 1 ? "1 fout" : `${fouten.length} fouten`, toon: "rood" }
          : { label: "Klaar voor akkoord", toon: "groen" };

  const verborgen = { placementId, week: wk };
  // Iets wat de freelancer zelf moet rechtzetten (timesheet/factuur/match)? Dan een mail-knop.
  const nietOk = checks.filter((c) => c.level !== "ok" && !akkoordSet.has(c.id));
  const voorFreelancer = nietOk.filter((c) => c.group === "timesheet" || c.group === "factuur" || c.group === "match");

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {/* Sticky kop: wie/welke week, de 2 fases en de vier vaste acties. */}
      <div className="sticky top-12 z-20 border-b border-ink-200 bg-white/95 px-6 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/facturatie" className={ICOON_KNOP} aria-label="Terug naar Weekverwerker" title="Terug naar Weekverwerker">
            <ArrowLeft />
          </Link>
          <Initiaal naam={row.naam} groot />
          <div className="min-w-0">
            <h1 className="truncate text-[18px] font-bold tracking-[-0.025em] text-ink-900">{row.naam}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-ink-500">
              <span className="truncate">{row.klantNaam ?? "geen klant"}</span>
              <Link href={`/facturatie/afspraken/${placementId}`} className="font-medium text-ink-700 underline underline-offset-2 hover:text-ink-900">Afspraken</Link>
              <span className="text-ink-300">·</span>
              <span className="whitespace-nowrap">{dossier.week.label} · {dossier.week.bereik}</span>
              <Pil toon={status.toon}>{status.label}</Pil>
              <Pil toon={row.isZZP ? "grijs" : "amber"}>{row.isZZP ? "ZZP" : "In dienst"}</Pil>
              {row.wachtkamerSinds && <Pil toon="amber">Wachtkamer</Pil>}
            </div>
            {fase === "controle" && (
              <p className="mt-0.5 text-[12px] font-semibold tabular-nums">
                <span className={fouten.length ? "text-red-600" : "text-ink-400"}>{fouten.length === 1 ? "1 fout" : `${fouten.length} fouten`}</span>
                <span className="text-ink-300"> · </span>
                <span className={letOp.length ? "text-amber-600" : "text-ink-400"}>{letOp.length} let op</span>
                <span className="text-ink-300"> · </span>
                <span className="text-emerald-700">{inOrde} in orde</span>
              </p>
            )}
          </div>

          <FaseBalk fase={fase} basis={`/facturatie/${placementId}/${wk}`} controleKan={documentenBinnen || row.vastgelegd} />

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className={ICOON_GROEP}>
              <ConfirmSubmit
                action={verwijderEnOpnieuw}
                trigger="icon"
                icon={<Trash2 />}
                iconClassName={cn(ICOON_KNOP, "hover:bg-red-50 hover:text-red-600")}
                variant="danger"
                confirmVariant="danger"
                confirmLabel="Verwijderen"
                hidden={verborgen}
                message="Deze week verwijderen en opnieuw doen?"
                description="De urenstaat, de concept-verkoopfactuur en de geregistreerde inkoopfactuur van deze week verdwijnen; de uitgelezen scan komt terug op het overzicht. Een al vrijgegeven, verstuurde of betaalde factuur blokkeert dit — die moet gecrediteerd worden."
              >
                Verwijderen &amp; opnieuw
              </ConfirmSubmit>
            </div>

            {leeg && (
              <form action={zetNietGewerkt}>
                <input type="hidden" name="placementId" value={placementId} />
                <input type="hidden" name="week" value={wk} />
                <input type="hidden" name="aan" value={nietGewerkt ? "0" : "1"} />
                <SubmitButton size="sm" variant="outline" pendingLabel="Opslaan…">
                  {nietGewerkt ? "Toch gewerkt" : "Niet gewerkt"}
                </SubmitButton>
              </form>
            )}
            {fase === "documenten" && documentenBinnen && (
              <Link href={`/facturatie/${placementId}/${wk}`} className={buttonVariants({ size: "sm" })}>
                Naar controle <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {fase === "controle" && !row.vastgelegd && (
              /* Vier vaste knoppen, even breed en altijd op dezelfde plek (uitlijnregel). */
              <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4 [&>*]:w-full [&_button]:w-full [&>*]:justify-center">
                {voorFreelancer.length > 0 ? (
                  <Link
                    href={`/facturatie/${placementId}/${wk}/mail`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                    title="Mail de freelancer wat er niet klopt en vraag om een correctie of uitleg"
                  >
                    <Mail className="h-3.5 w-3.5" /> Mail {row.naam.split(" ")[0]}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")} title="Niets dat de freelancer moet rechtzetten">
                    <Mail className="h-3.5 w-3.5" /> Mailen
                  </span>
                )}
                {row.inboxId ? (
                  <form action={row.wachtkamerSinds ? uitWachtkamer : naarWachtkamer}>
                    <input type="hidden" name="placementId" value={placementId} />
                    <input type="hidden" name="week" value={wk} />
                    <input type="hidden" name="inboxId" value={row.inboxId} />
                    <input type="hidden" name="reden" value={fouten[0]?.title ?? letOp[0]?.title ?? "wacht op een reactie van de freelancer"} />
                    <button type="submit" className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}>
                      {row.wachtkamerSinds ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                      {row.wachtkamerSinds ? "Uit wacht" : "Op wacht"}
                    </button>
                  </form>
                ) : (
                  <span aria-disabled="true" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>
                    <PauseCircle className="h-3.5 w-3.5" /> Op wacht
                  </span>
                )}
                <a href="#waarden" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <PencilLine className="h-3.5 w-3.5" /> Waarden aanpassen
                </a>
                {openFouten ? (
                  <a href="#goedkeuren" className={cn(buttonVariants({ variant: "primary", size: "sm" }), blokkade && "pointer-events-none opacity-40")} title={blokkade ?? "Toch goedkeuren met een verplichte notitie"}>
                    <Check className="h-3.5 w-3.5" /> Toch goedkeuren
                  </a>
                ) : (
                  <form action={akkoordNaarVerkoopfactuur}>
                    <input type="hidden" name="placementId" value={placementId} />
                    <input type="hidden" name="week" value={wk} />
                    <SubmitButton
                      size="sm"
                      variant="success"
                      className="w-full"
                      disabled={Boolean(blokkade)}
                      pendingLabel="Verwerken…"
                      title={blokkade ?? "Inkoop goedkeuren en verkoopfactuur maken"}
                    >
                      <Check className="h-3.5 w-3.5" /> Akkoord
                    </SubmitButton>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
        {fase === "controle" && blokkade && !row.vastgelegd && <p className="mt-1 text-right text-xs text-red-600">{blokkade}</p>}
      </div>

      <div className={cn("grid", fase === "controle" && "xl:grid-cols-[minmax(0,1fr)_420px]")}>
        {/* LINKS: de meldingen en het document zelf. */}
        <div className="min-w-0 space-y-4 px-6 py-5">
          {sp.andereWeek && (
            <Melding toon="oranje">
              Dit was een document van <strong>week {sp.andereWeek}</strong>, niet van week {sp.van}. Week {sp.andereWeek} stond nog open, dus je
              werkt nu verder in week {sp.andereWeek}.
            </Melding>
          )}
          {elders.length > 0 && (
            <Melding toon="oranje">
              Je documenten zijn niet weg: volgens het document zelf horen ze bij een andere week.{" "}
              {elders.map((e, i) => (
                <span key={e.key}>
                  {i > 0 && " · "}
                  <Link href={`/facturatie/${placementId}/${e.key}`} className="font-semibold underline underline-offset-2">
                    {e.wat} staat in week {e.key.split("-W")[1]} →
                  </Link>
                </span>
              ))}
            </Melding>
          )}
          {sp.geblokkeerd && <Melding toon="rood">{sp.geblokkeerd === "1" ? "Deze week kon niet vastgelegd worden." : sp.geblokkeerd}</Melding>}
          {sp.fout === "reset" && <Melding toon="oranje">Er was niets te verwijderen voor deze week.</Melding>}
          {nietGewerkt && <Melding toon="groen">Deze week staat op niet gewerkt. Er wordt geen timesheet of factuur verwacht.</Melding>}
          {sp.wachtkamer && <Melding toon="oranje">De week staat in de wachtkamer en is van het weekoverzicht verdwenen tot je hem terugzet.</Melding>}
          {row.vastgelegd && (
            <Melding toon={row.gefactureerd ? "violet" : "groen"}>
              {row.gefactureerd && row.verkoopFactuurId ? (
                <>
                  Akkoord gegeven en gefactureerd op verkoopfactuur {row.verkoopFactuurNummer}.{" "}
                  <Link href={`/facturatie/verkoop/${row.verkoopFactuurId}`} className="font-semibold underline underline-offset-2">
                    Open de factuur
                  </Link>
                </>
              ) : (
                "Akkoord gegeven — de uren zijn verzameld voor de verkoopfactuur van deze periode."
              )}
            </Melding>
          )}

          {fase === "documenten" ? (
            /* FASE 1 — alleen de timesheet en de factuur, naast elkaar. */
            <div className={cn("grid items-stretch gap-4", !row.factuurNvt && "lg:grid-cols-2")}>
              <DocKolom
                nr={1}
                titel="Timesheet"
                icon={<FileText className="h-4 w-4" />}
                binnen={row.timesheetOntvangen}
                doc={dossier.timesheetDoc}
                upload={<StapUpload soort="file" week={wk} consultantId={row.consultantId} placementId={placementId} />}
              />
              {!row.factuurNvt && (
                <DocKolom
                  nr={2}
                  titel="Factuur"
                  icon={<Receipt className="h-4 w-4" />}
                  binnen={row.factuurOntvangen}
                  doc={dossier.factuurDoc}
                  upload={<StapUpload soort="factuur" week={wk} consultantId={row.consultantId} placementId={placementId} />}
                />
              )}
            </div>
          ) : (
            <Card className="overflow-hidden xl:sticky xl:top-36">
              <DossierDocument
                weekLabel={`wk ${dossier.week.isoWeek}`}
                factuurNummer={dossier.invoer.factuurNummer || null}
                timesheet={dossier.timesheetDoc}
                factuur={dossier.factuurDoc}
              />
            </Card>
          )}
        </div>

        {/* RECHTS: de rail met de cijfers, de checks en de velden. */}
        {fase === "controle" && (
          <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 xl:border-t-0 xl:border-l">
            <section>
              <h2 className={RAILKOP}>Deze week</h2>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-ink-200 bg-ink-200">
                <Kpi label="Uren" waarde={geld ? formatHours(geld.uren) : "—"} leeg={!geld} />
                <Kpi label="Marge" waarde={geld ? formatCurrency(geld.marge) : "—"} leeg={!geld} kleur={geld ? (geld.marge > 0 ? "text-emerald-700" : "text-red-700") : undefined} />
                <Kpi
                  label="Verkoop excl. btw"
                  waarde={geld ? formatCurrency(geld.verkoop) : "—"}
                  leeg={!geld}
                  sub={geld ? `${formatCurrency(geld.verkoopIncl)} incl.${geld.verkoopIncl === geld.verkoop ? " (verlegd)" : ""}` : undefined}
                />
                <Kpi
                  label="Inkoop excl. btw"
                  waarde={geld ? formatCurrency(geld.inkoop) : "—"}
                  leeg={!geld}
                  sub={geld ? (geld.inkoopIncl != null ? `${formatCurrency(geld.inkoopIncl)} incl.` : "incl. btw: nog geen factuur") : undefined}
                />
              </div>
              {/* Waar het verkoopbedrag uit bestaat — zo zie je meteen een toeslag die er niet hoort. */}
              {geld && geld.verkoopRegels.length > 0 && (
                <details className="mt-2 overflow-hidden rounded-[10px] border border-ink-200 bg-white">
                  <summary className="cursor-pointer px-3 py-2 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
                    Opbouw verkoop{geld.verkoopRegels.length > 1 ? ` · ${geld.verkoopRegels.length} regels` : ""}
                  </summary>
                  <table className="w-full border-t border-ink-100 text-[12.5px]">
                    <tbody>
                      {geld.verkoopRegels.map((r, i) => (
                        <tr key={i} className="border-b border-ink-100 last:border-b-0">
                          <td className="px-3 py-1.5 text-ink-700">{r.label}</td>
                          <td className="px-1 py-1.5 text-right tabular-nums text-ink-500">
                            {formatHours(r.aantal)} × {formatCurrency(r.prijs)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium tabular-nums text-ink-900">{formatCurrency(r.bedrag)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
            </section>

            {/* De verbinding met zijn factuur: welke weken dekt die factuur, en
                wat staat er per week aan uren? Bij een maandfactuur zie je hier
                in één oogopslag welke week nog leeg is. */}
            {dossier.inkoop && (
              <section>
                <h2 className={RAILKOP}>Hoort bij inkoopfactuur</h2>
                <div className="overflow-hidden rounded-[10px] border border-ink-200 bg-white">
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <Receipt className="h-4 w-4 shrink-0 text-ink-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink-900">
                        {dossier.inkoop.nummer ?? "factuur zonder nummer"}
                      </span>
                      <span className="block text-[12.5px] text-ink-500">dekt {dossier.inkoop.dekt}</span>
                    </span>
                    <Link
                      href={`/facturatie/inkoop/${dossier.inkoop.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  {dossier.inkoop.weken.length > 1 && (
                    <table className="w-full border-t border-ink-100 text-[12.5px]">
                      <tbody>
                        {dossier.inkoop.weken.map((w) => (
                          <tr key={w.week} className={cn("border-b border-ink-100 last:border-b-0", w.dezeWeek && "bg-brand-50")}>
                            <td className="px-3 py-1.5 font-medium text-ink-700">
                              {w.label}
                              {w.dezeWeek && <span className="text-ink-400"> · deze week</span>}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              {w.uren === null ? (
                                <span className="font-semibold text-red-700">geen urenstaat</span>
                              ) : (
                                <span className="text-ink-900">{formatHours(w.uren)} u</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {comparison.length > 0 && (
              <section>
                <h2 className={RAILKOP}>
                  Contract-check{" "}
                  <span className={cn("font-bold", afwijkend.length > 0 ? "text-red-600" : "text-emerald-600")}>
                    {afwijkend.length === 0 ? "alles klopt" : `${afwijkend.length} ${afwijkend.length === 1 ? "afwijking" : "afwijkingen"}`}
                  </span>
                </h2>
                <Vergelijking rijen={comparison} />
              </section>
            )}

            <section>
              <h2 className={RAILKOP}>Wat er verder niet klopt</h2>
              {overig.length === 0 ? (
                <p className="flex items-center gap-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800">
                  <Check className="h-4 w-4 shrink-0" /> Timesheet, factuur, koppeling en contract zijn verder in orde.
                </p>
              ) : (
                <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200 bg-white">
                  {overig.map((a) => (
                    <AfwijkingRegel key={a.id} a={a} />
                  ))}
                </ul>
              )}
              {accepteerReden && (
                <p className="mt-2 rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Fouten geaccepteerd: <span className="font-semibold">“{accepteerReden}”</span>
                </p>
              )}
              {openFouten && !blokkade && !row.vastgelegd && (
                <form id="goedkeuren" action={akkoordNaarVerkoopfactuur} className="mt-2 space-y-2 rounded-[10px] border border-ink-200 bg-white p-3">
                  <input type="hidden" name="placementId" value={placementId} />
                  <input type="hidden" name="week" value={wk} />
                  <label className="block text-[13px] font-semibold text-ink-900" htmlFor="reden">
                    Toch goedkeuren <span className="font-normal text-ink-400">· notitie verplicht, komt in de logregel</span>
                  </label>
                  <Textarea id="reden" name="reden" rows={2} required minLength={5} placeholder="Bijv. overuren telefonisch bevestigd door de klant (J. Smit)" />
                  <div className="flex justify-end">
                    <SubmitButton size="sm" pendingLabel="Verwerken…">
                      <Check className="h-3.5 w-3.5" /> Toch goedkeuren
                    </SubmitButton>
                  </div>
                </form>
              )}
            </section>

            <section>
              <h2 className={RAILKOP}>Waarden aanpassen</h2>
              <details
                id="waarden"
                className="scroll-mt-40 overflow-hidden rounded-[10px] border border-ink-200 bg-white"
                open={afwijkend.length > 0 && !row.vastgelegd}
              >
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-[13px] font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
                  <PencilLine className="h-4 w-4 text-ink-400" /> Uitgelezen waarden
                  <span className="ml-auto text-[12px] font-normal text-ink-400">
                    {row.vastgelegd ? "vastgelegd" : "corrigeer wat de AI verkeerd las"}
                  </span>
                </summary>
                <div className="border-t border-ink-100 p-3">
                  <CorrectieFormulier
                    placementId={placementId}
                    week={wk}
                    invoer={dossier.invoer}
                    dagen={dossier.dagen}
                    isZZP={row.isZZP}
                    heeftFactuur={Boolean(row.receivedInvoiceId)}
                    vergrendeld={row.vastgelegd}
                  />
                </div>
              </details>
            </section>
          </aside>
        )}
      </div>
    </div>
  );
}

/** Eén afwijking in de rail: ✗/! + de regel in mensentaal + waar het hoort te staan. */
function AfwijkingRegel({ a }: { a: Afwijking }) {
  const fout = a.ernst === "fout";
  return (
    <li className={cn("flex items-start gap-2.5 px-3 py-2.5", fout && "bg-red-50/40")}>
      {fout ? (
        <OkIcoon ok={false} klein />
      ) : (
        <span aria-hidden className="mt-[1px] grid h-[16px] w-[16px] shrink-0 place-items-center rounded-sm bg-amber-500 text-[10px] font-bold text-white">
          !
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-ink-900">{a.tekst}</span>
        {a.uitleg && <span className="block text-[12.5px] leading-snug text-ink-500">{a.uitleg}</span>}
      </span>
      <span className="shrink-0 text-[11px] whitespace-nowrap text-ink-400">{a.bron}</span>
    </li>
  );
}

/** De twee fases als schakelaar in de kopbalk. */
function FaseBalk({ fase, basis, controleKan }: { fase: "documenten" | "controle"; basis: string; controleKan: boolean }) {
  const stap = (nr: number, label: string, aan: boolean, href: string | null) => {
    const inhoud = (
      <>
        <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold", aan ? "bg-white text-ink-900" : "bg-ink-200 text-ink-600")}>{nr}</span>
        {label}
      </>
    );
    const cls = cn("inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold", aan ? "bg-ink-900 text-white" : "text-ink-500 hover:bg-ink-100");
    return href && !aan ? <Link href={href} className={cls}>{inhoud}</Link> : <span className={cn(cls, !href && !aan && "opacity-50")}>{inhoud}</span>;
  };
  return (
    <div className="flex items-center gap-1 rounded-lg bg-ink-50 p-0.5">
      {stap(1, "Documenten", fase === "documenten", `${basis}?stap=documenten`)}
      {stap(2, "Controle", fase === "controle", controleKan ? basis : null)}
    </div>
  );
}

/** Fase 1: één document — uploadvak bovenaan, daaronder het document zelf. */
function DocKolom({
  nr,
  titel,
  icon,
  binnen,
  doc,
  upload,
}: {
  nr: number;
  titel: string;
  icon: React.ReactNode;
  binnen: boolean;
  doc: { src: string; originalName: string; mimeType: string | null } | null;
  upload: React.ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-ink-100 px-4 py-3">
        <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white", binnen ? "bg-emerald-600" : "bg-ink-900")}>
          {binnen ? <Check className="h-3.5 w-3.5" /> : nr}
        </span>
        <span className="text-ink-400">{icon}</span>
        <h2 className="text-sm font-semibold text-ink-900">{titel}</h2>
        <span className={cn("ml-auto text-xs", binnen ? "text-emerald-700" : "text-ink-400")}>{binnen ? "uitgelezen" : "nog uploaden"}</span>
      </div>
      <div className="flex-1 p-3">
        {binnen && doc ? (
          <>
            <DocumentViewer src={doc.src} mimeType={doc.mimeType} originalName={doc.originalName} titel={titel} hoogte="h-[420px] xl:h-[560px]" />
            <details className="mt-2">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs text-ink-500 hover:text-ink-900 [&::-webkit-details-marker]:hidden">
                <RefreshCw className="h-3.5 w-3.5" /> Verkeerd bestand? Vervangen
              </summary>
              {upload}
            </details>
          </>
        ) : (
          upload
        )}
      </div>
    </Card>
  );
}

/** Recent uitgelezen, nog niet verwerkte documenten van deze persoon in een andere week. */
async function documentenElders(consultantId: string, wk: string) {
  const sinds = new Date(Date.now() - 14 * 86_400_000);
  const [scans, facturen] = await Promise.all([
    db.timesheetInbox.findMany({
      where: { consultantId, timesheetId: null, status: { in: ["NEW", "EXTRACTED"] }, createdAt: { gte: sinds }, extractedWeekStart: { not: null } },
      select: { extractedWeekStart: true },
    }),
    db.receivedInvoice.findMany({
      where: { consultantId, status: { in: ["NEW", "APPROVED"] }, createdAt: { gte: sinds }, weekKey: { not: null } },
      select: { weekKey: true },
    }),
  ]);
  const per = new Map<string, Set<string>>();
  const zet = (key: string | null | undefined, wat: string) => {
    if (key && key !== wk) per.set(key, (per.get(key) ?? new Set()).add(wat));
  };
  for (const s of scans) zet(weekSlotVanDatum(s.extractedWeekStart)?.key, "Timesheet");
  for (const f of facturen) zet(f.weekKey, "Factuur");
  return [...per].map(([key, wat]) => ({ key, wat: [...wat].join(" + ") }));
}

function Melding({ toon, children }: { toon: "rood" | "oranje" | "groen" | "violet"; children: React.ReactNode }) {
  const kleur = {
    rood: "border-red-200 bg-red-50 text-red-700",
    oranje: "border-amber-200 bg-amber-50 text-amber-900",
    groen: "border-emerald-200 bg-emerald-50 text-emerald-800",
    violet: "border-violet-200 bg-violet-50 text-violet-800",
  }[toon];
  return <p className={cn("rounded-[10px] border px-3 py-2 text-[13px]", kleur)}>{children}</p>;
}

/** Eén cijfer in de rail-strook. */
function Kpi({ label, waarde, sub, leeg, kleur }: { label: string; waarde: string; sub?: string; leeg?: boolean; kleur?: string }) {
  return (
    <div className="min-w-0 bg-white px-3.5 py-3">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className={cn("mt-0.5 truncate text-[18px] font-bold tracking-[-0.02em] tabular-nums", leeg ? "text-ink-300" : kleur ?? "text-ink-900")}>
        {waarde}
      </div>
      {sub && <div className="mt-0.5 truncate text-[11.5px] text-ink-400">{sub}</div>}
    </div>
  );
}
