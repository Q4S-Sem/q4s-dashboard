// Pure bouwstenen die élke v2-lijst gebruikt: "hoe lang geleden", de domeinnaam
// uit een website en de Excel/CSV-export. Geen database, dus client-importeerbaar
// en los te testen. Per lijst staat de eigen logica in `src/lib/<x>-lijst.ts`.

/** De tonen van een status-pil (zie `Pil` in src/components/ui/lijst.tsx).
 *  Elke lijst geeft zijn status terug als `{ label, toon }`. */
export type Toon = "groen" | "amber" | "rood" | "grijs";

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

/** Hoe lang nog: "vandaag", "morgen", "5 dagen", "3 weken" — en "2 weken terug"
 *  als de datum al voorbij is. Voor einddatums en vervaldatums. */
export function tot(iso: string | null, nu: Date = new Date()): string {
  if (!iso) return "—";
  // In hele kalenderdagen rekenen: vanmiddag is nog "vandaag", niet "morgen".
  const dagnummer = (d: Date) => Math.floor(d.getTime() / 86_400_000);
  const dagen = dagnummer(new Date(iso)) - dagnummer(nu);
  if (dagen < 0) return `${sinds(iso, nu)} terug`;
  if (dagen === 0) return "vandaag";
  if (dagen === 1) return "morgen";
  if (dagen < 7) return `${dagen} dagen`;
  if (dagen < 31) return `${Math.floor(dagen / 7)} ${dagen < 14 ? "week" : "weken"}`;
  if (dagen < 365) return `${Math.floor(dagen / 30.4)} mnd`;
  return `${Math.floor(dagen / 365)} jaar`;
}

/** "https://www.voorbeeld.nl/nl/" → "voorbeeld.nl". */
export function domein(url: string): string {
  return url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "");
}

/** Bedrag/getal met komma als decimaalteken, zoals Nederlandse Excel verwacht. */
export function csvGetal(n: number): string {
  return n.toFixed(2).replace(".", ",");
}

/** Byte-order mark: zonder dit opent Excel de CSV in de verkeerde tekenset. */
const BOM = String.fromCharCode(0xfeff);

/** CSV met puntkomma (opent direct goed in Nederlandse Excel), velden altijd gequote. */
export function naarCsv(kop: string[], regels: (string | number | null)[][]): string {
  const q = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return BOM + [kop, ...regels].map((r) => r.map(q).join(";")).join("\r\n");
}

/** Blob-download van een CSV in de browser (lijstknop "Excel"). */
export function downloadCsv(csv: string, bestandsnaam: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: bestandsnaam });
  a.click();
  URL.revokeObjectURL(url);
}
