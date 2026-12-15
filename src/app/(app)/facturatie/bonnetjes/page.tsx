import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { Upload } from "lucide-react";
import { echteBonnetjes, type Rij } from "../bon-data";
import { testBonnetjes } from "@/lib/facturatie-testdata";
import { BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";
import { BonnetjesTable, type BonRegel } from "./BonnetjesTable";

// ---------------------------------------------------------------------------
// FACTURATIE · BONNETJES (/facturatie/bonnetjes) — de declaraties die binnen-
// komen, los van de facturen. Van wie is de bon, bij welke plaatsing hoort hij,
// en gaat hij door naar de klant?
//
// Inlezen en toewijzen SCHRIJVEN → `NogNiet` in v2. Bewerken gaat via de
// bestaande declaratiepagina (/facturatie/inkoop/declaraties/[id]).
// ---------------------------------------------------------------------------

export const metadata = { title: "Bonnetjes" };
export const dynamic = "force-dynamic";

export default async function BonnetjesPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string; week?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";

  const bonnen: Rij[] = echt
    ? await echteBonnetjes()
    : testBonnetjes(new Date()).map((b) => ({ ...b, mimeType: null }));

  const regels: BonRegel[] = bonnen.map(({ mimeType, ...b }) => ({
    ...b,
    docHref: echt && b.heeftBestand ? `/api/declaraties/${b.id}` : null,
    afbeelding: (mimeType ?? "").startsWith("image/"),
    detailHref: echt ? `/facturatie/inkoop/declaraties/${b.id}` : null,
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <BonnetjesTable
        rijen={sp.week ? regels.filter(r => werkweken(r).includes(sp.week!)) : regels}
        echt={echt}
        acties={
          <>
            <NogNiet title="Bonnen inlezen kan bij livegang; v2 slaat niets op.">
              <Upload className="h-3.5 w-3.5" /> Bonnen inlezen
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/bonnetjes" echt={echt} extra={{ week: sp.week }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          <Werkweek pad="bonnetjes" week={sp.week} echt={echt} rijen={regels} />
        </>}
      />
    </div>
  );
}
