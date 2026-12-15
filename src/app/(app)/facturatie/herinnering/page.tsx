import { AlertTriangle, Mail } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import { mailtoHref } from "@/lib/contact-link";
import { emailLogoDataUri, renderQ4sEmail, renderQ4sEmailText } from "@/lib/email";
import { resolveWeek } from "@/lib/facturatie-week";
import { getCompanySettings } from "@/lib/settings";
import { HERINNERING_AFZENDER, herinneringMail } from "@/lib/timesheet-herinnering";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// VOORBEELD / CONCEPT HERINNERING (/facturatie/herinnering).
//
// Zonder `?persoon=` is dit het algemene voorbeeld: zo ziet de mail eruit die
// een freelancer krijgt als hij na de deadline niets stuurde.
//
// Mét `?persoon=<consultantId>&week=<2026-W49>` is het het CONCEPT voor die ene
// persoon: dezelfde mail, met zijn naam en adres erin, plus de knop die hem in de
// eigen mailclient openzet. Het dashboard verstuurt hier NIETS — de mens leest
// het concept na en drukt zelf op verzenden.
//
// De mailtekst komt uit de bestaande `herinneringMail()` (src/lib/timesheet-
// herinnering.ts), dezelfde functie als de automatische herinnering gebruikt, dus
// voorbeeld en werkelijkheid lopen nooit uit elkaar.
// ---------------------------------------------------------------------------

export const metadata = { title: "Herinnering" };
export const dynamic = "force-dynamic";

export default async function HerinneringVoorbeeld({
  searchParams,
}: {
  searchParams: Promise<{ persoon?: string; week?: string; bron?: string }>;
}) {
  const sp = await searchParams;
  const now = new Date();

  // Zonder week: de week waarvan de deadline net voorbij is (= vorige week),
  // precies zoals de automatische herinnering hem kiest.
  const vorige = new Date(now);
  vorige.setDate(vorige.getDate() - 7);
  const week = resolveWeek(sp.week ?? null, sp.week ? now : vorige);

  const persoon = sp.persoon
    ? await db.consultant.findUnique({
        where: { id: sp.persoon },
        select: { firstName: true, lastName: true, email: true, employmentType: true },
      })
    : null;

  const isZZP = persoon ? (persoon.employmentType ?? "").toUpperCase() === "ZZP" : true;
  const naam = persoon ? `${persoon.firstName} ${persoon.lastName}`.trim() : null;

  const { subject, content } = herinneringMail(
    { voornaam: persoon?.firstName ?? "Jordy", isoWeek: week.isoWeek, bereik: week.bereik, isZZP },
    await getCompanySettings(),
  );
  const html = renderQ4sEmail(content, { logoSrc: emailLogoDataUri() ?? undefined });
  const href = persoon
    ? mailtoHref({ to: persoon.email, subject, body: renderQ4sEmailText(content) })
    : null;

  const terug = `/facturatie?stap=inleveren${sp.bron === "echt" ? "&bron=echt" : ""}${
    sp.week ? `&week=${sp.week}` : ""
  }`;

  return (
    <div className="space-y-6">
      <BackLink href={terug}>Terug naar deze week</BackLink>
      <PageHeader
        title={persoon ? `Herinnering voor ${naam}` : "Voorbeeld herinnering"}
        description={
          persoon
            ? `Week ${week.isoWeek} · ${week.bereik} · Lees het concept na en verstuur het zelf — het dashboard mailt niets.`
            : "Zo ziet de automatische mail eruit (voorbeeldnaam Jordy, ZZP)."
        }
        actions={
          persoon ? (
            <a
              href={href ?? undefined}
              aria-disabled={href ? undefined : "true"}
              title={
                href
                  ? `Zet deze mail klaar in je mailprogramma, gericht aan ${persoon.email}`
                  : `${naam} heeft geen e-mailadres in het dossier — vul dat eerst aan`
              }
              className={cn(
                buttonVariants({ size: "sm" }),
                !href && "pointer-events-none opacity-40",
              )}
            >
              <Mail className="h-3.5 w-3.5" /> Mail klaarzetten
            </a>
          ) : undefined
        }
      />

      {persoon && !persoon.email?.trim() && (
        <p className="flex items-start gap-2 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Er staat geen e-mailadres bij {naam}. Vul dat eerst aan in het dossier, dan kun je de
            herinnering klaarzetten.
          </span>
        </p>
      )}

      <Card className="overflow-hidden">
        <dl className="grid gap-x-6 gap-y-1 border-b border-ink-100 px-5 py-3 text-[13px] sm:grid-cols-[6rem_1fr]">
          <dt className="text-ink-400">Van</dt>
          <dd className="text-ink-900">{HERINNERING_AFZENDER}</dd>
          <dt className="text-ink-400">Aan</dt>
          <dd className="text-ink-900">
            {persoon ? persoon.email?.trim() || "— geen adres in het dossier —" : "de freelancer"}
          </dd>
          <dt className="text-ink-400">Onderwerp</dt>
          <dd className="font-medium text-ink-900">{subject}</dd>
        </dl>
        <iframe title="Voorbeeld" srcDoc={html} className="h-[720px] w-full bg-white" />
      </Card>

      <p className="text-xs text-ink-400">
        Dit scherm zet alleen klaar. Er gaat pas een mail weg als je hem in je eigen mailprogramma
        verstuurt.
      </p>
    </div>
  );
}
