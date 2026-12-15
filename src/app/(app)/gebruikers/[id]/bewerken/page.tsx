import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { parseHrefList } from "@/lib/session";
import { migrateAccessHrefs, navTree } from "@/components/nav";
import { GebruikerForm } from "../../GebruikerForm";
import { updateUser } from "../../actions";
import { beheerder } from "../../toegang";

export const metadata = { title: "Gebruiker bewerken" };
export const dynamic = "force-dynamic";

export default async function GebruikerBewerkenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await beheerder();
  const user = await db.appUser.findUnique({ where: { id }, select: {
    id: true, name: true, email: true, phone: true, jobTitle: true, role: true, active: true, allowedHubs: true, allowedPages: true,
  }});
  if (!user) notFound();
  const isSelf = me?.id === user.id;

  return (
    <div className="max-w-3xl space-y-6">
      <BackLink href="/gebruikers">Terug naar gebruikers</BackLink>
      <PageHeader title="Gebruiker bewerken" description={user.name} />

      <GebruikerForm
        action={updateUser}
        user={user}
        isSelf={isSelf}
        submitLabel="Wijzigingen opslaan"
        cancelHref="/gebruikers"
        navTree={navTree()}
        initialHubs={migrateAccessHrefs(parseHrefList(user.allowedHubs))}
        initialPages={migrateAccessHrefs(parseHrefList(user.allowedPages))}
      />

      <p className="text-sm text-ink-600">Proefversie · wijzigingen worden niet opgeslagen.</p>
    </div>
  );
}
