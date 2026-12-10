import { accessibleHubs } from "@/components/nav";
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
  "/online": "Vacatures, website, LinkedIn",
  "/socials/cv-generator": "Q4S-opmaak en inbox",
  "/agenda": "Kalender, taken, verlof",
  "/evaluaties": "VG en inlener",
  "/dashboard": "Omzet, marges, pipeline",
  "/data": "Documenten en analyses",
  "/audits": "ISO, NEN, VCU",
  "/gebruikers": "Gebruikers, e-mail, AI",
};

/** Goedemorgen/-middag/-avond in Nederlandse tijd (de server draait in UTC). */
function groet(): string {
  const uur = Number(new Intl.DateTimeFormat("nl-NL", { hour: "numeric", hour12: false, timeZone: "Europe/Amsterdam" }).format(new Date()));
  return uur < 12 ? "Goedemorgen" : uur < 18 ? "Goedemiddag" : "Goedenavond";
}

export default async function StartPage() {
  const [badges, notifications, user] = await Promise.all([getNavBadges(), getNotifications(), currentUser()]);
  const counts = hubActionCounts(badges, notifications);
  const open = Object.values(counts).reduce((a, b) => a + b, 0);
  const voornaam = user?.name?.split(" ")[0];
  const datum = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Amsterdam" }).format(new Date());

  // Alleen de werkplekken tonen waar deze gebruiker toegang toe heeft (ADMIN: alles).
  const hubs = accessibleHubs(user);

  return (
    <div className="relative mx-auto max-w-5xl pb-10 pt-4 sm:pt-8">
      {/* Zachte merkgloed achter de kop, zoals op de inlogpagina. */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[-6rem] -z-0 h-64 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-brand-100/60 blur-[90px]" />

      <header className="relative text-center">
        <p className="text-[13px] font-medium capitalize text-ink-400">{datum}</p>
        <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.02em] text-ink-900 sm:text-[32px]">
          {groet()}
          {voornaam ? `, ${voornaam}` : ""}
        </h1>
        <p className="mt-2 text-[14.5px] text-ink-500">
          {open > 0 ? (
            <>
              Er {open === 1 ? "staat" : "staan"}{" "}
              <span className="rounded-md bg-brand-50 px-1.5 py-0.5 font-semibold tabular-nums text-brand-700">{open}</span>{" "}
              {open === 1 ? "actie" : "acties"} open. Kies een app om te beginnen.
            </>
          ) : (
            "Alles is bijgewerkt. Kies een app om te beginnen."
          )}
        </p>
      </header>

      <div className="relative mt-10">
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
