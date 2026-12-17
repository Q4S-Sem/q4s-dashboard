// ---------------------------------------------------------------------------
// Contracten importeren uit de eigen mappenstructuur op schijf (Personen /
// Bedrijven / Controle / Archief / Offertes en orders).
//
// PUUR: geen database, geen IO, geen fetch — deze module krijgt de gekozen
// bestanden (naam, pad, grootte), eventueel een lokale inventaris-JSON en de
// bestaande dossiers aangereikt, en zegt per bestand waar het hoort. Daarom
// draait hij in de BROWSER: de inventaris en de niet-gekozen bestanden gaan
// nooit naar de server. Pas na een expliciete bevestiging stuurt de pagina de
// aangevinkte bestanden één voor één naar de server action.
//
// Bewust STRENG, net als `name-match.ts`: koppelen mag alleen bij een eenduidig
// pad én precies één dossier met exact dezelfde genormaliseerde naam. Alles
// daarbuiten (conflict, archief, offerte, dubbel, onbekend, afwijkende naam)
// gaat ONGEVINKT naar de nalooplijst — een verkeerd gearchiveerd contract is
// erger dan een bestand dat je zelf nog even aanwijst.
// ---------------------------------------------------------------------------

import { normalizeCompany, normalizeName } from "./name-match";

/** De vijf mappen van de bron, exact zoals ze op schijf heten. */
export const IMPORT_GROEPEN = ["Personen", "Bedrijven", "Controle", "Archief", "Offertes en orders"] as const;
export type ImportGroep = (typeof IMPORT_GROEPEN)[number];

/**
 * Eén regel uit de optionele lokale inventaris (JSON). `path` is een met
 * schuine strepen gescheiden achtervoegsel inclusief de gekozen bovenste map,
 * `owner` is de exacte mapnaam van de persoon of het bedrijf, `sha256` mag leeg zijn.
 */
export type InventarisRegel = {
  path: string;
  group: string;
  owner: string;
  kind: string;
  reason: string;
  sha256: string;
};

/**
 * Lees de inventaris. Alles wat geen array van objecten met de zes tekstvelden
 * is, weigeren we helemaal: half begrijpen is hier gevaarlijker dan niet
 * begrijpen (dan koppelt de import op mapnaam en kijkt een mens mee).
 */
export function leesInventaris(tekst: string): InventarisRegel[] | null {
  let waarde: unknown;
  try {
    waarde = JSON.parse(tekst);
  } catch {
    return null;
  }
  if (!Array.isArray(waarde)) return null;
  const uit: InventarisRegel[] = [];
  for (const r of waarde) {
    if (r === null || typeof r !== "object" || Array.isArray(r)) return null;
    const o = r as Record<string, unknown>;
    const velden = ["path", "group", "owner", "kind", "reason", "sha256"] as const;
    if (velden.some((v) => o[v] !== undefined && typeof o[v] !== "string")) return null;
    if (typeof o.path !== "string" || !o.path.trim()) return null;
    uit.push({
      path: o.path,
      group: typeof o.group === "string" ? o.group : "",
      owner: typeof o.owner === "string" ? o.owner : "",
      kind: typeof o.kind === "string" ? o.kind : "",
      reason: typeof o.reason === "string" ? o.reason : "",
      sha256: typeof o.sha256 === "string" ? o.sha256 : "",
    });
  }
  return uit;
}

export type ImportDoelSoort = "consultant" | "employee" | "client";

/** Een bestaand dossier in het dashboard waar een bestand in mag. */
export type ImportDoel = { soort: ImportDoelSoort; id: string; naam: string };

/** Waarom een bestand wel of niet is voorgevinkt. */
export type ImportReden =
  | "gekozen"
  | "onbekend"
  | "pad-conflict"
  | "geen-naam"
  | "dubbele-naam"
  | "naam-wijkt-af"
  | "archief"
  | "offerte"
  | "controle"
  | "dubbel"
  | "leeg"
  | "te-groot";

