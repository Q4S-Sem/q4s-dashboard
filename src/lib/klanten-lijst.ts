// Pure logica achter de klantenlijst (v2): weergaven, status, "laatste contact"
// en de Excel/CSV-export. Geen database, dus client-importeerbaar en testbaar.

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

/** "vandaag", "gisteren", "3 dagen", "2 weken", "4 mnd", "1 jaar". */
export function sinds(iso: string | null, nu: Date = new Date()): string {
  if (!iso) return "—";
  const dagen = Math.floor((nu.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (dagen <= 0) return "vandaag";
  if (dagen === 1) return "gisteren";
  if (dagen < 7) return `${dagen} dagen`;
  if (dagen < 31) return `${Math.floor(dagen / 7)} ${dagen < 14 ? "week" : "weken"}`;
  if (dagen < 365) return `${Math.floor(dagen / 30.4)} mnd`;
  return `${Math.floor(dagen / 365)} jaar`;
}

/** "https://www.voorbeeld.nl/nl/" → "voorbeeld.nl". */
export function domein(url: string): string {
  return url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "");
}

/** CSV met puntkomma (opent direct goed in Nederlandse Excel), velden altijd gequote. */
export function naarCsv(rijen: KlantLijstRij[]): string {
  const q = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const kop = ["Bedrijf", "Plaats", "Contact", "Telefoon", "E-mail", "Actief", "Omzet dit jaar", "Openstaand"];
  const regels = rijen.map((r) =>
    [r.companyName, r.city, r.contactName, r.phone, r.email, r.lopend.length, r.omzetJaar.toFixed(2).replace(".", ","), r.openstaand.toFixed(2).replace(".", ",")]
      .map(q)
      .join(";"),
  );
  return "\uFEFF" + [kop.map(q).join(";"), ...regels].join("\r\n");
}
