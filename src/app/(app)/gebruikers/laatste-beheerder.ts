/**
 * Bescherming van de laatste beheerder.
 *
 * Het gebruikersformulier mag de rol en het actief-vinkje wijzigen. Zonder deze
 * grens kan de enige overgebleven beheerder zichzelf (of de laatste collega)
 * degraderen of uitzetten — en daarna kan níemand meer bij Gebruikers,
 * Toegangsrechten of de API-sleutels. Dat is niet terug te draaien vanuit het
 * dashboard zelf, dus die ene wijziging houden we tegen.
 *
 * Puur en zonder database, zodat de regel los te testen is.
 */

/** Telt deze rol + status als een beheerder die nog kan inloggen? */
export function isActieveBeheerder(role: string, active: boolean): boolean {
  return role === "ADMIN" && active;
}

/**
 * Houdt deze wijziging het dashboard zonder beheerder achter?
 *
 * @param actieveBeheerderIds alle gebruikers die nu ADMIN én actief zijn
 * @param doelId de gebruiker die wordt opgeslagen of verwijderd
 * @param na rol/status ná opslaan, of `null` bij verwijderen
 */
export function blijftZonderBeheerder(
  actieveBeheerderIds: readonly string[],
  doelId: string,
  na: { role: string; active: boolean } | null,
): boolean {
  // Blijft beheerder → het aantal beheerders verandert niet.
  if (na && isActieveBeheerder(na.role, na.active)) return false;
  // Was al geen actieve beheerder → er gaat er geen verloren.
  if (!actieveBeheerderIds.includes(doelId)) return false;
  // Er is er precies één en dat is deze.
  return actieveBeheerderIds.every((id) => id === doelId);
}

export const GEEN_BEHEERDER_OVER =
  "Dit is de laatste actieve beheerder. Maak eerst iemand anders beheerder — anders kan niemand meer bij Gebruikers en Toegangsrechten.";
