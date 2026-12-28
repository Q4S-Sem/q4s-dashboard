/**
 * Het vestigingsadres van Q4S: de ENIGE plek in de code waar het staat. Alles met
 * een adres erop (facturen, contracten, offertes, urenstaten, cv's, evaluaties,
 * e-mailhandtekening) leest dit, tenzij er bij Instellingen iets is ingevuld.
 */
export const Q4S_ADRES = { address: "Driemanssteeweg 412", postalCode: "3084 CB", city: "Rotterdam" } as const;
export const Q4S_ADRES_REGEL = `${Q4S_ADRES.address}, ${Q4S_ADRES.postalCode} ${Q4S_ADRES.city}`;

/** Vult een leeg adres aan. Als geheel: nooit een eigen straat met onze postcode mengen. */
export function metAdres<T extends { address: string; postalCode: string; city: string }>(s: T): T {
  return s.address.trim() || s.postalCode.trim() || s.city.trim() ? s : { ...s, ...Q4S_ADRES };
}
