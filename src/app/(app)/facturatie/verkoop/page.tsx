import { echteFacturatie } from "@/lib/livegang";
import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { inWeekFilter, leesWeekFilter } from "@/lib/week-filter";
import { Plus } from "lucide-react";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { koppelAlle } from "@/lib/factuur-koppel";
import { testInkoop, testVerkoop } from "@/lib/facturatie-testdata";
import { BronSchakelaar, Melding, NogNiet, TestmodusBalk } from "../TestBron";
import { echteInkoopRijen, echteVerkoopRijen } from "../koppel-data";
import { maakHandmatigeFactuur } from "./actions";
import { VerkoopTable, type VerkoopRegel } from "./VerkoopTable";

// ---------------------------------------------------------------------------
// FACTURATIE · VERKOOP (/facturatie/verkoop) — onze facturen aan de klant, met
// de factuur van de freelancer ertegenover. Het spiegelbeeld van Inkoop: zelfde
// koppeling (src/lib/factuur-koppel.ts), andere kant.
//
// De detailpagina (/facturatie/verkoop/[id]) en de PDF-route blijven zoals ze
// zijn; deze pagina is alleen de lijst ervoor.
// ---------------------------------------------------------------------------

export const metadata = { title: "Verkoop" };
export const dynamic = "force-dynamic";

export default async function VerkoopPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string; tab?: string; week?: string; tot?: string; klant?: string; persoon?: string; fout?: string }>;
}) {
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);
  const now = new Date();

  const [inkoop, verkoop, klanten] = echt
    ? await Promise.all([
        echteInkoopRijen(),
        echteVerkoopRijen(),
        db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
      ])
    : [testInkoop(now), testVerkoop(now), []];

  const regels: VerkoopRegel[] = koppelAlle(verkoop, inkoop, "verkoop").map((r) => ({
    ...r,
    detailHref: echt ? `/facturatie/verkoop/${r.id}` : null,
    pdfHref: echt ? `/facturatie/verkoop/${r.id}/pdf` : null,
    inkoopHref: echt && r.koppel.tegen ? `/facturatie/inkoop/${r.koppel.tegen.id}` : null,
  }));

  const filter = leesWeekFilter(sp);
  const filterRij = (r: VerkoopRegel) => ({ weken: werkweken(r), klant: r.klantNaam, persoon: r.persoonNaam });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <VerkoopTable
        rijen={regels.filter((r) => inWeekFilter(filterRij(r), filter))}
        nu={now.toISOString()}
        echt={echt}
        begin={sp.tab}
        acties={
          <>
            {echt && klanten.length > 0 ? (
              // Een leeg concept voor deze klant; invullen gebeurt op de
              // factuurpagina zelf. Uren lopen nooit hierlangs — die gaan via
              // Akkoord, zodat de urenstaten eraan vast blijven zitten.
              <form action={maakHandmatigeFactuur} className="flex items-center gap-1.5">
                <Select name="clientId" aria-label="Voor welke klant?" className="w-52">
                  <option value="" disabled>
                    Losse factuur voor…
                  </option>
                  {klanten.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.companyName}
                    </option>
                  ))}
                </Select>
                <SubmitButton size="sm" variant="outline" pendingLabel="Aanmaken…">
                  <Plus className="h-3.5 w-3.5" /> Maken
                </SubmitButton>
              </form>
            ) : (
              <NogNiet
                variant="primary"
                title={echt ? "Er staan nog geen klanten in het dossier." : "In Testmodus wordt er niets aangemaakt — schakel naar Echte gegevens."}
              >
                <Plus className="h-3.5 w-3.5" /> Handmatige factuur
              </NogNiet>
            )}
            <BronSchakelaar basePath="/facturatie/verkoop" echt={echt} extra={{ week: sp.week }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          {sp.fout === "geen-klant" && <Melding toon="rood">Kies eerst een klant — er is geen factuur aangemaakt.</Melding>}
          <Werkweek basis="/facturatie/verkoop" filter={filter} extra={{ bron: echt ? "echt" : undefined }} rijen={regels.map(filterRij)} nu={now}>
            {regels.length >= 400 && <p className="w-full text-xs text-ink-500">Alleen de laatste 400 documenten zichtbaar.</p>}
          </Werkweek>
        </>}
      />
    </div>
  );
}
