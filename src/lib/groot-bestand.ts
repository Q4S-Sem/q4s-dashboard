import { MAX_UPLOAD_BYTES } from "./upload-policy";

// Grote uploads (bv. een verzamelstaat van 5 weken, 6 MB): Vercel laat per
// verzoek maar ±4,5 MB door. Daarom gaat zo'n bestand in stukken naar de opslag
// (`_staging/<id>/<i>`, server action `bewaarStuk`), en stuurt het formulier
// alleen een verwijzing mee. `vulGroteBestanden` (server) plakt de stukken weer
// tot een File, zodat de bestaande acties niets merken.

/** Vanaf deze grootte gaat een bestand via de opslag. */
export const GROOT_VANAF = 3.5 * 1024 * 1024;
/** Eén stuk per verzoek, ruim onder de grens. */
export const STUK_BYTES = 3 * 1024 * 1024;
export const GROOT_PREFIX = "groot:";

export type GrootRef = { id: string; naam: string; type: string; stukken: number; grootte: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const geldigId = (id: unknown): id is string => typeof id === "string" && UUID.test(id);
export const MAX_STUKKEN = Math.ceil(MAX_UPLOAD_BYTES / STUK_BYTES);

/** Een verwijzing uit het formulier — onbetrouwbaar, dus streng nagelopen. */
export function leesGrootRef(waarde: string): GrootRef | null {
  if (!waarde.startsWith(GROOT_PREFIX)) return null;
  let r: Partial<GrootRef>;
  try {
    r = JSON.parse(waarde.slice(GROOT_PREFIX.length));
  } catch {
    return null;
  }
  const { id, naam, type, stukken, grootte } = r;
  if (!geldigId(id) || typeof naam !== "string" || !naam || naam.length > 255 || typeof type !== "string") return null;
  if (!Number.isInteger(stukken) || !Number.isInteger(grootte) || grootte! <= 0 || grootte! > MAX_UPLOAD_BYTES) return null;
  if (stukken !== Math.ceil(grootte! / STUK_BYTES)) return null;
  return { id, naam, type, stukken: stukken!, grootte: grootte! };
}
