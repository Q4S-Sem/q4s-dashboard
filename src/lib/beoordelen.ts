// ---------------------------------------------------------------------------
// Pure logica achter Recruitment → BEOORDELEN (vervangt "Binnen (24 uur)").
//
// Alle cv's — van de website, uit cv@q4s.nl en handmatig — komen hier binnen,
// mét het EU-filter er al over: wie buiten de EU/EER woont gaat naar de map
// "Buiten EU" (niets wordt gewist, terugzetten kan), wie een onbekende herkomst
// heeft blijft gewoon in de wachtrij. De recruiter leest het cv en kiest:
// goed → talentpool, twijfel, of niet geschikt.
//
// Hier staat wat er puur aan te rekenen is: de mapindeling, de volgorde (oudste
// eerst), de wachttijd in werkdagen, de zoektekst, de voorzet uit de
// deterministische matchlaag en het concept-afwijsbericht. Geen database en
// geen opmaak (tests/beoordelen.test.ts), dus het scherm zelf mag dit ook
// gebruiken — het opzoeken van een dubbele kandidaat staat apart in
// `beoordelen-dubbel.ts`, want daarvoor zijn de bekende contactgegevens nodig.
// ---------------------------------------------------------------------------

import { CANDIDATE_AVAILABILITY, CANDIDATE_SOURCES, DISCIPLINES, labelFor } from "./domain";
import { MATCH_DREMPEL, regelScore, type MatchVacature } from "./match-regels";
import { BEOORDEEL_ROOD_WERKDAGEN, werkdagenWachtend } from "./recruitment-overzicht";
import { soortLabel, type BinnenSoort } from "./binnen-lijst";
import type { Herkomst } from "./eu-herkomst";
import type { Toon } from "./lijst";

/** Welk spoor het scherm laat zien; ALLES = beide sporen door elkaar. */
export type BeoordeelSpoor = "PROJECT" | "VAST" | "ALLES";

/** Het spoor uit de URL (?spoor=), met Projecten als terugval. */
export function beoordeelSpoorVan(v: string | undefined): BeoordeelSpoor {
  return v === "VAST" || v === "ALLES" ? v : "PROJECT";
}

export type BeoordeelRij = {
  id: string;
  naam: string;
  voornaam: string;
  foto: string | null;
  headline: string | null;
  discipline: string | null;
  locatie: string | null;
  /** Alleen voor de telefoonknop — het nummer komt pas na een klik in beeld. */
  telefoon: string | null;
  email: string | null;
  /** CANDIDATE_SOURCES: waar hij binnenkwam. */
  bron: string;
  /** CANDIDATE_RATINGS: ONBEKEND = wacht nog op een oordeel. */
  rating: string;
  herkomst: Herkomst;
  /** CANDIDATE_AVAILABILITY. */
  beschikbaarheid: string;
  beschikbaarVanaf: string | null;
  /** Hoe hij binnenkwam: cv ingestuurd of een sollicitatie op een vacature. */
  soort: BinnenSoort;
  vacature: string | null;
  /** Staat hij al op een open pipeline-kaart? */
  inPipeline: boolean;
  /** Het cv-bestand voor de viewer rechts (null = geen cv geüpload). */
  cv: { naam: string; mime: string | null } | null;
  /** Wat de AI uit het cv haalde (mag leeg zijn) — de kerngegevens erboven. */
  ervaring: string | null;
  /** Wanneer het binnenkwam — ISO. */
  binnen: string;
  spoor: string;
};

// --- De mappen -------------------------------------------------------------

export const MAPPEN = [
  { id: "wachtrij", label: "Wachtrij" },
  { id: "twijfel", label: "Twijfel" },
  { id: "buiten-eu", label: "Buiten EU" },
] as const;
export type BeoordeelMap = (typeof MAPPEN)[number]["id"];

export function mapVan(v: string | undefined): BeoordeelMap {
  return MAPPEN.find((m) => m.id === v)?.id ?? "wachtrij";
}

/**
 * In welke map hoort deze kandidaat? Buiten de EU/EER gaat altijd naar de eigen
 * map — ook als er al een oordeel op staat, want daar is hij niet voor inzetbaar.
 * Wie al "goed" of "niet geschikt" is, is hier klaar: die staat in de talentpool
 * of is afgehandeld en komt in geen van de drie mappen terug.
 */
export function mapVanRij(r: BeoordeelRij): BeoordeelMap | null {
  if (r.herkomst === "BUITEN_EU") return "buiten-eu";
  if (r.rating === "ONBEKEND") return "wachtrij";
  if (r.rating === "REDELIJK") return "twijfel";
  return null;
}

/** Oudste eerst: wie het langst wacht, beoordeel je eerst. */
export function opWachttijd(a: BeoordeelRij, b: BeoordeelRij): number {
  return a.binnen.localeCompare(b.binnen) || a.naam.localeCompare(b.naam, "nl");
}

// --- Wachttijd -------------------------------------------------------------

export type Wachttijd = { werkdagen: number; label: string; toon: Toon };

/**
 * Hoe lang dit cv al op een oordeel wacht, in werkdagen (weekend en feestdagen
 * tellen niet mee — zie werkdagenWachtend). Boven de drempel wordt het rood,
 * precies op de drempel amber: dan is het vandaag aan de beurt.
 */
export function wachttijd(r: BeoordeelRij, nu: Date): Wachttijd {
  const werkdagen = werkdagenWachtend(r.binnen, nu);
  const label = werkdagen === 0 ? "vandaag" : `${werkdagen} ${werkdagen === 1 ? "werkdag" : "werkdagen"}`;
  const toon: Toon =
    werkdagen > BEOORDEEL_ROOD_WERKDAGEN ? "rood" : werkdagen === BEOORDEEL_ROOD_WERKDAGEN ? "amber" : "grijs";
  return { werkdagen, label, toon };
}

