import { beheerder } from "../toegang";
import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { navTree } from "@/components/nav";
import { GebruikerForm } from "../GebruikerForm";
import { createUser } from "../actions";

export const metadata = { title: "Nieuwe gebruiker" };

export default async function NieuweGebruikerPage() {
  await beheerder();
  return (
    <div className="max-w-3xl space-y-6">
      <BackLink href="/gebruikers">
        Terug naar gebruikers
      </BackLink>
      <PageHeader
        title="Nieuwe gebruiker"
        description="Proefversie · wijzigingen worden niet opgeslagen."
      />
      <GebruikerForm
        action={createUser}
        submitLabel="Gebruiker opslaan"
        cancelHref="/gebruikers"
        navTree={navTree()}
        initialHubs={[]}
        initialPages={[]}
      />
    </div>
  );
}