export const REDEN_UITLEG: Record<ImportReden, string> = {
  gekozen: "Eenduidig gekoppeld",
  onbekend: "Staat niet in de inventaris",
  "pad-conflict": "Meerdere regels passen bij dit pad",
  "geen-naam": "Geen dossier met deze naam",
  "dubbele-naam": "Meerdere dossiers met deze naam",
  "naam-wijkt-af": "Mapnaam wijkt af van de inventaris",
  archief: "Archief — niet vanzelf overnemen",
  offerte: "Offerte of order — hoort niet in een dossier",
  controle: "Handmatig controleren",
  dubbel: "Ligt er al (of zit twee keer in de keuze)",
  leeg: "Leeg bestand (0 bytes)",
  "te-groot": "Te groot om in één keer te versturen",
};

export type ImportBestand = {
  /** Het pad zoals de browser het gaf (webkitRelativePath), met de gekozen map voorop. */
  path: string;
  naam: string;
  grootte: number;
  /** Alleen gevuld als de browser 'm heeft uitgerekend; mag leeg. */
  sha256?: string;
};

export type ImportRegel = ImportBestand & {
  groep: ImportGroep | null;
  /** De mapnaam van de persoon/het bedrijf waar dit bestand onder stond. */
  eigenaar: string | null;
  doel: ImportDoel | null;
  reden: ImportReden;
  /** Alleen een eenduidige treffer staat voorgevinkt. */
  gekozen: boolean;
};

/**
 * Per bestand één server action met het bestand erin. Next staat 4 MB per
 * action toe (zie next.config.ts) en Vercel kapt rond 4,5 MB, dus hier blijven
 * we daar met marge onder. Grotere stukken zet je met de hand in het dossier.
 */
export const MAX_IMPORT_BESTAND_BYTES = 3_500_000;

/**
 * Hoeveel bestanden er in één keer in het plan passen. Meer dan dit kun je niet
 * meer fatsoenlijk nakijken (en nakijken is de hele afspraak), dus de rest valt
 * buiten de keuze in plaats van ongezien mee te gaan.
 */
export const MAX_IMPORT_BESTANDEN = 2500;

export const IMPORT_TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
};

export function importType(naam: string) {
  const ext = /\.([a-z0-9]+)$/i.exec(naam)?.[1].toLowerCase();
  return ext && Object.hasOwn(IMPORT_TYPES, ext) ? IMPORT_TYPES[ext] : null;
}