/** Alles waarop de zoekbalk mag matchen, als één string in kleine letters. */
export function zoekTekst(r: BeoordeelRij): string {
  return [
    r.naam,
    r.headline,
    r.locatie,
    r.email,
    r.vacature,
    r.discipline ? labelFor(DISCIPLINES, r.discipline) : null,
    labelFor(CANDIDATE_SOURCES, r.bron),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** De regel "Cv ingestuurd" / "Sollicitatie: Lasser" — zelfde tekst als voorheen. */
export function binnenkomstLabel(r: BeoordeelRij): string {
  return soortLabel(r);
}

/** De kerngegevens boven het cv, als label-waarde-paren (lege waarden blijven). */
export function kerngegevens(r: BeoordeelRij): { label: string; waarde: string | null }[] {
  return [
    { label: "Vakgebied", waarde: r.discipline ? labelFor(DISCIPLINES, r.discipline) : null },
    { label: "Plaats", waarde: r.locatie },
    { label: "Beschikbaarheid", waarde: labelFor(CANDIDATE_AVAILABILITY, r.beschikbaarheid) },
    { label: "Bron", waarde: labelFor(CANDIDATE_SOURCES, r.bron) },
    { label: "Binnengekomen als", waarde: binnenkomstLabel(r) },
  ];
}

// --- Dubbel-melding --------------------------------------------------------

export type Dubbel = {
  id: string;
  naam: string;
  /** Waarop de treffer is gevonden — staat letterlijk in de melding. */
  waarop: "email" | "phone";
};

const WAAROP: Record<Dubbel["waarop"], string> = { email: "e-mailadres", phone: "telefoonnummer" };

/** "Lijkt op Jan Jansen — zelfde e-mailadres, staat al in de pool." */
export function dubbelMelding(d: Dubbel): string {
  return `Lijkt op ${d.naam} — zelfde ${WAAROP[d.waarop]}, die staat al in de pool.`;
}

// --- De voorzet (hulp, nooit een beslissing) -------------------------------

export type VoorzetVacature = { id: string; titel: string; score: number };

/** De vacaturevelden die de voorzet nodig heeft, plus de naam van de klant. */
export type VoorzetBron = MatchVacature & { bedrijf: string | null };

export type Voorzet = {
  /** Eén regel voor het scherm. */
  regel: string;
  /** De best passende open vacatures, beste eerst (max drie). */
  vacatures: VoorzetVacature[];
};

/** Hoeveel vacatures we maximaal in de voorzet noemen. */
const VOORZET_MAX = 3;

/**
 * De voorzet bij een cv: past dit profiel bij een open vacature? Puur de
 * deterministische matchlaag (src/lib/match-regels.ts) — geen AI-aanroep, geen
 * persoonsgegevens de deur uit. Het is hulp bij het lezen, nooit een oordeel:
 * de recruiter beslist met de drie knoppen.
 */
export function voorzet(r: BeoordeelRij, vacatures: VoorzetBron[]): Voorzet {
  const kandidaat = {
    id: r.id,
    discipline: r.discipline,
    headline: r.headline,
    location: r.locatie,
    experienceSummary: r.ervaring,
  };
  const passend = vacatures
    .map((v) => ({ v, score: regelScore(v, kandidaat).score }))
    .filter((x) => x.score >= MATCH_DREMPEL)
    .sort((a, b) => b.score - a.score || a.v.title.localeCompare(b.v.title, "nl"));

  const vak = r.discipline ? labelFor(DISCIPLINES, r.discipline) : null;
  if (passend.length === 0) {
    return {
      regel: vak
        ? `Vakgebied ${vak} · geen open vacature die hierbij past`
        : "Vakgebied nog onbekend · vul het in het dossier aan voor een voorzet",
      vacatures: [],
    };
  }

  const beste = passend[0];
  const bedrijf = beste.v.bedrijf ? ` bij ${beste.v.bedrijf}` : "";
  return {
    regel:
      `${vak ? `Past bij ${vak} · ` : ""}` +
      `${passend.length} open ${passend.length === 1 ? "vacature" : "vacatures"} · ` +
      `beste: ${beste.v.title}${bedrijf} (${Math.round(beste.score * 100)}%)`,
    vacatures: passend.slice(0, VOORZET_MAX).map((x) => ({ id: x.v.id, titel: x.v.title, score: x.score })),
  };
}

// --- Concept-afwijsbericht (kopiëren, nooit automatisch sturen) ------------

export type Concept = { onderwerp: string; tekst: string };

/**
 * Het concept dat de recruiter kan kopiëren als een kandidaat niet geschikt is.
 * Puur tekst: dit bestand verstuurt niets en bewaart niets, en er staat nooit
 * een reden in die wij hebben bedacht.
 */
export function afwijsBericht(r: BeoordeelRij): Concept {
  const vak = r.discipline ? labelFor(DISCIPLINES, r.discipline) : null;
  return {
    onderwerp: "Je sollicitatie bij Q4S",
    tekst: [
      `Beste ${r.voornaam || r.naam},`,
      "",
      `Bedankt dat je je cv naar Q4S hebt gestuurd${r.vacature ? ` voor de functie ${r.vacature}` : ""}.`,
      `We hebben het bekeken, maar zien op dit moment geen passende opdracht voor je${vak ? ` in ${vak}` : ""}.`,
      "",
      "Komt er iets voorbij dat wél past, dan nemen we contact met je op. Wil je liever niet dat we je gegevens bewaren? Laat het weten, dan halen we ze uit ons systeem.",
      "",
      "Met vriendelijke groet,",
      "Q4S Project Partners",
    ].join("\n"),
  };
}
