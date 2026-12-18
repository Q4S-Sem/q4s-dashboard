// Historische facturatie-import (beheerder): oude urenstaten en ZZP-facturen uit
// het OneDrive-archief één keer inlezen als "al afgehandeld". Puur — de
// verwerking zelf staat in facturatie/actions.ts (importeerHistorisch).

/** Activity.entityType waarmee per bestand wordt bijgehouden dat het al is ingelezen. */
export const HISTORIE_ENTITY = "facturatie-historie";

/** Notitie op een urenstaat die via de historische import is vastgelegd. */
export const HISTORIE_NOTITIE = "Historische import — buiten het systeem afgehandeld, niet opnieuw factureren of betalen.";

const LEESBAAR = /\.(pdf|png|jpe?g|webp)$/i;

/** Gaat dit archiefbestand mee, en moet de week nog naar de klant gefactureerd worden? */
export function historieBestand(pad: string): { meenemen: boolean; nogFactureren: boolean } {
  return { meenemen: LEESBAAR.test(pad), nogFactureren: /nog factureren naar klant/i.test(pad) };
}
