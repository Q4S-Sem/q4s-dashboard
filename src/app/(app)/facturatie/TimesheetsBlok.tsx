import Link from "next/link";
import { ArrowUpRight, Link2 } from "lucide-react";
import { Pil, SECTIE_TABEL, SECTIE_TD, SECTIE_TH } from "@/components/ui/lijst";
import { Leeg, RAILKOP } from "@/components/ui/lijst-shell";
import { OkIcoon, Vergelijking } from "@/components/ui/vergelijking";
import {
  dektLabel,
  KOPPEL_BRON_LABEL,
  timesheetAfwijkingen,
  timesheetSamenvatting,
  timesheetStatusPil,
  timesheetVergelijking,
  weekLabel,
  type TimesheetFactuurInvoer,
  type TimesheetKoppeling,
} from "@/lib/inkoop-timesheet";
import { cn, formatCurrency, formatHours } from "@/lib/utils";
import { Actie } from "./TestBron";

// ---------------------------------------------------------------------------
// GEKOPPELDE TIMESHEETS — het blok dat in het snel-paneel van Inkoop én van
// Verkoop staat: per week de urenstaat (uren, km, status, doorklik), en
// onderaan het totaal van de staten tegenover de factuur met ✓/✗.
//
// Eén onderdeel voor beide kanten, want de keten is één: de inkoopfactuur van de
// freelancer, de urenstaten van die weken, en onze verkoopfactuur erover. Wat
// hier klopt of niet klopt wordt in src/lib/inkoop-timesheet.ts beslist; hier
// staat alleen hoe het eruitziet.
// ---------------------------------------------------------------------------

const ICOON =
  "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

