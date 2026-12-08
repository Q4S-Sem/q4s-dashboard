import Link from "next/link";
import { UserCheck } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { BESCHIKBAAR_WEERGAVEN, weergaveVanStatus } from "@/lib/kandidaten-lijst";
import { KandidatenTable } from "../KandidatenTable";
import { kandidaatLijstData } from "../rijen";

export const metadata = { title: "Beschikbaarheid" };
export const dynamic = "force-dynamic";

type SP = { q?: string; discipline?: string; status?: string };

/**
 * Beschikbaarheid: dezelfde lijst als de talentpool, maar met de vier
 * beschikbaarheids-statussen als weergaven. De oude tabs (?status=BESCHIKBAAR)
 * en filters (?q=, ?discipline=) blijven werken als beginstand, zodat
 * bestaande links en bookmarks blijven kloppen.
 */
export default async function BeschikbaarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { rijen, clients, vacancies } = await kandidaatLijstData({});

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<UserCheck className="h-6 w-6" />}
            title="Nog geen kandidaten"
            description="Zet de beschikbaarheid van een kandidaat in de talentpool om ze hier te zien."
            action={
              <Link href="/kandidaten" className={buttonVariants({ variant: "outline" })}>
                Naar talentpool
              </Link>
            }
          />
        </div>
      ) : (
        <KandidatenTable
          kandidaten={rijen}
          titel="Beschikbaarheid"
          omschrijving="Wie is nu beschikbaar, wie binnenkort en vanaf wanneer. Klik op een rij voor het snel-paneel; daar wijzig je de beschikbaarheid."
          nieuwHref="/kandidaten/nieuw"
          weergaven={BESCHIKBAAR_WEERGAVEN}
          beginWeergave={weergaveVanStatus(sp.status)}
          beginZoek={sp.q?.trim() ?? ""}
          beginDiscipline={sp.discipline ?? ""}
          clients={clients}
          vacancies={vacancies}
        />
      )}
    </div>
  );
}
