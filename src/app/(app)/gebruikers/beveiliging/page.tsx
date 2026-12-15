import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import { eigenAccount } from "../toegang";
import { Gegevens } from "../Gegevens";

export const metadata = { title: "Beveiliging" };
export default async function Beveiliging() {
  const me = await eigenAccount();
  const account = await db.appUser.findUniqueOrThrow({ where: { id: me.id }, select: { lastLoginAt: true } });
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="Beveiliging" description="Je eigen account en huidige sessie." />
    <Gegevens velden={{ Inlognaam: me.email, "Laatst ingelogd": account.lastLoginAt?.toLocaleString("nl-NL", {timeZone:"Europe/Amsterdam"}) ?? "Niet geregistreerd",
      Wachtwoord: "Wijzigen is uitgeschakeld in de proefversie", Tweestapsverificatie: "Niet beschikbaar in dit dashboard" }}/>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-200 p-4 text-sm">
      <div><b>Huidige sessie</b><p className="text-ink-600">Uitloggen geldt alleen voor deze browser.</p></div>
      <a className={buttonVariants({ variant: "outline" })} href="/api/auth/logout">Uitloggen</a>
    </div>
  </div>;
}