/** Segmenten van een pad, klein en zonder lege delen (Windows of Unix). */
export function padDelen(p: string): string[] {
  return p
    .split(/[\\/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Is `kort` een achtervoegsel van `lang`, op segmentgrens? */
export function padSuffix(lang: readonly string[], kort: readonly string[]): boolean {
  if (kort.length === 0 || kort.length > lang.length) return false;
  const verschil = lang.length - kort.length;
  return kort.every((s, i) => s.toLowerCase() === lang[verschil + i].toLowerCase());
}

/** Hetzelfde bestand, ook als de één de bovenliggende map heeft gekozen en de ander een submap. */
function zelfdePad(a: string, b: string): boolean {
  const da = padDelen(a);
  const db = padDelen(b);
  return padSuffix(da, db) || padSuffix(db, da);
}

const GROEP_VAN_MAP = new Map<string, ImportGroep>(IMPORT_GROEPEN.map((g) => [g.toLowerCase(), g]));

export function isImportGroep(v: string): v is ImportGroep {
  return GROEP_VAN_MAP.has(v.trim().toLowerCase());
}

/**
 * Groep + eigenaar uit het pad zelf: de map met een bekende groepsnaam, en
 * daaronder de map van de persoon of het bedrijf. Zo werkt de import ook zonder
 * inventaris — en zo kunnen we de inventaris tegen het echte pad houden.
 */
export function uitPad(path: string): { groep: ImportGroep | null; eigenaar: string | null } {
  const delen = padDelen(path);
  // Het laatste deel is het bestand zelf; alleen mappen tellen mee.
  const mappen = delen.slice(0, -1);
  const i = mappen.findIndex((d) => GROEP_VAN_MAP.has(d.toLowerCase()));
  if (i === -1) return { groep: null, eigenaar: null };
  return {
    groep: GROEP_VAN_MAP.get(mappen[i].toLowerCase()) ?? null,
    eigenaar: mappen[i + 1] ?? null,
  };
}

/**
 * Onder welke categorie het stuk in het dossier komt. Bewust NAUW: alleen een
 * bestandsnaam die het echt zegt wordt CONTRACT/ID/KVK, de rest is OVERIG. Zo
 * vult een import nooit stilletjes een verplicht dossierstuk (zie
 * `dossier-check.ts`) met iets wat dat niet is.
 */
export type DossierCategorie = "CONTRACT" | "ID" | "KVK" | "OVERIG";

export function dossierCategorie(naam: string): DossierCategorie {
  const n = naam.toLowerCase();
  if (/\b(kvk|uittreksel|handelsregister)/.test(n)) return "KVK";
  if (/\b(id|id-?bewijs|identiteit|paspoort|rijbewijs)\b/.test(n)) return "ID";
  if (/(contract|overeenkomst|ovo|opdrachtbevestiging)/.test(n)) return "CONTRACT";
  return "OVERIG";
}

/** Sleutel waarop we dubbele bestanden herkennen: dossier + naam + grootte. */
export function dedupeSleutel(doel: ImportDoel, naam: string, grootte: number): string {
  return `${doel.soort}:${doel.id}|${naam.trim().toLowerCase()}|${grootte}`;
}

/** Zoek het ene dossier dat exact zo heet. Niets of meerdere → geen keuze. */
export function zoekDoel(
  doelen: readonly ImportDoel[],
  groep: ImportGroep,
  eigenaar: string,
): { doel: ImportDoel | null; aantal: number } {
  const bedrijf = groep === "Bedrijven";
  const schoon = bedrijf ? normalizeCompany(eigenaar) : normalizeName(eigenaar);
  if (!schoon) return { doel: null, aantal: 0 };
  const treffers = doelen.filter((d) =>
    bedrijf
      ? d.soort === "client" && normalizeCompany(d.naam) === schoon
      : d.soort !== "client" && normalizeName(d.naam) === schoon,
  );
  return { doel: treffers.length === 1 ? treffers[0] : null, aantal: treffers.length };
}

/**
 * Het importplan: per gekozen bestand waar het hoort en of het voorgevinkt mag
 * staan. `inventaris` is `null` als er geen inventaris-bestand gekozen is (dan
 * leidt de import groep en eigenaar uit het pad af); is hij er wél, dan is hij
 * leidend en gaat een bestand dat er niet in staat naar de nalooplijst.
 * `alAanwezig` zijn de dedupe-sleutels van wat al in de dossiers ligt.
 */
export function maakPlan(
  bestanden: readonly ImportBestand[],
  inventaris: readonly InventarisRegel[] | null,
  doelen: readonly ImportDoel[],
  alAanwezig: readonly string[] = [],
): ImportRegel[] {
  const aanwezig = new Set(alAanwezig);
  const gezien = new Set<string>();
  const hashGezien = new Set<string>();

  function perNaam<T extends { path: string }>(items: readonly T[]) {
    const index = new Map<string, T[]>();
    for (const item of items) {
      const key = padDelen(item.path).at(-1)?.toLowerCase() ?? "";
      const groep = index.get(key) ?? [];
      groep.push(item);
      index.set(key, groep);
    }
    return index;
  }
  const bronnen = perNaam(inventaris ?? []);
  const keuzes = perNaam(bestanden);
  return bestanden.map((b): ImportRegel => {
    const pad = uitPad(b.path);
    const regel = (reden: ImportReden, extra: Partial<ImportRegel> = {}): ImportRegel => ({
      ...b,
      groep: pad.groep,
      eigenaar: pad.eigenaar,
      doel: null,
      reden,
      gekozen: false,
      ...extra,
    });

    if (b.grootte <= 0) return regel("leeg");
    if (b.grootte > MAX_IMPORT_BESTAND_BYTES) return regel("te-groot");

    let groep = pad.groep;
    let eigenaar = pad.eigenaar;
    let hash = b.sha256?.trim().toLowerCase();
    if (inventaris) {
      const key = b.naam.trim().toLowerCase();
      const treffers = (bronnen.get(key) ?? []).filter((i) => zelfdePad(b.path, i.path));
      if (treffers.length === 0) return regel("onbekend");
      if (treffers.length > 1) return regel("pad-conflict");
      const inv = treffers[0];
      // Eén inventarisregel die bij meerdere gekozen bestanden past is net zo
      // onduidelijk als andersom: dan weet niemand welk bestand bedoeld is.
      if ((keuzes.get(key) ?? []).filter((x) => zelfdePad(x.path, inv.path)).length > 1) return regel("pad-conflict");
      groep = isImportGroep(inv.group) ? (GROEP_VAN_MAP.get(inv.group.trim().toLowerCase()) ?? null) : null;
      eigenaar = inv.owner.trim() || pad.eigenaar;
      // De inventaris kent de inhoud al: die hash blijft hier, hij gaat nooit mee
      // naar de server, maar vangt wel hetzelfde stuk onder een andere naam.
      const verwacht = inv.sha256.trim().toLowerCase();
      if (hash && verwacht && hash !== verwacht) return regel("controle", { groep, eigenaar });
      hash = verwacht || hash;
      if (/^(alleen map|naam wijkt af|ook in andere map)/i.test(inv.reason) && (groep === "Personen" || groep === "Bedrijven")) {
        return regel("controle", { groep, eigenaar, sha256: hash, doel: eigenaar ? zoekDoel(doelen, groep, eigenaar).doel : null });
      }
      // Staat de inventaris iets anders dan de map waar het bestand echt in zit?
      // Dan is de inventaris verouderd — niet gokken, laten nakijken.
      if (
        pad.eigenaar &&
        eigenaar &&
        normalizeName(pad.eigenaar) !== normalizeName(eigenaar) &&
        normalizeCompany(pad.eigenaar) !== normalizeCompany(eigenaar)
      ) {
        return regel("naam-wijkt-af", { groep, eigenaar });
      }
    }

    if (!groep) return regel("onbekend", { groep, eigenaar });
    if (groep === "Archief") return regel("archief", { groep, eigenaar });
    if (groep === "Offertes en orders") return regel("offerte", { groep, eigenaar });
    if (groep === "Controle") return regel("controle", { groep, eigenaar });
    if (!eigenaar) return regel("geen-naam", { groep, eigenaar });

    const { doel, aantal } = zoekDoel(doelen, groep, eigenaar);
    if (!doel) return regel(aantal > 1 ? "dubbele-naam" : "geen-naam", { groep, eigenaar });

    const sleutel = dedupeSleutel(doel, b.naam, b.grootte);
    if (aanwezig.has(sleutel) || gezien.has(sleutel) || (hash && hashGezien.has(`${doel.id}|${hash}`))) {
      return regel("dubbel", { groep, eigenaar, doel });
    }
    gezien.add(sleutel);
    if (hash) hashGezien.add(`${doel.id}|${hash}`);
    return regel("gekozen", { groep, eigenaar, doel, gekozen: true, sha256: hash });
  });
}

/** Alleen de regels die voorgevinkt staan — wat er bij bevestigen echt weggaat. */
export function geplandeRegels(plan: readonly ImportRegel[]): ImportRegel[] {
  return plan.filter((r) => r.gekozen && r.doel !== null);
}
