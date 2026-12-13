import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Een AI-aanroep die NIETS in de database mag achterlaten.
 *
 * Nodig voor de proefmodus van "CV opmaak" (v2 is alleen-lezen, zie ALLEEN_LEZEN
 * in src/proxy.ts): het geüploade CV gaat wél naar de AI, maar het resultaat én
 * de boekhouding eromheen blijven buiten de database. De enige DB-schrijf in de
 * AI-laag is de verbruiksregel ({@link import("./ai-keys").recordAiUsage}); die
 * slaat zichzelf over zolang hij binnen {@link zonderAiUsageLog} draait.
 *
 * Bewust een AsyncLocalStorage en geen extra parameter: `recordAiUsage` wordt op
 * tien plaatsen in ai.ts aangeroepen (vision, tekst, OpenRouter, Gemini, probes).
 * Een vlag door al die lagen doorgeven zou élke aanroeper raken; zo verandert er
 * voor de bestaande features niets — zonder scope is er geen store en blijft het
 * verbruik gewoon geregistreerd.
 */
const GEEN_LOG = new AsyncLocalStorage<true>();

/** Draai `fn` zonder dat er een verbruiksregel in de database belandt. */
export function zonderAiUsageLog<T>(fn: () => Promise<T>): Promise<T> {
  return GEEN_LOG.run(true, fn);
}

/** True binnen {@link zonderAiUsageLog} — ook in een genest `await`. */
export function aiUsageLogUit(): boolean {
  return GEEN_LOG.getStore() === true;
}