export function TimesheetsBlok({
  koppeling,
  factuur,
  /** Alleen de inkoopkant mag de koppeling handmatig bijstellen (bij livegang). */
  aanpasbaar,
}: {
  koppeling: TimesheetKoppeling;
  /** De kant van de factuur waarmee vergeleken wordt; zonder `exclBtw` geen
   *  bedrag-vergelijking (zo doet de verkoopkant alleen de uren). */
  factuur: TimesheetFactuurInvoer;
  aanpasbaar?: boolean;
}) {
  const stand = timesheetSamenvatting(koppeling);
  const vergelijking = timesheetVergelijking(koppeling, factuur);
  // Het dossier van de eerste week die een doorklik heeft; null = Testmodus of
  // (nog) geen week gevonden om de koppeling in bij te stellen.
  const eersteDossier = koppeling.weken.find((w) => w.href)?.href ?? null;
  // De verschillen in getallen staan al in de tabel eronder (✓/✗ met beide
  // waarden); deze lijst vertelt in mensentaal wat die tabel NIET zegt — een
  // week zonder urenstaat, of een week die al op een eigen inkoopfactuur staat.
  const meldingen = timesheetAfwijkingen(koppeling, factuur).filter((a) => !a.id.startsWith("vergelijking-"));

  return (
    <div>
      <p className={RAILKOP}>
        Gekoppelde timesheets <Pil toon={stand.toon}>{stand.tekst}</Pil>
      </p>

      {koppeling.nodig === 0 ? (
        <p className="rounded-[10px] border border-ink-200 bg-ink-50 px-3.5 py-2.5 text-[13px] text-ink-500">
          Niet aan een urenstaat gekoppeld — {koppeling.reden ?? KOPPEL_BRON_LABEL.geen}.
        </p>
      ) : (
        <>
          <div className="overflow-hidden rounded-[10px] border border-ink-200">
            <table className={SECTIE_TABEL}>
              <thead>
                <tr>
                  <th className={SECTIE_TH}>Week</th>
                  <th className={`${SECTIE_TH} text-right`}>Uren</th>
                  <th className={`${SECTIE_TH} text-right`}>Km</th>
                  <th className={SECTIE_TH}>Status</th>
                  {/* Vaste actiekolom: ontbreekt de doorklik, dan blijft de cel leeg. */}
                  <th className={`${SECTIE_TH} w-10`} />
                </tr>
              </thead>
              <tbody>
                {koppeling.weken.map((w) => {
                  const st = timesheetStatusPil(w.status);
                  return (
                    <tr key={w.week}>
                      <td className={SECTIE_TD}>
                        <span className="font-semibold text-ink-900">{weekLabel(w.week)}</span>
                      </td>
                      <td className={`${SECTIE_TD} text-right tabular-nums`}>
                        {w.uren === null ? <Leeg /> : formatHours(w.uren)}
                      </td>
                      <td className={`${SECTIE_TD} text-right tabular-nums`}>
                        {w.km === null ? <Leeg /> : formatHours(w.km)}
                      </td>
                      <td className={SECTIE_TD}>
                        <span className="flex flex-col items-start gap-0.5">
                          <Pil toon={st.toon}>{st.label}</Pil>
                          {w.opInkoopfactuur && (
                            <span className="text-[11.5px] font-semibold text-red-700">
                              dubbel · staat op {w.opInkoopfactuur.nummer}
                            </span>
                          )}
                          {w.opVerkoopfactuur && (
                            <span className="text-[11.5px] text-ink-400">
                              gefactureerd op {w.opVerkoopfactuur.nummer}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className={SECTIE_TD}>
                        {w.href ? (
                          <Link href={w.href} title={`Open ${weekLabel(w.week)}`} className={ICOON}>
                            <ArrowUpRight />
                          </Link>
                        ) : (
                          <span className="block h-7 w-7" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-2 flex flex-wrap items-center justify-between gap-x-2 rounded-[10px] bg-ink-50 px-3.5 py-2 text-[13px]">
            <span className="font-semibold text-ink-700">
              Totaal {koppeling.gevonden} van {koppeling.nodig} {koppeling.nodig === 1 ? "week" : "weken"}
            </span>
            <span className="tabular-nums">
              <span className="font-bold text-ink-900">{formatHours(koppeling.uren ?? 0)} u</span>
              {koppeling.km !== null && <span className="text-ink-500"> · {formatHours(koppeling.km)} km</span>}
              {koppeling.verwachtExcl !== null && (
                <span className="text-ink-500"> · {formatCurrency(koppeling.verwachtExcl)}</span>
              )}
            </span>
          </p>

          {vergelijking.length > 0 && (
            <div className="mt-2">
              <Vergelijking rijen={vergelijking} />
            </div>
          )}

          {meldingen.length > 0 && (
            <ul className="mt-2 divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200 bg-white">
              {meldingen.map((a) => (
                <li key={a.id} className={cn("flex items-start gap-2.5 px-3 py-2.5", a.ernst === "fout" && "bg-red-50/40")}>
                  <OkIcoon ok={false} klein />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-ink-900">{a.tekst}</span>
                    {a.uitleg && <span className="block text-[12.5px] leading-snug text-ink-500">{a.uitleg}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-400">
            <Link2 className="h-3.5 w-3.5 shrink-0" /> Deze factuur dekt {dektLabel(koppeling.weken.map((w) => w.week))} — gekoppeld via{" "}
            {KOPPEL_BRON_LABEL[koppeling.bron]}.
          </p>
        </>
      )}

      {aanpasbaar && (
        <div className="mt-2">
          {/* De koppeling IS de periode op de factuur (of zijn weeksleutel). Die
              pas je aan in het weekdossier, waar de factuurvelden staan — dus
              wijst deze knop naar de eerste week die we wél gevonden hebben. */}
          <Actie
            href={eersteDossier}
            title={
              eersteDossier
                ? "In het weekdossier pas je de periode op de factuur aan; daarmee verschuift de koppeling mee"
                : "Er is nog geen weekdossier om heen te gaan — vul eerst de periode op de factuur in"
            }
          >
            Koppeling aanpassen
          </Actie>
        </div>
      )}
    </div>
  );
}
