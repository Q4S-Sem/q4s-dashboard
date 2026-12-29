import { echteFacturatie } from "@/lib/livegang";
import { Plus, Settings } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TR } from "@/components/ui/table";
import { ActieCel } from "@/components/ui/acties";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { afspraakVoorstellen, zonderGenegeerd } from "@/lib/facturatie-flow";
import { testAfspraakPersonen } from "@/lib/facturatie-testdata";
import { Actie, BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";
import { genegeerdeVoorstellen, negeerVoorstel } from "./actions";
import { echtePersonen } from "./data";
import { ymd } from "@/lib/week-nav";
import { AfsprakenTable, type AfspraakRegel } from "./AfsprakenTable";

// ---------------------------------------------------------------------------
// FACTURATIE · AFSPRAKEN (/facturatie/afspraken) — eerst de PERSONEN, dan de
// afspraken. Klikken opent het scherm waar je alles van die persoon invult.
//
// Boven de lijst de "Voorstellen": velden die bij dezelfde plaatsing 2× of meer
// met de hand gecorrigeerd zijn (afspraakVoorstellen). Die horen hier en niet
// per persoon, want het is juist de vergelijking die het voorstel maakt.
// ---------------------------------------------------------------------------

export const metadata = { title: "Afspraken" };
export const dynamic = "force-dynamic";

/** Leesbare naam van een gecorrigeerd veld (TimesheetCorrection.changedJson). */
const VELD: Record<string, string> = { dagUren: "de uren per dag", overuren: "de overuren", kilometers: "de kilometers" };

/** Correcties per plaatsing (echt) → voorstellen. */
async function echteVoorstellen() {
  const rows = await db.timesheetCorrection.findMany({
    where: { createdAt: { gte: new Date(Date.now() - 90 * 86_400_000) } },
    select: { placementId: true, changedJson: true },
  });
  return afspraakVoorstellen(
    rows.map((r) => {
      let velden: string[] = [];
      try {
        const v = JSON.parse(r.changedJson ?? "[]");
        if (Array.isArray(v)) velden = v.map(String);
      } catch {
        // kapotte JSON = geen velden; nooit de pagina laten vallen
      }
      return { placementId: r.placementId, velden };
    }),
  );
}

export default async function AfsprakenPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string }>;
}) {
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);

  const personen = echt ? await echtePersonen() : testAfspraakPersonen();
  // Weggeklikte voorstellen blijven weg tot er een nieuwe correctie bij komt.
  const voorstellen = echt
    ? zonderGenegeerd(await echteVoorstellen(), await genegeerdeVoorstellen())
    : personen[0]
      ? [{ placementId: personen[0].id, veld: "overuren", aantal: 3 }]
      : [];
  const naamVan = new Map(personen.map((p) => [p.id, p.naam]));

  const rijen: AfspraakRegel[] = personen.map((p) => ({
    ...p,
    href: echt ? `/facturatie/afspraken/${p.id}?bron=echt` : `/facturatie/afspraken/${p.id}`,
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <AfsprakenTable
        rijen={rijen}
        echt={echt}
        vandaag={ymd(new Date())}
        acties={
          <>
            <Link href="/facturatie/instellingen" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Settings className="h-4 w-4" /> Regels &amp; instellingen
            </Link>
            <Actie href={echt ? "/plaatsingen/nieuw" : null} variant="primary">
              <Plus className="h-3.5 w-3.5" /> Nieuwe persoon
            </Actie>
            <BronSchakelaar basePath="/facturatie/afspraken" echt={echt} />
          </>
        }
        balk={
          <div className="space-y-3">
            {!echt && <TestmodusBalk />}
            {voorstellen.length > 0 && (
              <div className="overflow-hidden rounded-[10px] border border-amber-300 bg-amber-50/60">
                <div className="flex items-center gap-2 border-b border-amber-200 px-4 py-2.5">
                  <h2 className="min-w-0 flex-1 text-[14px] font-bold text-ink-900">Voorstellen</h2>
                  <Badge color="amber">{voorstellen.length}</Badge>
                </div>
                <Table>
                  <TBody>
                    {voorstellen.map((v) => (
                      <TR key={`${v.placementId}-${v.veld}`}>
                        <TD className="whitespace-normal text-[13px] text-ink-700">
                          Bij <strong className="font-semibold text-ink-900">{naamVan.get(v.placementId) ?? "deze plaatsing"}</strong> is{" "}
                          {VELD[v.veld] ?? v.veld} {v.aantal}× met de hand aangepast. Afspraak bijwerken zodat dit niet meer fout gaat?
                        </TD>
                        <ActieCel>
                          {echt ? (
                            <form action={negeerVoorstel}>
                              <input type="hidden" name="placementId" value={v.placementId} />
                              <input type="hidden" name="veld" value={v.veld} />
                              <input type="hidden" name="aantal" value={v.aantal} />
                              <SubmitButton variant="outline" size="sm" pendingLabel="Bezig…">
                                Negeren
                              </SubmitButton>
                            </form>
                          ) : (
                            <NogNiet title="In Testmodus wordt er niets bewaard — schakel naar Echte gegevens.">
                              Negeren
                            </NogNiet>
                          )}
                        </ActieCel>
                        <ActieCel>
                          <Actie
                            href={echt ? `/facturatie/afspraken/${v.placementId}` : null}
                            variant="primary"
                            title="De afspraak aanpassen"
                          >
                            Afspraak maken
                          </Actie>
                        </ActieCel>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
