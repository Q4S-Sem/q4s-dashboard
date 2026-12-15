// ---------------------------------------------------------------------------
// DE FLOW VAN DE WERKPLEK ONLINE: vacature → tekst → website → social.
//
// Pure laag: hoe ver een vacature is, wat er per stap nog moet en welke rijen
// bij welke tegel/weergave horen. Geen database en geen React, dus ook te
// gebruiken in het client-component van de lijst en los te testen.
//
// De stand komt UIT BESTAANDE VELDEN (niets nieuw in het schema):
//  - vacature: `Deal.discipline` + opdrachtgever (`Deal.client` / `Deal.company`)
//  - tekst:    `Vacancy.summary` · `responsibilities` · `requirements`
//  - website:  `Vacancy.status` (CONCEPT → IMPROVED/PAUSED → PUBLISHED)
//  - social:   `SocialPost` van die vacature (platform + status) en de
//              klaargezette tekst `Vacancy.linkedinPost`
// ---------------------------------------------------------------------------

export const STAPPEN = ["vacature", "tekst", "website", "social"] as const;
export type Stap = (typeof STAPPEN)[number];

/** Per stap: klaar (✓), bezig (ermee begonnen) of leeg (nog niets gedaan). */
export type Stand = "klaar" | "bezig" | "leeg";

/** Hoe de stappen en de standen heten — overal dezelfde woorden. */
export const STAP_LABEL: Record<Stap, string> = {
  vacature: "Vacature",
  tekst: "Tekst",
  website: "Website",
  social: "Social",
};

export const STAND_LABEL: Record<Stand, string> = {
  klaar: "klaar",
  bezig: "bezig",
  leeg: "nog niets",
};

/** De drie secties die een vacaturepagina op q4s.nl nodig heeft. */
export const TEKST_SECTIES = 3;

/** Kanalen die er nog bij komen: wél in beeld, nog niet te gebruiken. */
export const BINNENKORT = [
  { id: "INSTAGRAM", label: "Instagram" },
  { id: "TIKTOK", label: "TikTok" },
] as const;

/** Eén vacature in de flow — een vacature-deal, zijn website-vacature, of beide. */
export type OnlineRij = {
  /** "d:<dealId>" of "v:<vacancyId>". */
  id: string;
  functie: string;
  discipline: string | null;
  opdrachtgever: string | null;
  plaats: string | null;
  posities: number;
  /** De vacature-deal in de werving (Deal zonder kandidaat), als die er is. */
  dealId: string | null;
  /** De website-vacature (Vacancy), als die er al is. */
  vacatureId: string | null;
  slug: string | null;
  /** Hoeveel van de `TEKST_SECTIES` website-secties gevuld zijn. */
  tekstGevuld: number;
  /** CONCEPT | IMPROVED | PAUSED | PUBLISHED — null = nog geen website-vacature. */
  websiteStatus: string | null;
  bekeken: number;
  sollicitaties: number;
  /** Staat er al een LinkedIn-tekst klaar op de vacature? */
  linkedinTekst: boolean;
  /** De posts van deze vacature: platform + status (DRAFT/SCHEDULED/PUBLISHED). */
  posts: { platform: string; status: string }[];
  /** ISO-datum van de laatste wijziging (deal of vacature, de nieuwste). */
  bijgewerkt: string;
};

/**
 * Websitefase van een vacature: geen tekst (of CONCEPT) → concept,
 * PUBLISHED → online, al het andere (IMPROVED, PAUSED) → gereed.
 * Staat hier zodat de mappenbalk van Vacatures en deze flow dezelfde grens
 * gebruiken.
 */
export function websiteFase(vac: { status: string } | null): "concept" | "gereed" | "online" {
  if (!vac || vac.status === "CONCEPT") return "concept";
  if (vac.status === "PUBLISHED") return "online";
  return "gereed";
}

/** Stap 1 — de vacature zelf: klaar zodra het vakgebied bekend is. De
 *  opdrachtgever telt bewust NIET mee (eigenaar: vaak onbekend of geheim).
 *  De rij bestaat altijd, dus nooit "leeg". */
export function stapVacature(r: OnlineRij): Stand {
  return r.discipline ? "klaar" : "bezig";
}

/** Stap 2 — de tekst: alle drie de website-secties gevuld is klaar. */
export function stapTekst(r: OnlineRij): Stand {
  if (r.tekstGevuld <= 0) return "leeg";
  return r.tekstGevuld >= TEKST_SECTIES ? "klaar" : "bezig";
}

/** Stap 3 — de website: online op q4s.nl is klaar, uitgewerkt of offline
 *  gehaald staat klaar om online te zetten. */
