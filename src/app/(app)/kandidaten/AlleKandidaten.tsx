import Link from "next/link";
import { Users, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { SPOOR, type Spoor } from "@/lib/spoor";
import { weergaveVan } from "@/lib/kandidaten-lijst";
import { WervingFlow } from "./WervingFlow";
import { KandidatenTable } from "./KandidatenTable";
import { kandidaatLijstData } from "./rijen";

export type SP = {
  q?: string;
  discipline?: string;
  rating?: string;
  availability?: string;
  map?: string;
  error?: string;
};

/**
 * De talentpool van één spoor (Projecten of WNS+Deta vast): de hele lijst in de
 * v2-stijl. De oude mappen zijn weergaven geworden; de filters uit de URL
 * (?map=, ?q=, ?discipline=) blijven werken als beginstand, zodat de links uit
 * de werving-flow en oude bookmarks blijven kloppen.
 */
export async function AlleKandidaten({ sp, spoor }: { sp: SP; spoor: Spoor }) {
  const pad = SPOOR[spoor];
  const { rijen, clients, vacancies } = await kandidaatLijstData({ spoor });

  // Beginstand uit de URL: de werving-flow linkt naar ?map=beoordelen.
  const weergave = weergaveVan(sp.map);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {sp.error === "in-use" && (
        <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze kandidaat kan niet verwijderd worden zolang er sollicitaties aan gekoppeld zijn.
        </p>
      )}
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Nog geen kandidaten"
            description="Voeg je eerste kandidaat toe om de talentpool op te bouwen."
            action={
              <Link href={`/kandidaten/nieuw?spoor=${spoor}`} className={buttonVariants()}>
                <Plus className="h-4 w-4" /> Nieuwe kandidaat
              </Link>
            }
          />
        </div>
      ) : (
        <KandidatenTable
          kandidaten={rijen}
          titel={pad.label}
          nieuwHref={`/kandidaten/nieuw?spoor=${spoor}`}
          beginWeergave={weergave}
          beginZoek={sp.q?.trim() ?? ""}
          beginDiscipline={sp.discipline ?? ""}
          clients={clients}
          vacancies={vacancies}
          flow={<WervingFlow spoor={spoor} actief={weergave === "beoordelen" ? "beoordelen" : "pool"} />}
        />
      )}
    </div>
  );
}
