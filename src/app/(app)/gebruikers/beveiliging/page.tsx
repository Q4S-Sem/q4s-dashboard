import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import { isEmailConfigured } from "@/lib/email";
import { eigenAccount } from "../toegang";
import { Gegevens } from "../Gegevens";
import { PasswordForm } from "../PasswordForm";

export const metadata = { title: "Beveiliging" };
export const dynamic = "force-dynamic";
export default async function Beveiliging() {
  const me = await eigenAccount();
  const account = await db.appUser.findUniqueOrThrow({ where: { id: me.id }, select: { lastLoginAt: true } });
  // Zonder mailserver kan stap 2 (de code) nooit aankomen; dan is het eerlijker
  // om het formulier niet te tonen dan een code te beloven die niet komt.
  const mail = isEmailConfigured();
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="Beveiliging" description="Je eigen account en huidige sessie." />
    <Gegevens velden={{ Inlognaam: me.email, "Laatst ingelogd": account.lastLoginAt?.toLocaleString("nl-NL", {timeZone:"Europe/Amsterdam"}) ?? "Niet geregistreerd",
      Wachtwoord: mail ? "Zelf te wijzigen — met een code per e-mail" : "Vraag een beheerder je wachtwoord te wijzigen",
      Tweestapsverificatie: "Niet beschikbaar in dit dashboard" }}/>
    {mail
      ? <PasswordForm email={me.email}/>
      : <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          E-mail versturen is op dit systeem nog niet ingesteld, dus we kunnen je geen bevestigingscode sturen. Vraag een beheerder om je wachtwoord te wijzigen.
        </p>}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-200 p-4 text-sm">
      <div><b>Huidige sessie</b><p className="text-ink-600">Uitloggen geldt alleen voor deze browser.</p></div>
      <a className={buttonVariants({ variant: "outline" })} href="/api/auth/logout">Uitloggen</a>
    </div>
  </div>;
}
