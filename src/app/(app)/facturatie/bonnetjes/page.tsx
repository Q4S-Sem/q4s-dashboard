import { echteFacturatie } from "@/lib/livegang";
import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { inWeekFilter, leesWeekFilter } from "@/lib/week-filter";
import { Upload } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { echteBonnetjes, type Rij } from "../bon-data";
import { testBonnetjes } from "@/lib/facturatie-testdata";
import { BronSchakelaar, Melding, NogNiet, TestmodusBalk } from "../TestBron";
import { haalMailOp } from "./actions";
import { BonnetjesTable, type BonRegel } from "./BonnetjesTable";

// ---------------------------------------------------------------------------
// FACTURATIE · BONNETJES (/facturatie/bonnetjes) — de declaraties die binnen-
// komen, los van de facturen. Van wie is de bon, bij welke plaatsing hoort hij,
// en gaat hij door naar de klant?
//
// "Bonnen inlezen" draait de bestaande mail-intake; "Toewijzen" (in het paneel)
// zet een bon op naam. Verder bewerken gaat via de pagina van de bon ([id]).
// ---------------------------------------------------------------------------

export const metadata = { title: "Bonnetjes" };
export const dynamic = "force-dynamic";

export default async function BonnetjesPage({
  searchParams,
}: {
  searchParams: Promise<{
    bron?: string; tab?: string;
    week?: string;
    tot?: string;
    klant?: string;
    persoon?: string;
    opgehaald?: string;
    mails?: string;
    toegewezen?: string;
    bewaard?: string;
    fout?: string;
    reden?: string;
  }>;
}) {
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);

  const [bonnen, personen]: [Rij[], { id: string; naam: string }[]] = echt
    ? await Promise.all([
        echteBonnetjes(),
        db.consultant
          .findMany({
            where: { active: true },
            orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
            select: { id: true, firstName: true, lastName: true },
          })
          .then((rs) => rs.map((c) => ({ id: c.id, naam: `${c.firstName} ${c.lastName}`.trim() }))),
      ])
    : [testBonnetjes(new Date()).map((b) => ({ ...b, mimeType: null, consultantId: null })), []];

  const regels: BonRegel[] = bonnen.map(({ mimeType, ...b }) => ({
    ...b,
    docHref: echt && b.heeftBestand ? `/api/declaraties/${b.id}` : null,
    afbeelding: (mimeType ?? "").startsWith("image/"),
    detailHref: echt ? `/facturatie/bonnetjes/${b.id}` : null,
  }));

  const filter = leesWeekFilter(sp);
  const filterRij = (r: BonRegel) => ({ weken: werkweken(r), persoon: r.voorQ4S ? "Q4S zelf" : r.naam });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <BonnetjesTable
        rijen={regels.filter((r) => inWeekFilter(filterRij(r), filter))}
        personen={personen}
        echt={echt}
        begin={sp.tab}
        acties={
          <>
            {echt ? (
              // Dezelfde intake als de dagelijkse cron: bonnen uit het postvak halen.
              <form action={haalMailOp}>
                <SubmitButton variant="outline" size="sm" pendingLabel="Postvak lezen…">
                  <Upload className="h-3.5 w-3.5" /> Bonnen inlezen
                </SubmitButton>
              </form>
            ) : (
              <NogNiet title="In Testmodus wordt er niets opgehaald — schakel naar Echte gegevens.">
                <Upload className="h-3.5 w-3.5" /> Bonnen inlezen
              </NogNiet>
            )}
            <BronSchakelaar basePath="/facturatie/bonnetjes" echt={echt} extra={{ week: sp.week }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          {sp.opgehaald && (
            <Melding toon="groen">
              {sp.opgehaald === "0"
                ? `Geen nieuwe bonnen gevonden (${sp.mails ?? "0"} berichten gelezen).`
                : `${sp.opgehaald} ${sp.opgehaald === "1" ? "bon" : "bonnen"} opgehaald uit ${sp.mails ?? "0"} ${sp.mails === "1" ? "bericht" : "berichten"}.`}
              {sp.reden ? ` ${sp.reden}` : ""}
            </Melding>
          )}
          {sp.toegewezen && <Melding toon="groen">De bon staat op naam. Je kunt hem nu nakijken en goedkeuren.</Melding>}
          {sp.bewaard && <Melding toon="groen">De bon is opgeslagen.</Melding>}
          {sp.fout === "niet-gekoppeld" && (
            <Melding toon="oranje">
              Het postvak is niet gekoppeld, dus er is niets opgehaald. Koppel Microsoft 365 bij
              Gegevens › Koppelingen.{sp.reden ? ` ${sp.reden}` : ""}
            </Melding>
          )}
          {sp.fout === "toewijzen" && <Melding toon="rood">Kies eerst een persoon (of Q4S zelf) — er is niets gewijzigd.</Melding>}
          <Werkweek basis="/facturatie/bonnetjes" filter={filter} extra={{ bron: echt ? "echt" : undefined }} rijen={regels.map(filterRij)} nu={new Date()}>
            {regels.length >= 400 && <p className="w-full text-xs text-ink-500">Alleen de laatste 400 documenten zichtbaar.</p>}
          </Werkweek>
        </>}
      />
    </div>
  );
}
