import { Mail } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { emailLogoDataUri, defaultBadgeDataUris } from "@/lib/email";
import { eigenAccount } from "../toegang";
import { db } from "@/lib/db";
import {
  signatureFromSettings,
  renderSignatureDocument,
  renderSignatureHtml,
  renderSignatureText,
} from "@/lib/email-signature";
import { metAdres } from "@/lib/bedrijfsadres";
import { CopySignatureButton } from "./CopySignatureButton";

export const metadata = { title: "E-mailhandtekening" };
export const dynamic = "force-dynamic";

export default async function HandtekeningPage() {
  const sessionUser = await eigenAccount();
  const settings = await db.companySettings.findUnique({ where: { id: "default" }, select: {
    emailSigWebsite:true, emailSigAddress:true, emailSigBadgesJson:true, emailSigDisclaimer:true,
    kvkNumber:true, phone:true, email:true, website:true, address:true, postalCode:true, city:true, country:true,
  }});
  const logo = emailLogoDataUri() ?? "";

  // Naam/functie/telefoon/e-mail komen van het ingelogde account, zodat iedereen
  // zijn EIGEN handtekening klaar heeft staan.

  const account = sessionUser
    ? await db.appUser.findUnique({
        where: { id: sessionUser.id },
        select: { name: true, jobTitle: true, phone: true, email: true },
      })
    : null;

  // De telefoon/functie beheer je op de medewerkerspagina (Gegevens & contract).
  // Zoek daarom het medewerker-record op via het e-mailadres van het account en
  // gebruik dát als bron; val terug op het account als er geen medewerker is.
  const employee = account?.email
    ? await db.employee.findUnique({
        where: { email: account.email.toLowerCase() },
        select: { firstName: true, lastName: true, jobTitle: true, phone: true },
      })
    : null;

  const signer = {
    name:
      account?.name ||
      [employee?.firstName, employee?.lastName].filter(Boolean).join(" ") ||
      "",
    jobTitle: employee?.jobTitle || account?.jobTitle || "",
    phone: employee?.phone || account?.phone || "",
    email: account?.email || "",
  };

  const sig = signatureFromSettings(settings ? metAdres(settings) : {}, logo, signer);
  // Standaard staan de Q4S-keurmerken (DNV/VCU/SNA) al ingebed. Heeft het bedrijf
  // eigen badge-URL's ingevuld, dan winnen die; anders tonen we de ingebedde set.
  const customBadges = sig.badges;
  sig.badges = customBadges.length ? customBadges : defaultBadgeDataUris();

  const previewDoc = renderSignatureDocument(sig);
  const copyHtml = renderSignatureHtml(sig);
  const copyText = renderSignatureText(sig);

  return (
    <div className="space-y-6">
      <PageHeader title="E-mailhandtekening" description="Kopieer je persoonlijke handtekening naar Outlook of Gmail." />
      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <div className="space-y-6">
          {/* Persoonlijke gegevens — komen uit het account. */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-brand-600" /> Jouw gegevens
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-ink-400">Naam</span>
                  <p className="text-sm text-ink-800">{sig.name || "—"}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-ink-400">Functie</span>
                  <p className="text-sm text-ink-800">{sig.role || "—"}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-ink-400">Telefoon</span>
                  <p className="text-sm text-ink-800">{sig.phone || "—"}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-ink-400">E-mail</span>
                  <p className="text-sm text-ink-800">{sig.email || "—"}</p>
                </div>
              </div>
              <p className="text-xs text-ink-400">
                <Link href="/gebruikers/profiel" className="underline">Mijn profiel bekijken</Link>
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Jouw handtekening</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-lg border border-ink-200 bg-white">
              <iframe
                title="Handtekening-voorbeeld"
                srcDoc={previewDoc}
                className="h-[360px] w-full border-0"
              />
            </div>
            <div className="mt-4">
              <CopySignatureButton html={copyHtml} text={copyText} />
            </div>
            <p className="mt-3 text-xs text-ink-400">
              Klik op <strong className="font-medium text-ink-600">Kopieer handtekening</strong> en plak
              &apos;m in Outlook, Gmail of Word (Instellingen → Handtekening) — logo, links en opmaak gaan mee.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
