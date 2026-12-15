import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { Plus } from "lucide-react";
import { koppelAlle } from "@/lib/factuur-koppel";
import { testInkoop, testVerkoop } from "@/lib/facturatie-testdata";
import { BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";
import { echteInkoopRijen, echteVerkoopRijen } from "../koppel-data";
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
  searchParams: Promise<{ bron?: string; week?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const now = new Date();

  const [inkoop, verkoop] = echt
    ? await Promise.all([echteInkoopRijen(), echteVerkoopRijen()])
    : [testInkoop(now), testVerkoop(now)];

  const regels: VerkoopRegel[] = koppelAlle(verkoop, inkoop, "verkoop").map((r) => ({
    ...r,
    detailHref: echt ? `/facturatie/verkoop/${r.id}` : null,
    pdfHref: echt ? `/facturatie/verkoop/${r.id}/pdf` : null,
    inkoopHref: echt && r.koppel.tegen ? `/facturatie/inkoop/${r.koppel.tegen.id}` : null,
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <VerkoopTable
        rijen={sp.week ? regels.filter(r => werkweken(r).includes(sp.week!)) : regels}
        nu={now.toISOString()}
        echt={echt}
        acties={
          <>
            {/* v2 is alleen-lezen: een factuur maken schrijft, dus pas bij livegang. */}
            <NogNiet variant="primary" title="Een factuur maken kan bij livegang (v2 is alleen lezen).">
              <Plus className="h-3.5 w-3.5" /> Handmatige factuur
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/verkoop" echt={echt} extra={{ week: sp.week }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          <Werkweek pad="verkoop" week={sp.week} echt={echt} rijen={regels} />
        </>}
      />
    </div>
  );
}
