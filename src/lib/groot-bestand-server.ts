import { deleteObject, getObject } from "./storage";
import { leesGrootRef } from "./groot-bestand";

export const stukKey = (id: string, i: number) => `_staging/${id}/${i}`;

/**
 * Vervang in een formulier elke `groot:`-verwijzing door het echte bestand (de
 * stukken uit de opslag aan elkaar). Volgorde van de velden blijft gelijk, dus
 * de actie daarna leest gewoon Files. Ongeldige verwijzing → gooit.
 */
export async function vulGroteBestanden(formData: FormData): Promise<void> {
  for (const veld of new Set(formData.keys())) {
    const waarden = formData.getAll(veld);
    if (!waarden.some((w) => typeof w === "string" && leesGrootRef(w))) continue;
    const nieuw: FormDataEntryValue[] = [];
    for (const w of waarden) {
      const ref = typeof w === "string" ? leesGrootRef(w) : null;
      if (!ref) {
        nieuw.push(w);
        continue;
      }
      const stukken = await Promise.all(Array.from({ length: ref.stukken }, (_, i) => getObject(stukKey(ref.id, i))));
      const bytes = Buffer.concat(stukken);
      if (bytes.length !== ref.grootte) throw new Error(`${ref.naam}: upload onvolledig, probeer opnieuw`);
      nieuw.push(new File([bytes], ref.naam, { type: ref.type || "application/octet-stream" }));
      // ponytail: afgebroken uploads blijven in _staging/ staan; R2-levenscyclusregel (1 dag) als dat gaat tellen.
      await Promise.all(stukken.map((_, i) => deleteObject(stukKey(ref.id, i))));
    }
    formData.delete(veld);
    for (const w of nieuw) formData.append(veld, w);
  }
}
