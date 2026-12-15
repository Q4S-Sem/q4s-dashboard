import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { Upload } from "lucide-react";
import { inkoopVergelijking, koppelAlle } from "@/lib/factuur-koppel";
import { testInkoop, testVerkoop } from "@/lib/facturatie-testdata";
import { BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";
import { echteInkoopRijen, echteVerkoopRijen } from "../koppel-data";
import { InkoopTable, type InkoopRegel } from "./InkoopTable";

// ---------------------------------------------------------------------------
// FACTURATIE · INKOOP (/facturatie/inkoop) — de facturen die de freelancers ons
// sturen, met in elke rij de verkoopfactuur ertegenover en de marge daartussen.
//
// Standaard TESTMODUS (src/lib/facturatie-testdata.ts); `?bron=echt` leest de
// echte administratie, nog steeds alleen lezen (ALLEEN_LEZEN in src/proxy.ts).
// ---------------------------------------------------------------------------

export const metadata = { title: "Inkoop" };
export const dynamic = "force-dynamic";

export default async function InkoopPage({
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

  const regels: InkoopRegel[] = koppelAlle(inkoop, verkoop, "inkoop").map((r) => ({
    ...r,
    controle: inkoopVergelijking({
      urenStaat: r.urenStaat,
      urenFactuur: r.urenFactuur,
      tariefContract: r.tariefContract,
      tariefFactuur: r.tariefFactuur,
      verwachtExcl: r.verwachtExcl,
      factuurExcl: r.exclBtw,
      poContract: r.poContract,
      poFactuur: r.poFactuur,
      ibanDossier: r.ibanDossier,
      ibanFactuur: r.ibanFactuur,
      dagtarief: r.dagtarief,
    }),
    docHref: echt && r.heeftBestand ? `/api/ontvangen-factuur/${r.id}` : null,
    weekHref: echt && r.placementId && r.periodes.length > 0 ? `/facturatie/${r.placementId}/${r.periodes[0]}` : null,
    detailHref: echt ? `/facturatie/inkoop/${r.id}` : null,
    verkoopHref: echt && r.koppel.tegen ? `/facturatie/verkoop/${r.koppel.tegen.id}` : null,
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <InkoopTable
        rijen={sp.week ? regels.filter(r => werkweken(r).includes(sp.week!)) : regels}
        nu={now.toISOString()}
        echt={echt}
        acties={
          <>
            {/* v2 is alleen-lezen: een factuur inlezen schrijft, dus pas bij livegang. */}
            <NogNiet title="Facturen inlezen kan bij livegang; v2 slaat niets op.">
              <Upload className="h-3.5 w-3.5" /> Factuur inlezen
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/inkoop" echt={echt} extra={{ week: sp.week }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          <Werkweek pad="inkoop" week={sp.week} echt={echt} rijen={regels} />
        </>}
      />
    </div>
  );
}
