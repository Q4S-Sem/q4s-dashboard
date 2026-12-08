// ---------------------------------------------------------------------------
// A3 ZZP'er betalen: per ontvangen ZZP-factuur beslissen of hij NU betaald mag
// worden. Puur rekenwerk, geen database. De betaalafspraak verschilt per persoon
// (contract): vaste termijn, termijn maar tegenhouden als de klant te laat is,
// of pas betalen nadat de klant betaald heeft. Klantstatus komt uit
// freelancerReleaseStatus (src/lib/betaalmatching.ts).
// ---------------------------------------------------------------------------

import type { VrijgaveBucket } from "./betaalmatching";
import { round2 } from "./utils";

export type Betaalafspraak =
  | { soort: "termijn"; dagen: number; tegenhoudenBijKlantTeLaat?: boolean }
  | { soort: "naKlant" };

export type ZzpFactuur = {
  /** NEW | APPROVED | PAID | DISPUTED (ReceivedInvoice.status). */
  status: string;
  number: string | null;
  issueDate: Date | null;
  ibanFactuur: string | null;
  ibanDossier: string | null;
  /** Bucket uit freelancerReleaseStatus voor deze factuur. */
  klant: VrijgaveBucket;
};

export type BetaalStap = "betalen" | "later" | "wacht" | "blokkade" | "betaald";

export type BetaalAdvies = { stap: BetaalStap; vervaldatum: Date | null; reden: string };

/** Wat binnen zoveel dagen vervalt komt al in "Nu betalen", zodat je op tijd bent. */
export const VOORUIT_DAGEN = 7;

const dag = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const norm = (s: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export function afspraakLabel(a: Betaalafspraak): string {
  if (a.soort === "naKlant") return "Na betaling klant";
  return `${a.dagen} dagen${a.tegenhoudenBijKlantTeLaat ? ", niet als klant te laat" : ""}`;
}

export function betaalAdvies(f: ZzpFactuur, a: Betaalafspraak, vandaag: Date): BetaalAdvies {
  const vervaldatum = a.soort === "termijn" && f.issueDate ? plus(f.issueDate, a.dagen) : null;
  const r = (stap: BetaalStap, reden: string): BetaalAdvies => ({ stap, vervaldatum, reden });

  if (f.status === "PAID") return r("betaald", "Al betaald.");
  if (f.status !== "APPROVED") return r("wacht", "Nog niet goedgekeurd in Week verwerken.");
  if (!f.number?.trim() || !f.issueDate) return r("blokkade", "Factuurnummer of factuurdatum ontbreekt.");

  // 4a: IBAN-fraude afvangen — blokkeren tot het nieuwe IBAN bevestigd is.
  const dossier = norm(f.ibanDossier);
  if (!dossier) return r("blokkade", "Geen IBAN in het dossier.");
  const factuur = norm(f.ibanFactuur);
  if (factuur && factuur !== dossier) return r("blokkade", "IBAN op de factuur wijkt af van het dossier. Eerst bevestigen.");

  if (a.soort === "naKlant") {
    if (f.klant === "vrijgeven" || f.klant === "alBetaald") return r("betalen", "Klant heeft betaald.");
    if (f.klant === "nietGekoppeld") return r("wacht", "Geen verkoopfactuur gekoppeld.");
    return r("wacht", f.klant === "klantTeLaat" ? "Klant is te laat met betalen." : "Wacht op betaling van de klant.");
  }

  if (a.tegenhoudenBijKlantTeLaat && f.klant === "klantTeLaat") return r("wacht", "Klant is te laat; afspraak: tegenhouden.");
  const v = vervaldatum!;
  if (dag(v) <= plus(dag(vandaag), VOORUIT_DAGEN)) {
    return r("betalen", dag(v) < dag(vandaag) ? "Vervaldatum is verstreken." : "Vervalt binnen een week.");
  }
  return r("later", "Nog niet aan de beurt.");
}

/** De lijst "Betalen": advies per regel; alleen stap "betalen" is aan te vinken en telt mee. */
export function teBetalen<T>(
  rijen: readonly T[],
  advies: (r: T) => BetaalAdvies,
  bedrag: (r: T) => number,
): { regels: (T & { advies: BetaalAdvies; kiesbaar: boolean })[]; aantal: number; totaal: number } {
  const regels = rijen.map((r) => {
    const a = advies(r);
    return { ...r, advies: a, kiesbaar: a.stap === "betalen" };
  });
  const kies = regels.filter((r) => r.kiesbaar);
  return { regels, aantal: kies.length, totaal: round2(kies.reduce((s, r) => s + bedrag(r), 0)) };
}
