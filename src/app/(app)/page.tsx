import { accessibleHubs } from "@/components/nav";
import { PageHeader } from "@/components/ui/page-header";
import { getNavBadges } from "@/lib/facturatie";
import { getNotifications, hubActionCounts } from "@/lib/notifications";
import { currentUser } from "@/lib/session";
import { AppsRaster } from "./apps-raster";

export const metadata = { title: "Start" };
export const dynamic = "force-dynamic"; // live tellingen van openstaande acties

/**
 * Eén regel onder de naam van de werkplek, zodat je ook zonder voorkennis ziet
 * wat er achter een tegel zit. Zodra er acties openstaan wijkt deze regel voor
 * de teller. Staat hier en niet in `nav.ts`: het is schermtekst, geen navigatie.
 */
const SUBTITEL: Record<string, string> = {
  "/klanten": "Klanten en medewerkers",
  "/facturatie": "Uren, facturen, betalingen",
  "/contracten": "Opstellen en ondertekenen",
  "/recruitment": "Kandidaten en vacatures",
  "/socials": "LinkedIn en campagnes",
  "/socials/cv-generator": "Q4S-opmaak en inbox",
  "/agenda": "Kalender, taken, verlof",
  "/evaluaties": "VG en inlener",
  "/dashboard": "Omzet, marges, pipeline",
  "/data": "Documenten en analyses",
  "/audits": "ISO, NEN, VCU",
  "/gebruikers": "Gebruikers, e-mail, AI",
};

export default async function StartPage() {
  const [badges, notifications, user] = await Promise.all([getNavBadges(), getNotifications(), currentUser()]);
  const counts = hubActionCounts(badges, notifications);
  const open = Object.values(counts).reduce((a, b) => a + b, 0);

  // Alleen de werkplekken tonen waar deze gebruiker toegang toe heeft (ADMIN: alles).
  const hubs = accessibleHubs(user);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Alle apps"
        description={
          open > 0
            ? `${open} ${open === 1 ? "actie staat" : "acties staan"} open — de tellers wijzen de weg.`
            : "Alles is bijgewerkt. Kies een werkplek om te beginnen."
        }
      />

      <div className="mt-7">
        <AppsRaster
          apps={hubs.map((h) => ({
            href: h.start ?? h.href,
            label: h.label,
            sub: SUBTITEL[h.href] ?? "",
            illustration: h.illustration,
            count: counts[h.href] ?? 0,
          }))}
        />
      </div>
    </div>
  );
}
