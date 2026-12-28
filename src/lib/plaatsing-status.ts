import { db } from "./db";
import { blokkerend, ontbrekendVoorActief } from "./ontbrekende-gegevens";

/**
 * Pas de status van plaatsingen aan op hun volledigheid: ACTIVE met iets
 * ontbrekends dat factureren blokkeert → INCOMPLETE (niet in de facturatie), INCOMPLETE en nu compleet →
 * ACTIVE. Beëindigd/gearchiveerd blijft altijd ongemoeid.
 * Aanroepen na elke wijziging aan een plaatsing óf aan de werknemer.
 */
export async function syncPlaatsingStatus(where: { id: string } | { consultantId: string }): Promise<void> {
  const plaatsingen = await db.placement.findMany({
    where: { ...where, status: { in: ["ACTIVE", "INCOMPLETE"] } },
    select: { id: true, status: true, forceActive: true, clientId: true, costRate: true, chargeRate: true, consultant: true },
  });
  for (const p of plaatsingen) {
    const compleet = blokkerend(ontbrekendVoorActief({ heeftKlant: Boolean(p.clientId), ...p }, p.consultant)).length === 0;
    const status = compleet || p.forceActive ? "ACTIVE" : "INCOMPLETE";
    if (status !== p.status) await db.placement.update({ where: { id: p.id }, data: { status } });
  }
}
