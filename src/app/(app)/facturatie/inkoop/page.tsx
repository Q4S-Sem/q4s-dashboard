import { echteFacturatie } from "@/lib/livegang";
import { Werkweek } from "../Werkweek";
import { werkweken } from "@/lib/weekcijfers";
import { inWeekFilter, leesWeekFilter } from "@/lib/week-filter";
import { Upload } from "lucide-react";
import { inkoopVergelijking, koppelAlle } from "@/lib/factuur-koppel";
import { testInkoop, testVerkoop } from "@/lib/facturatie-testdata";
import { resolveWeek } from "@/lib/facturatie-week";
import { isAdminSession } from "@/lib/session";
import { Actie, BronSchakelaar, NogNiet, TestmodusBalk, bronHref } from "../TestBron";
import { UploadPaneel } from "../UploadPaneel";
import { echteInkoopRijen, echteVerkoopRijen } from "../koppel-data";
import { BankImport } from "./BankImport";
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
  searchParams: Promise<{ bron?: string; tab?: string; week?: string; tot?: string; klant?: string; persoon?: string; upload?: string; bank?: string }>;
}) {
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);
  const now = new Date();
  // Sleepvlak en bankafschrift staan dicht tot je ze opent (en alleen bij echt).
  const toonUpload = echt && sp.upload === "1";
  const toonBank = echt && sp.bank === "1";

  const [inkoop, verkoop] = echt
    ? await Promise.all([echteInkoopRijen(), echteVerkoopRijen()])
    : [testInkoop(now), testVerkoop(now)];
  // Het bankafschrift blijft beheerderswerk, net als de actie erachter.
  const isAdmin = toonBank ? await isAdminSession() : false;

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

  const filter = leesWeekFilter(sp);
  const filterRij = (r: InkoopRegel) => ({ weken: werkweken(r), klant: r.klantNaam, persoon: r.naam });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <InkoopTable
        rijen={regels.filter((r) => inWeekFilter(filterRij(r), filter))}
        nu={now.toISOString()}
        echt={echt}
        begin={sp.tab}
        acties={
          <>
            {/* Klapt het sleepvlak open; het uitlezen zelf doet UploadPaneel. */}
            <Actie
              href={echt ? bronHref("/facturatie/inkoop", echt, { week: sp.week, bank: sp.bank, upload: toonUpload ? undefined : "1" }) : null}
              title={
                echt
                  ? "Een ZZP-factuur erbij slepen; hij wordt uitgelezen en aan de juiste persoon en week gekoppeld"
                  : "In Testmodus wordt er niets opgeslagen — schakel naar Echte gegevens."
              }
            >
              <Upload className="h-3.5 w-3.5" /> Factuur inlezen
            </Actie>
            <Actie href={echt ? "/facturatie?toon=mist" : null} title="Wie moet nog een timesheet of factuur sturen, per week">Wie moet nog insturen?</Actie>
            <BronSchakelaar basePath="/facturatie/inkoop" echt={echt} extra={{ week: sp.week, upload: sp.upload, bank: sp.bank }} />
          </>
        }
        balk={<>
          {!echt && <TestmodusBalk />}
          {toonUpload && <UploadPaneel week={resolveWeek(sp.week ?? null, now).key} />}
          {toonBank &&
            (isAdmin ? (
              <BankImport />
            ) : (
              <NogNiet title="Alleen een beheerder kan een bankafschrift inlezen.">
                Bankafschrift inlezen
              </NogNiet>
            ))}
          <Werkweek basis="/facturatie/inkoop" filter={filter} extra={{ bron: echt ? "echt" : undefined }} rijen={regels.map(filterRij)} nu={now}>
            {regels.length >= 400 && <p className="w-full text-xs text-ink-500">Alleen de laatste 400 documenten zichtbaar.</p>}
          </Werkweek>
        </>}
      />
    </div>
  );
}
