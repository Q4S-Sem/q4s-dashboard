// ---------------------------------------------------------------------------
// De dubbel-melding op het scherm Beoordelen: "lijkt op Jan Jansen — zelfde
// e-mailadres, die staat al in de pool."
//
// Apart van `beoordelen.ts` omdat hiervoor de regels van de publieke instroom
// nodig zijn (src/lib/candidate-dedupe.ts) en dat bestand met de database
// praat. De functie hier is zelf puur: hij krijgt de al opgehaalde rijen mee,
// kijkt niets op en wijzigt niets — een treffer leidt NOOIT tot samenvoegen.
// ---------------------------------------------------------------------------

import { candidateDedupeKeys, pickDuplicateCandidate } from "./candidate-dedupe";
import type { Dubbel } from "./beoordelen";

/** Een kandidaat die we al kennen, met de gegevens waarop we vergelijken. */
export type BekendContact = {
  id: string;
  naam: string;
  email: string | null;
  phone: string | null;
  /** Wanneer dit dossier is aangemaakt — ISO; de oudste blijft het dossier. */
  binnen: string;
};

/** Waar we per rij op moeten vergelijken (meer velden mogen, die negeren we). */
export type TeVergelijken = { id: string; email: string | null; telefoon: string | null };

/**
 * Zoek per rij de bestaande kandidaat erachter. Er wordt gezocht in alle bekende
 * contactgegevens behálve de rij zelf, oudste eerst, zodat het oorspronkelijke
 * dossier het dossier blijft. E-mail weegt zwaarder dan telefoon (een nummer kan
 * van een partner of werkgever zijn) — zie `pickDuplicateCandidate`.
 */
export function dubbelen(rijen: TeVergelijken[], bekend: BekendContact[]): Record<string, Dubbel> {
  const oudsteEerst = [...bekend].sort((a, b) => a.binnen.localeCompare(b.binnen));
  const uitkomst: Record<string, Dubbel> = {};
  for (const r of rijen) {
    const treffer = pickDuplicateCandidate(
      oudsteEerst.filter((b) => b.id !== r.id),
      candidateDedupeKeys({ email: r.email, phone: r.telefoon }),
    );
    if (treffer) {
      uitkomst[r.id] = { id: treffer.candidate.id, naam: treffer.candidate.naam, waarop: treffer.matchedOn };
    }
  }
  return uitkomst;
}