export function stapWebsite(r: OnlineRij): Stand {
  if (!r.websiteStatus) return "leeg";
  const fase = websiteFase({ status: r.websiteStatus });
  return fase === "online" ? "klaar" : fase === "gereed" ? "bezig" : "leeg";
}

/** Een LinkedIn-post van deze vacature. */
const linkedin = (p: { platform: string }) => p.platform === "LINKEDIN";

/** Stap 4 — social: gepost op LinkedIn is klaar; een concept of een
 *  klaargezette tekst is bezig. Instagram en TikTok komen later. */
export function stapSocial(r: OnlineRij): Stand {
  if (r.posts.some((p) => linkedin(p) && p.status === "PUBLISHED")) return "klaar";
  if (r.posts.some(linkedin) || r.linkedinTekst) return "bezig";
  return "leeg";
}

const STAP_FUNCTIE: Record<Stap, (r: OnlineRij) => Stand> = {
  vacature: stapVacature,
  tekst: stapTekst,
  website: stapWebsite,
  social: stapSocial,
};

export function standVan(r: OnlineRij, stap: Stap): Stand {
  return STAP_FUNCTIE[stap](r);
}

/** De vier standen in één keer (voor de bolletjes in de rij). */
export function standen(r: OnlineRij): Record<Stap, Stand> {
  return { vacature: stapVacature(r), tekst: stapTekst(r), website: stapWebsite(r), social: stapSocial(r) };
}

/** Hoeveel stappen al klaar zijn (0..4) — ook de sorteersleutel van de kolom. */
export function klaarAantal(r: OnlineRij): number {
  return STAPPEN.filter((s) => standVan(r, s) === "klaar").length;
}

/** De eerste stap die nog niet klaar is; null = helemaal online én gepost. */
export function wachtStap(r: OnlineRij): Stap | null {
  return STAPPEN.find((s) => standVan(r, s) !== "klaar") ?? null;
}

export const WEERGAVEN = [
  { id: "alles", label: "Alles" },
  { id: "vacature", label: "Vacature" },
  { id: "tekst", label: "Tekst" },
  { id: "website", label: "Website" },
  { id: "social", label: "Social" },
  { id: "klaar", label: "Helemaal online" },
] as const;

export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Een stap-weergave toont wat BIJ DIE STAP WACHT, dus elke vacature staat in
 *  precies één stap-weergave. Zo tellen de vier tegels op tot het totaal. */
export function inWeergave(r: OnlineRij, w: Weergave): boolean {
  if (w === "alles") return true;
  if (w === "klaar") return wachtStap(r) === null;
  return wachtStap(r) === w;
}

export type StapTeller = {
  /** Vacatures die hier wachten (de eerste onafgeronde stap is deze). */
  wacht: number;
  /** Vacatures die deze stap af hebben. */
  klaar: number;
  /** Vacatures die hiermee begonnen zijn. */
  bezig: number;
};

export function stapTellers(rijen: OnlineRij[]): Record<Stap, StapTeller> {
  const leeg = () => ({ wacht: 0, klaar: 0, bezig: 0 });
  const uit: Record<Stap, StapTeller> = {
    vacature: leeg(),
    tekst: leeg(),
    website: leeg(),
    social: leeg(),
  };
  for (const r of rijen) {
    const wacht = wachtStap(r);
    for (const s of STAPPEN) {
      const stand = standVan(r, s);
      if (stand === "klaar") uit[s].klaar++;
      if (stand === "bezig") uit[s].bezig++;
      if (wacht === s) uit[s].wacht++;
    }
  }
  return uit;
}

/** Waarop de zoekbalk zoekt. */
export function zoekVelden(r: OnlineRij): (string | null)[] {
  return [r.functie, r.opdrachtgever, r.plaats, r.discipline];
}

/** Het voorvoegsel van elk pad binnen een vacature-dossier. */
const DOSSIER_PAD = "/online/vacatures/";

/**
 * Waar een knop uit het vacature-dossier na het opslaan heen gaat.
 *
 * De knoppen in het dossier hergebruiken de acties van /vacatures, en die
 * sturen je standaard naar de vacaturepagina. Met `terug` kom je op het tabblad
 * terug waar je stond — maar alléén binnen dit dossier: een meegestuurd pad is
 * gebruikersinvoer, en zonder deze grens kan het overal heen wijzen, ook naar
 * een andere site (`//ergens.nl` is voor een browser een volledige URL).
 */
export function dossierTerug(terug: unknown, standaard: string): string {
  if (typeof terug !== "string") return standaard;
  if (!terug.startsWith(DOSSIER_PAD)) return standaard;
  // Geen protocol-relatieve URL en geen lege id: er moet een echt segment staan.
  const rest = terug.slice(DOSSIER_PAD.length);
  if (!rest || rest.startsWith("/") || rest.startsWith("\\")) return standaard;
  return terug;
}
