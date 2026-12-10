import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { monthMatrix, monthLabel, monthKey, startOfDay } from "@/lib/agenda";
import { dagKey, laagVan, tellingen } from "@/lib/agenda-lagen";
import { feedLagen, feedToken } from "@/lib/agenda-feed";
import { sessionSigningSecret } from "@/lib/auth-policy";
import { dashboardBaseUrl } from "@/lib/public-api";
import { AgendaKop } from "./AgendaKop";
import { AgendaCalendar } from "./AgendaCalendar";
import { AgendaRail } from "./AgendaRail";
import { KoppelPaneel } from "./KoppelPaneel";
import { TakenPaneel } from "./TakenPaneel";
import { VerlofPaneel } from "./VerlofPaneel";
import { agendaData } from "./lagen-data";

export const metadata = { title: "Agenda" };
export const dynamic = "force-dynamic";

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string; paneel?: string; ok?: string; error?: string }>;
}) {
  const { m, paneel, ok, error } = await searchParams;

  const nu = new Date();
  let jaar = nu.getFullYear();
  let maand = nu.getMonth();
  if (m && /^\d{4}-\d{2}$/.test(m)) {
    const [j, mo] = m.split("-").map(Number);
    if (mo >= 1 && mo <= 12) {
      jaar = j;
      maand = mo - 1;
    }
  }

  // Het zichtbare rooster: zes weken vanaf de maandag vóór de 1e.
  const weken = monthMatrix(jaar, maand);
  const roosterStart = weken[0][0];
  const laatste = weken[weken.length - 1][6];
  const roosterEind = new Date(laatste.getFullYear(), laatste.getMonth(), laatste.getDate() + 1);

  const { items, afspraken, mij, gebruikerId, lagen, outlook, taakRijen, verlofRijen, collegas } = await agendaData(
    roosterStart,
    roosterEind,
    nu,
  );

  const vandaag = dagKey(startOfDay(nu));
  const som = tellingen(items, vandaag);
  const vorige = new Date(jaar, maand - 1, 1);
  const volgende = new Date(jaar, maand + 1, 1);

  // De persoonlijke telefoonfeed: één geheime URL per gebruiker, ondertekend
  // met het AUTH_SECRET. Zonder ingelogde gebruiker (de open ontwikkelmodus)
  // of zonder veilig secret is er niets om te ondertekenen.
  const secret = sessionSigningSecret();
  const feedtoken = gebruikerId ? feedToken(gebruikerId, secret) : null;
  const feedMelding = !gebruikerId
    ? "Je bent nu zonder account in het dashboard (de open ontwikkelmodus). Log in met je @q4s.nl-account; dan staat je persoonlijke agenda-link hier."
    : !secret
      ? "De beheerder moet eerst een veilige AUTH_SECRET in de omgeving zetten; daarna staat je persoonlijke agenda-link hier."
      : null;

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <AgendaKop
        titel="Agenda"
        aantal={som.teDoen > 0 ? som.teDoen : undefined}
        omschrijving={
          <>
            Alles wat belangrijk is op één plek: afspraken, taken, afwezigheid, verjaardagen, feestdagen en wat er
            vervalt
            {som.telaat > 0 && (
              <>
                {" "}
                · <span className="font-semibold text-red-700">{som.telaat} vraagt nu aandacht</span>
              </>
            )}
            .
          </>
        }
        acties={
          <Link href="/agenda/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Afspraak
          </Link>
        }
      />

      <div className="grid min-w-0 gap-6 border-t border-ink-100 px-6 py-6 xl:grid-cols-[minmax(0,1fr)_336px]">
        <AgendaCalendar
          maandLabel={monthLabel(jaar, maand)}
          vorigeHref={`/agenda?m=${monthKey(vorige.getFullYear(), vorige.getMonth())}`}
          volgendeHref={`/agenda?m=${monthKey(volgende.getFullYear(), volgende.getMonth())}`}
          vandaagHref="/agenda"
          weken={weken.map((w) => w.map(dagKey))}
          maandNummer={maand}
          vandaag={vandaag}
          items={items}
          afspraken={afspraken}
          mij={mij}
          lagen={lagen}
        />

        <AgendaRail
          items={items}
          vandaag={vandaag}
          paneel={paneel}
          taken={taakRijen.filter((t) => !t.klaar)}
          takenPaneel={<TakenPaneel rijen={taakRijen} collegas={collegas} nu={nu} />}
          verlofPaneel={
            <VerlofPaneel
              rijen={verlofRijen}
              collegas={collegas}
              nu={nu}
              ok={Boolean(ok)}
              fout={error}
            />
          }
          koppelPaneel={
            <KoppelPaneel
              token={feedtoken}
              melding={feedMelding}
              basisUrl={dashboardBaseUrl()}
              lagen={feedLagen(lagen).map((id) => laagVan(id).label)}
              outlook={{ gekoppeld: outlook.ok, melding: outlook.melding }}
            />
          }
        />
      </div>
    </div>
  );
}
