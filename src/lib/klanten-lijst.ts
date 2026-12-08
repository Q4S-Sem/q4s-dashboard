// Pure logica achter de klantenlijst (v2): weergaven, status en de kolommen van
// de Excel/CSV-export. Geen database, dus client-importeerbaar en testbaar.
// `sinds`, `domein` en de CSV-opmaak zelf zijn gedeeld: zie src/lib/lijst.ts.

import { csvGetal, naarCsv as csv } from "./lijst";

export type KlantLijstRij = {
  id: string;
  companyName: string;
  city: string | null;
  website: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  invoiceEmail: string | null;
  paymentTermDays: number;
  placements: number;
  /** Lopend werk: wie werkt er nu, voor het snel-paneel. */
  lopend: { id: string; naam: string; functie: string; sinds: string }[];
  omzetJaar: number;
  openstaand: number;
  /** ISO-datum van het laatste contactmoment (notitie, factuur of plaatsing). */
  laatsteContact: string | null;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "werk", label: "Met werk" },
  { id: "open", label: "Openstaand" },
  { id: "slapend", label: "Slapend" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

export function inWeergave(r: KlantLijstRij, w: Weergave): boolean {
  if (w === "werk") return r.lopend.length > 0;
  if (w === "open") return r.openstaand > 0.005;
  if (w === "slapend") return r.lopend.length === 0;
  return true;
}

export function klantStatus(r: KlantLijstRij): { label: string; toon: "groen" | "grijs" } {
  if (r.lopend.length > 0) return { label: `${r.lopend.length} actief`, toon: "groen" };
  return { label: r.placements > 0 ? "Eerder werk" : "Nog geen werk", toon: "grijs" };
}

/** Excel-export van de zichtbare (of geselecteerde) klanten. */
export function naarCsv(rijen: KlantLijstRij[]): string {
  return csv(
    ["Bedrijf", "Plaats", "Contact", "Telefoon", "E-mail", "Actief", "Omzet dit jaar", "Openstaand"],
    rijen.map((r) => [
      r.companyName, r.city, r.contactName, r.phone, r.email, r.lopend.length,
      csvGetal(r.omzetJaar), csvGetal(r.openstaand),
    ]),
  );
}
