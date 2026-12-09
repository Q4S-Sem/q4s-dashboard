import type { NotifGroup } from "@/lib/notifications";
import type { AppIconName } from "@/components/ui/app-icon";

// ---------------------------------------------------------------------------
// Meldingen op prioriteit. Pure functie over de bestaande tellingen uit
// getNotifications(): geen extra queries. Volgorde = eerst WANNEER (te laat >
// vandaag > binnenkort), dan WAT (geld en compliance boven de rest), dan hoeveel.
// ---------------------------------------------------------------------------

export type Urgentie = "nu" | "vandaag" | "binnenkort";

type Meta = { gewicht: number; icoon: AppIconName; uitleg: string; actie: string };

/** Lager gewicht = belangrijker. Onbekende sleutels zakken naar onderen. */
export const MELDING_META: Record<string, Meta> = {
  betalen: { gewicht: 1, icoon: "coins", uitleg: "ZZP-facturen die (bijna) over de betaaltermijn zijn", actie: "Betalen" },
  "factuur-afwijking": { gewicht: 2, icoon: "search", uitleg: "Ontvangen factuur klopt niet met het plaatsingstarief", actie: "Controleren" },
  certificeringen: { gewicht: 3, icoon: "cert", uitleg: "Certificaten die verlopen zijn of binnenkort verlopen", actie: "Certificaat opvragen" },
  "plaatsing-einde": { gewicht: 4, icoon: "agenda", uitleg: "Plaatsing in de laatste maand: verlengen of afronden", actie: "Verlengen of afronden" },
  "contract-verval": { gewicht: 5, icoon: "contract", uitleg: "Contract vervalt binnen een maand of is al verlopen", actie: "Verlengen of opnieuw opstellen" },
  facturen: { gewicht: 6, icoon: "receipt", uitleg: "Verzonden verkoopfacturen die nog niet betaald zijn", actie: "Herinnering sturen" },
  inbox: { gewicht: 7, icoon: "tray", uitleg: "Binnengekomen urenstaten die nog verwerkt moeten worden", actie: "Verwerken" },
  opvolging: { gewicht: 8, icoon: "phone", uitleg: "Klanten en kandidaten die je zou terugbellen of mailen", actie: "Opvolgen" },
  sollicitaties: { gewicht: 9, icoon: "user", uitleg: "Nieuwe sollicitaties die nog beoordeeld moeten worden", actie: "Beoordelen" },
  msp: { gewicht: 10, icoon: "vacature", uitleg: "Ongelezen vacature-intakes van MSP's", actie: "Lezen" },
  taken: { gewicht: 11, icoon: "clipboard", uitleg: "Openstaande taken", actie: "Afvinken" },
  agenda: { gewicht: 12, icoon: "agenda", uitleg: "Geplande afspraken", actie: "Bekijken" },
};
const ONBEKEND: Meta = { gewicht: 99, icoon: "search", uitleg: "", actie: "Openen" };

export type Prioriteit = NotifGroup & Meta & { urgentie: Urgentie; aantal: number };

export function urgentieVan(g: Pick<NotifGroup, "late" | "today">): Urgentie {
  return g.late > 0 ? "nu" : g.today > 0 ? "vandaag" : "binnenkort";
}

const RANG: Record<Urgentie, number> = { nu: 0, vandaag: 1, binnenkort: 2 };

export function opPrioriteit(groups: readonly NotifGroup[]): Prioriteit[] {
  return groups
    .filter((g) => g.late + g.today + g.future > 0)
    .map((g) => ({ ...g, ...(MELDING_META[g.key] ?? ONBEKEND), urgentie: urgentieVan(g), aantal: g.late + g.today + g.future }))
    .sort(
      (a, b) =>
        RANG[a.urgentie] - RANG[b.urgentie] ||
        a.gewicht - b.gewicht ||
        b.late - a.late ||
        b.today - a.today ||
        b.aantal - a.aantal,
    );
}
