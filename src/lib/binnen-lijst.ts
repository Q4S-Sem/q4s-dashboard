// Pure logica achter "Binnen (24 uur)" — stap 1 van de werving: wie er het
// afgelopen etmaal binnenkwam, als één lijst met weergaven, het tijdstempel en
// de zoektekst. Geen database, dus client-importeerbaar en los te testen.
//
// Een regel is óf een nieuwe kandidaat (cv ingestuurd / aangemeld), óf een
// sollicitatie van iemand die we al kenden. Kwam een nieuwe kandidaat binnen
// mét sollicitatie, dan is dat één regel.

import { labelFor, CANDIDATE_SOURCES } from "./domain";
import { type Toon } from "./lijst";

export type BinnenSoort = "cv" | "sollicitatie" | "opnieuw";

export type BinnenRij = {
  /** Uniek per regel: de kandidaat, of de sollicitatie bij een bekende kandidaat. */
  sleutel: string;
  kandidaatId: string;
  naam: string;
  foto: string | null;
  headline: string | null;
  discipline: string | null;
  locatie: string | null;
  /** Alleen voor de telefoonknop — het nummer komt pas na een klik in beeld. */
  telefoon: string | null;
  email: string | null;
  /** Bron (CANDIDATE_SOURCES), of null bij een sollicitatie van een bekende kandidaat. */
  bron: string | null;
  /** Beoordeling; null = geen kiezer op deze regel (bekende kandidaat). */
  rating: string | null;
  /** Buiten de EU/EER valt af — wel tonen, wel markeren. */
  buitenEu: boolean;
  soort: BinnenSoort;
  /** De vacature waarop gesolliciteerd is, als die er is. */
  vacature: string | null;
  /** Wanneer het binnenkwam — ISO. */
  wanneer: string;
  /** Sollicitatie waarmee je in één klik een lead in de pipeline zet. */
  applicationId: string | null;
  inPipeline: boolean;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alles" },
  { id: "cv", label: "Cv ingestuurd" },
  { id: "sollicitaties", label: "Sollicitaties" },
  { id: "beoordelen", label: "Te beoordelen" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

export function inWeergave(r: BinnenRij, w: Weergave): boolean {
  if (w === "cv") return r.soort === "cv";
  if (w === "sollicitaties") return r.soort !== "cv";
  if (w === "beoordelen") return r.rating === "ONBEKEND";
  return true;
}

/** Wat er gebeurde, in één regel: "Cv ingestuurd", "Sollicitatie: Lasser".
 *  Alleen de soort en de vacature doen mee, zodat ook het scherm Beoordelen
 *  (src/lib/beoordelen.ts) deze ene tekst kan gebruiken. */
export function soortLabel(r: Pick<BinnenRij, "soort" | "vacature">): string {
  if (r.soort === "cv") return "Cv ingestuurd";
  if (r.soort === "opnieuw") return r.vacature ? `Solliciteerde opnieuw: ${r.vacature}` : "Solliciteerde opnieuw";
  return r.vacature ? `Sollicitatie: ${r.vacature}` : "Open sollicitatie";
}

const SOORT_TOON: Record<BinnenSoort, Toon> = { cv: "grijs", sollicitatie: "amber", opnieuw: "amber" };

export function soortToon(r: BinnenRij): Toon {
  return SOORT_TOON[r.soort];
}

/**
 * Het tijdstempel binnen 24 uur: alleen de klok, of "gist. 21:40" als het van
 * gisteren is. Altijd in Nederlandse tijd, ook als de server elders staat.
 */
export function binnenTijd(iso: string, nu: Date = new Date()): string {
  const d = new Date(iso);
  const dag = (x: Date) => x.toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam" });
  const klok = d.toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" });
  return dag(d) === dag(nu) ? klok : `gist. ${klok}`;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: BinnenRij): string {
  return [r.naam, r.headline, r.locatie, r.email, r.vacature, r.bron ? labelFor(CANDIDATE_SOURCES, r.bron) : null]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Nieuwste bovenaan — zo lees je de inbox van boven naar beneden. */
export function opTijd(a: BinnenRij, b: BinnenRij): number {
  return b.wanneer.localeCompare(a.wanneer) || a.naam.localeCompare(b.naam, "nl");
}
