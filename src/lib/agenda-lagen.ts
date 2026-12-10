// ---------------------------------------------------------------------------
// ÉÉN LAGENBRON VAN DE AGENDA (v2). Alles wat "belangrijk" is staat hier als
// agenda-item: afspraken, taken, afwezigheid, verjaardagen, feestdagen, en de
// dingen die uit de rest van de back-office volgen (contract vervalt,
// certificaat verloopt, plaatsing start/stopt, evaluatie, factuur, betaaldag,
// urenstaat-inleverdag, interview, jubileum) — plus de meldingen uit het
// belletje als laag "Te doen".
//
// Puur: geen database, geen Intl, geen React. De pagina haalt de gegevens op en
// geeft ze als `LagenBron` mee; deze module bepaalt WAT er op WELKE dag komt,
// in welke laag, met welke kleur, welk icoon en welke link. Zo staat de regel op
// één plek — de kalender, de rechterkolom én straks de telefoonfeed (T3) tonen
// exact dezelfde items.
//
// Alles rekent op LOKALE dagen als "YYYY-MM-DD"-sleutel; dat is dezelfde
// aanpak als `dagenTot` in de lijst-modules. De 30-dagen-regel van het
// contractverval komt uit `contracten-lijst.ts` (vervalStand/vervalPil), zodat
// de agenda en de contractenlijst nooit uit elkaar kunnen lopen.
// ---------------------------------------------------------------------------

import { EVENT_TYPES, LEAVE_TYPES, colorFor, labelFor, type BadgeColor } from "./domain";
import { vervalPil, vervalStand } from "./contracten-lijst";
import { dutchHolidayList } from "./holidays";
import { opPrioriteit } from "./meldingen-prio";
import type { NotifGroup } from "./notifications";

// ===========================================================================
// De lagen
// ===========================================================================

/** De iconen die een item kan vragen; de kalender maakt er een lucide-icoon van. */
export type IcoonNaam =
  | "afspraak"
  | "outlook"
  | "telefoon"
  | "bezoek"
  | "interview"
  | "tedoen"
  | "taak"
  | "afwezig"
  | "ziek"
  | "verjaardag"
  | "feestdag"
  | "contract"
  | "proeftijd"
  | "certificaat"
  | "plaatsing"
  | "evaluatie"
  | "factuur"
  | "betaaldag"
  | "urenstaat"
  | "jubileum";

/**
 * Eén laag: wat je in de filterchips aan- en uitzet. `hub` is de werkplek waar
 * de laag bij hoort (toegangsrechten + straks de feed); `gevoelig` markeert de
 * lagen die over geld gaan en dus nooit zonder meer naar buiten mogen.
 */
export type Laag = {
  id: LaagId;
  label: string;
  kleur: BadgeColor;
  icoon: IcoonNaam;
  hub: string;
  gevoelig: boolean;
};

// De volgorde is ook de volgorde van de chips én de volgorde binnen één dag:
// eerst wat opgepakt moet worden, dan de agenda, dan de rest.
export const LAGEN = [
  { id: "tedoen", label: "Te doen", kleur: "red", icoon: "tedoen", hub: "/agenda", gevoelig: false },
  { id: "afspraak", label: "Afspraken", kleur: "blue", icoon: "afspraak", hub: "/agenda", gevoelig: false },
  { id: "outlook", label: "Mijn Outlook", kleur: "cyan", icoon: "outlook", hub: "/agenda", gevoelig: false },
  { id: "taak", label: "Taken", kleur: "slate", icoon: "taak", hub: "/agenda", gevoelig: false },
  { id: "afwezig", label: "Afwezig", kleur: "green", icoon: "afwezig", hub: "/agenda", gevoelig: false },
  { id: "verjaardag", label: "Verjaardagen", kleur: "violet", icoon: "verjaardag", hub: "/agenda", gevoelig: false },
  { id: "feestdag", label: "Feestdagen", kleur: "cyan", icoon: "feestdag", hub: "/agenda", gevoelig: false },
  { id: "jubileum", label: "Jubilea", kleur: "violet", icoon: "jubileum", hub: "/agenda", gevoelig: false },
  { id: "interview", label: "Interviews", kleur: "amber", icoon: "interview", hub: "/recruitment", gevoelig: false },
  { id: "plaatsing", label: "Plaatsing start/stopt", kleur: "blue", icoon: "plaatsing", hub: "/klanten", gevoelig: false },
  { id: "contract", label: "Contract vervalt", kleur: "amber", icoon: "contract", hub: "/contracten", gevoelig: false },
  { id: "proeftijd", label: "Proeftijd eindigt", kleur: "amber", icoon: "proeftijd", hub: "/contracten", gevoelig: false },
  { id: "certificaat", label: "Certificaat verloopt", kleur: "amber", icoon: "certificaat", hub: "/klanten", gevoelig: false },
  { id: "evaluatie", label: "Evaluaties", kleur: "violet", icoon: "evaluatie", hub: "/evaluaties", gevoelig: false },
  { id: "factuur", label: "Facturen", kleur: "orange", icoon: "factuur", hub: "/facturatie", gevoelig: true },
  { id: "betaaldag", label: "Freelancers betalen", kleur: "orange", icoon: "betaaldag", hub: "/facturatie", gevoelig: true },
  { id: "urenstaat", label: "Urenstaten", kleur: "cyan", icoon: "urenstaat", hub: "/facturatie", gevoelig: false },
] as const satisfies readonly Laag[];

export type LaagId =
  | "tedoen"
  | "afspraak"
  | "outlook"
  | "taak"
  | "afwezig"
  | "verjaardag"
  | "feestdag"
  | "jubileum"
  | "interview"
  | "plaatsing"
  | "contract"
  | "proeftijd"
  | "certificaat"
  | "evaluatie"
  | "factuur"
  | "betaaldag"
  | "urenstaat";

const LAAG_VAN = new Map<LaagId, Laag>(LAGEN.map((l) => [l.id, l] as const));
const LAAG_RANG = new Map<LaagId, number>(LAGEN.map((l, i) => [l.id, i] as const));

export function laagVan(id: LaagId): Laag {
  return LAAG_VAN.get(id)!;
}

/** De lagen waarin werk ligt dat opgepakt moet worden (de rail "Te doen"). */
export const TE_DOEN_LAGEN: readonly LaagId[] = ["tedoen", "taak"];

/** Wat als een afspraak in je dag telt: uit het dashboard én uit je Outlook. */
export const AFSPRAAK_LAGEN: readonly LaagId[] = ["afspraak", "outlook"];

/** De lagen van "Deze week": wat er aankomt zonder dat iemand het inplande. */
export const WEEK_LAGEN: readonly LaagId[] = [
  "verjaardag",
  "feestdag",
  "jubileum",
  "interview",
  "plaatsing",
  "contract",
  "proeftijd",
  "certificaat",
  "evaluatie",
  "factuur",
  "betaaldag",
  "urenstaat",
];

/**
 * Welke lagen iemand mag zien. `null` = alles (beheerder of auth uit). Anders
 * alleen de lagen waarvan de werkplek is toegestaan — dezelfde hub-hrefs als
 * `allowedHubs` in `src/components/nav.ts` (al gemigreerd aangeleverd).
 */
export function zichtbareLagen(toegestaneHubs: readonly string[] | null): LaagId[] {
  if (!toegestaneHubs) return LAGEN.map((l) => l.id);
  return LAGEN.filter((l) => toegestaneHubs.includes(l.hub)).map((l) => l.id);
}

// ===========================================================================
// Dagen en tijden (lokaal, zonder Intl)
// ===========================================================================

const vul = (n: number) => String(n).padStart(2, "0");

/** De lokale dag van een moment als "YYYY-MM-DD". */
export function dagKey(moment: string | Date): string {
  const d = moment instanceof Date ? moment : new Date(moment);
  return `${d.getFullYear()}-${vul(d.getMonth() + 1)}-${vul(d.getDate())}`;
}

/** "2026-12-10" → de lokale middernacht van die dag. */
export function uitDagKey(dag: string): Date {
  const [j, m, d] = dag.split("-").map(Number);
  return new Date(j, (m || 1) - 1, d || 1);
}

/** Dezelfde dag plus/min n dagen, weer als sleutel. */
export function plusDagen(dag: string, n: number): string {
  const d = uitDagKey(dag);
  d.setDate(d.getDate() + n);
  return dagKey(d);
}

/** Hele dagen tussen twee dagsleutels; negatief = `b` ligt vóór `a`. */
export function dagenTussen(a: string, b: string): number {
  return Math.round((uitDagKey(b).getTime() - uitDagKey(a).getTime()) / 86_400_000);
}

/** Het venster dat de kalender toont: beide dagen horen erbij (t/m). */
export type Venster = { van: string; tot: string };

export function venster(van: string | Date, tot: string | Date): Venster {
  return {
    van: typeof van === "string" ? van : dagKey(van),
    tot: typeof tot === "string" ? tot : dagKey(tot),
  };
}

function inVenster(dag: string, v: Venster): boolean {
  return dag >= v.van && dag <= v.tot;
}

/** Overlapt een reeks (dag t/m totDag) het venster? */
function raaktVenster(dag: string, totDag: string, v: Venster): boolean {
  return dag <= v.tot && totDag >= v.van;
}

/** Minuten sinds middernacht; `-1` voor iets dat de hele dag duurt. */
function minuutVan(moment: string): number {
  const d = new Date(moment);
  return d.getHours() * 60 + d.getMinutes();
}

function klok(moment: string): string {
  const d = new Date(moment);
  return `${vul(d.getHours())}:${vul(d.getMinutes())}`;
}

/** "09:00" of "09:00–10:30"; een eindtijd op een andere dag laten we weg. */
function tijdVan(start: string, eind: string | null): string {
  if (!eind || dagKey(eind) !== dagKey(start)) return klok(start);
  return `${klok(start)}–${klok(eind)}`;
}

// ===========================================================================
// Wat er in gaat (de bron) en wat er uit komt (de items)
// ===========================================================================

export type AgendaItem = {
  /** Uniek binnen de lijst, bijv. "verjaardag:abc:2026". */
  sleutel: string;
  laag: LaagId;
  kleur: BadgeColor;
  icoon: IcoonNaam;
  titel: string;
  /** Eén regel extra: wie, waar, of hoe lang het nog duurt. */
  sub: string | null;
  /** De dag waarop het item staat ("YYYY-MM-DD"). */
  dag: string;
  /** De laatste dag van een reeks (t/m); gelijk aan `dag` bij één dag. */
  totDag: string;
  /** "09:00" / "09:00–10:30", of null als het de hele dag duurt. */
  tijd: string | null;
  /** Sorteren binnen de dag: minuten sinds middernacht, -1 = hele dag. */
  minuut: number;
  href: string | null;
  /** Vraagt nú aandacht (te laat / verlopen) → rood. */
  telaat: boolean;
  /** Afgerond, geannuleerd of al betaald → doorgestreept/gedempt. */
  gedaan: boolean;
  /** Van wie het item is (medewerker-id), voor "Alleen ik". */
  persoonId: string | null;
};

export type BronAfspraak = {
  id: string;
  titel: string;
  /** EVENT_TYPES-waarde — bepaalt de kleur en het icoon. */
  soort: string;
  /** PLANNED | DONE | CANCELLED. */
  status: string;
  heleDag: boolean;
  /** ISO-moment. */
  start: string;
  eind: string | null;
  locatie: string | null;
  /** Klant, kandidaat of vacature waar de afspraak aan hangt. */
  gekoppeld: string | null;
  toegewezenId: string | null;
  toegewezen: string | null;
  /** Het gespreksverslag; alleen voor het snel-paneel, niet voor de kalender. */
  notitie?: string | null;
};

/**
 * Een afspraak uit de eigen Outlook-agenda (@q4s.nl, via Microsoft Graph).
 * Alleen-lezen: het dashboard schrijft nooit in Outlook.
 */
export type BronOutlook = {
  id: string;
  titel: string;
  /** Lokale ISO-tijd zónder zone-achtervoegsel ("2026-12-11T09:00:00"). */
  start: string;
  /** Bij een afspraak de eindtijd; bij hele dagen de LAATSTE dag (t/m). */
  eind: string | null;
  heleDag: boolean;
  locatie: string | null;
  /** De afspraak in Outlook zelf (webLink); daar kun je hem wél wijzigen. */
  href: string | null;
  geannuleerd: boolean;
};

export type BronVerlof = {
  id: string;
  naam: string;
  medewerkerId: string;
  /** LEAVE_TYPES-waarde. */
  soort: string;
  /** ISO-datums; `tot` is de laatste dag (t/m). */
  van: string;
  tot: string;
  opmerking: string | null;
};

export type BronTaak = {
  id: string;
  titel: string;
  /** ISO-datum, of null (zonder deadline staat een taak niet op de kalender). */
  deadline: string | null;
  prioriteit: string;
  klaar: boolean;
  toegewezenId: string | null;
  toegewezen: string | null;
};

/** Een persoon met een geboortedatum en/of een startdatum (verjaardag + jubileum). */
export type BronPersoon = {
  id: string;
  naam: string;
  geboortedatum: string | null;
  /** In dienst / aan het werk sinds — ISO-datum of null. */
  sinds: string | null;
  href: string | null;
  /** Gezet bij eigen personeel; null bij gedetacheerden en ZZP'ers. */
  medewerkerId: string | null;
};

/** Zelfde vorm als een regel in de contractenlijst, voor dezelfde vervalregel. */
export type BronContract = {
  id: string;
  naam: string;
  href: string;
  /** ISO-einddatum, of null bij onbepaalde tijd. */
  eind: string | null;
  /** Vrije-tekst projectduur, als er geen einddatum is. */
  duur: string | null;
  /** Verstuurd/getekend of een getekend exemplaar in het dossier. */
  geldend: boolean;
};

/**
 * Een proeftijd die eindigt. De arbeidsovereenkomst bewaart "Datum in dienst"
 * en "Proeftijd" als vrije tekst in het document, dus de einddatum wordt daar
 * door de pagina uit gerekend en hier alleen nog op de dag gezet.
 */
export type BronProeftijd = { id: string; naam: string; href: string; einde: string };

export type BronCertificaat = { id: string; naam: string; persoon: string; href: string; verloopt: string };

export type BronPlaatsing = {
  id: string;
  naam: string;
  klant: string | null;
  href: string;
  start: string;
  eind: string | null;
};

export type BronEvaluatie = { id: string; persoon: string; href: string; datum: string; definitief: boolean };

export type BronFactuur = { id: string; nummer: string; klant: string; href: string; vervalt: string; betaald: boolean };

export type BronBetaling = { id: string; nummer: string | null; persoon: string; href: string; betaaldag: string };

export type BronUrenstaat = { sleutel: string; dag: string; periode: string; aantal: number; href: string };

export type BronInterview = { id: string; naam: string; href: string; datum: string; gehouden: boolean };

/**
 * Alles wat de agenda nodig heeft. Elk veld is optioneel: een pagina (of een
 * test) vult alleen de lagen die zij nodig heeft, de rest blijft gewoon leeg.
 */
export type LagenBron = {
  afspraken?: readonly BronAfspraak[];
  /** De eigen Outlook-agenda van de ingelogde gebruiker; nooit die van collega's. */
  outlook?: readonly BronOutlook[];
  verlof?: readonly BronVerlof[];
  taken?: readonly BronTaak[];
  /** De groepen uit het belletje (`getNotifications().groups`). */
  meldingen?: readonly NotifGroup[];
  mensen?: readonly BronPersoon[];
  contracten?: readonly BronContract[];
  proeftijden?: readonly BronProeftijd[];
  certificaten?: readonly BronCertificaat[];
  plaatsingen?: readonly BronPlaatsing[];
  evaluaties?: readonly BronEvaluatie[];
  facturen?: readonly BronFactuur[];
  betalingen?: readonly BronBetaling[];
  urenstaten?: readonly BronUrenstaat[];
  interviews?: readonly BronInterview[];
};

const EVENT_ICOON: Record<string, IcoonNaam> = {
  CALL: "telefoon",
  VISIT: "bezoek",
  INTERVIEW: "interview",
  DEADLINE: "tedoen",
  REMINDER: "taak",
};

/** Wat een laag per item minimaal nodig heeft; de rest heeft een standaard. */
type ItemInvoer = {
  sleutel: string;
  titel: string;
  dag: string;
  href: string | null;
  kleur?: BadgeColor;
  icoon?: IcoonNaam;
  sub?: string | null;
  totDag?: string;
  tijd?: string | null;
  minuut?: number;
  telaat?: boolean;
  gedaan?: boolean;
  persoonId?: string | null;
};

/** Een item in zijn laag, met de kleur en het icoon van die laag als standaard. */
function item(laag: LaagId, x: ItemInvoer): AgendaItem {
  const l = laagVan(laag);
  return {
    laag,
    kleur: x.kleur ?? l.kleur,
    icoon: x.icoon ?? l.icoon,
    sleutel: x.sleutel,
    titel: x.titel,
    sub: x.sub || null,
    dag: x.dag,
    totDag: x.totDag ?? x.dag,
    tijd: x.tijd ?? null,
    minuut: x.minuut ?? -1,
    href: x.href,
    telaat: x.telaat ?? false,
    gedaan: x.gedaan ?? false,
    persoonId: x.persoonId ?? null,
  };
}

/** De jaren die het venster aanraakt — voor wat jaarlijks terugkomt. */
function jarenIn(v: Venster): number[] {
  const eerste = Number(v.van.slice(0, 4));
  const laatste = Number(v.tot.slice(0, 4));
  const uit: number[] = [];
  for (let j = eerste; j <= laatste; j++) uit.push(j);
  return uit;
}

/**
 * Dezelfde dag-en-maand in een ander jaar. 29 februari valt in een gewoon jaar
 * terug op 28 februari, zodat een schrikkel-verjaardag niet wegvalt.
 */
function zelfdeDagInJaar(iso: string, jaar: number): string {
  const d = new Date(iso);
  const maand = d.getMonth();
  const dag = d.getDate();
  const schrikkel = new Date(jaar, 1, 29).getMonth() === 1;
  if (maand === 1 && dag === 29 && !schrikkel) return `${jaar}-02-28`;
  return `${jaar}-${vul(maand + 1)}-${vul(dag)}`;
}

// ===========================================================================
// De lagen bouwen
// ===========================================================================

/**
 * Alle agenda-items binnen `v`, gesorteerd op dag → tijd → laag → titel.
 * `nu` bepaalt wat "te laat" is; geef hem mee zodat dit te testen blijft.
 */
export function bouwLagen(bron: LagenBron, v: Venster, nu: Date = new Date()): AgendaItem[] {
  const vandaag = dagKey(nu);
  const uit: AgendaItem[] = [];

  // --- Afspraken (CalendarEvent) -------------------------------------------
  for (const a of bron.afspraken ?? []) {
    const dag = dagKey(a.start);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("afspraak", {
        sleutel: `afspraak:${a.id}`,
        kleur: colorFor(EVENT_TYPES, a.soort),
        icoon: EVENT_ICOON[a.soort] ?? "afspraak",
        titel: a.titel,
        sub: [a.gekoppeld, a.locatie, a.toegewezen].filter(Boolean).join(" · ") || null,
        dag,
        tijd: a.heleDag ? null : tijdVan(a.start, a.eind),
        minuut: a.heleDag ? -1 : minuutVan(a.start),
        href: `/agenda/${a.id}`,
        telaat: a.status === "PLANNED" && dag < vandaag,
        gedaan: a.status !== "PLANNED",
        persoonId: a.toegewezenId,
      }),
    );
  }

  // --- Mijn Outlook (@q4s.nl, via Graph) -----------------------------------
  // Alleen de agenda van de ingelogde gebruiker zelf; de laag staat los van
  // "Afspraken" zodat je ziet wat uit Outlook komt en wat uit het dashboard.
  for (const o of bron.outlook ?? []) {
    const dag = dagKey(o.start);
    const totDag = o.heleDag && o.eind ? dagKey(o.eind) : dag;
    if (!raaktVenster(dag, totDag, v)) continue;
    uit.push(
      item("outlook", {
        sleutel: `outlook:${o.id}`,
        titel: o.titel,
        sub: o.locatie,
        dag,
        totDag,
        tijd: o.heleDag ? null : tijdVan(o.start, o.eind),
        minuut: o.heleDag ? -1 : minuutVan(o.start),
        href: o.href,
        gedaan: o.geannuleerd,
      }),
    );
  }

  // --- Afwezigheid (EmployeeLeave) — één item over de hele periode ---------
  for (const l of bron.verlof ?? []) {
    const dag = dagKey(l.van);
    const totDag = dagKey(l.tot);
    if (!raaktVenster(dag, totDag, v)) continue;
    const ziek = l.soort === "ZIEK";
    uit.push(
      item("afwezig", {
        sleutel: `afwezig:${l.id}`,
        kleur: colorFor(LEAVE_TYPES, l.soort),
        icoon: ziek ? "ziek" : "afwezig",
        titel: l.naam,
        sub: [labelFor(LEAVE_TYPES, l.soort), l.opmerking].filter(Boolean).join(" · "),
        dag,
        totDag,
        href: "/agenda?paneel=afwezigheid",
        persoonId: l.medewerkerId,
      }),
    );
  }

  // --- Taken met een deadline ----------------------------------------------
  for (const t of bron.taken ?? []) {
    if (!t.deadline) continue;
    const dag = dagKey(t.deadline);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("taak", {
        sleutel: `taak:${t.id}`,
        kleur: t.klaar ? "slate" : t.prioriteit === "HIGH" ? "red" : "slate",
        titel: t.titel,
        sub: t.toegewezen,
        dag,
        href: "/agenda?paneel=taken",
        telaat: !t.klaar && dag < vandaag,
        gedaan: t.klaar,
        persoonId: t.toegewezenId,
      }),
    );
  }

  // --- Meldingen uit het belletje → laag "Te doen" -------------------------
  // Een melding is een telling, geen datum: wat te laat is of vandaag speelt
  // komt daarom als strook op VANDAAG te staan (zie ook het eindrapport).
  // Alleen "later" → geen item; dat zie je al in zijn eigen laag (certificaat,
  // contract, factuur) op de dag dat het speelt.
  for (const m of opPrioriteit(bron.meldingen ?? [])) {
    const open = m.late + m.today;
    if (open === 0) continue;
    if (!inVenster(vandaag, v)) continue;
    uit.push(
      item("tedoen", {
        sleutel: `tedoen:${m.key}`,
        titel: `${m.label} (${open})`,
        sub: m.late > 0 ? `${m.late} te laat · ${m.actie}` : m.actie,
        dag: vandaag,
        href: m.href,
        telaat: m.late > 0,
      }),
    );
  }

  // --- Verjaardagen + jubilea (jaarlijks terugkerend) ----------------------
  for (const p of bron.mensen ?? []) {
    for (const jaar of jarenIn(v)) {
      if (p.geboortedatum) {
        const dag = zelfdeDagInJaar(p.geboortedatum, jaar);
        if (inVenster(dag, v)) {
          uit.push(
            item("verjaardag", {
              sleutel: `verjaardag:${p.id}:${jaar}`,
              titel: `Verjaardag: ${p.naam}`,
              dag,
              href: p.href,
              persoonId: p.medewerkerId,
            }),
          );
        }
      }
      if (p.sinds) {
        const dag = zelfdeDagInJaar(p.sinds, jaar);
        const jaren = jaar - new Date(p.sinds).getFullYear();
        // Het eerste jaar, en daarna elk lustrum.
        if (jaren >= 1 && (jaren === 1 || jaren % 5 === 0) && inVenster(dag, v)) {
          uit.push(
            item("jubileum", {
              sleutel: `jubileum:${p.id}:${jaar}`,
              titel: `Jubileum: ${p.naam}`,
              sub: `${jaren} jaar ${p.medewerkerId ? "in dienst" : "samenwerking"}`,
              dag,
              href: p.href,
              persoonId: p.medewerkerId,
            }),
          );
        }
      }
    }
  }

  // --- Feestdagen (berekend, incl. Pasen/Hemelvaart/Pinksteren) ------------
  for (const jaar of jarenIn(v)) {
    for (const f of dutchHolidayList(jaar)) {
      if (!inVenster(f.dag, v)) continue;
      uit.push(
        item("feestdag", { sleutel: `feestdag:${f.dag}`, titel: f.naam, dag: f.dag, href: null }),
      );
    }
  }

  // --- Contract vervalt (dezelfde 30-dagen-regel als de contractenlijst) ---
  for (const c of bron.contracten ?? []) {
    if (!c.eind) continue;
    const stand = vervalStand(c, nu);
    // Alleen wat aandacht vraagt: bijna om, of al om terwijl het nog geldt.
    if (!(stand === "binnenkort" || (stand === "verlopen" && c.geldend))) continue;
    const dag = dagKey(c.eind);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("contract", {
        sleutel: `contract:${c.id}`,
        titel: `Contract vervalt: ${c.naam}`,
        sub: vervalPil(c, nu).label,
        dag,
        href: c.href,
        telaat: stand === "verlopen",
      }),
    );
  }

  // --- Proeftijd eindigt ----------------------------------------------------
  for (const p of bron.proeftijden ?? []) {
    const dag = dagKey(p.einde);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("proeftijd", {
        sleutel: `proeftijd:${p.id}`,
        titel: `Proeftijd eindigt: ${p.naam}`,
        sub: "Laatste dag om nog zonder opzegtermijn te stoppen",
        dag,
        href: p.href,
        // Voorbij is niet "te laat": dan is de proeftijd simpelweg om.
        gedaan: dag < vandaag,
      }),
    );
  }

  // --- Certificaat verloopt -------------------------------------------------
  for (const c of bron.certificaten ?? []) {
    const dag = dagKey(c.verloopt);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("certificaat", {
        sleutel: `certificaat:${c.id}`,
        titel: `Certificaat verloopt: ${c.naam}`,
        sub: c.persoon,
        dag,
        href: c.href,
        telaat: dag < vandaag,
      }),
    );
  }

  // --- Plaatsing start / stopt ---------------------------------------------
  for (const p of bron.plaatsingen ?? []) {
    const start = dagKey(p.start);
    if (inVenster(start, v)) {
      uit.push(
        item("plaatsing", {
          sleutel: `plaatsing:${p.id}:start`,
          kleur: "green",
          titel: `Plaatsing start: ${p.naam}`,
          sub: p.klant,
          dag: start,
          href: p.href,
        }),
      );
    }
    if (p.eind) {
      const eind = dagKey(p.eind);
      if (inVenster(eind, v)) {
        uit.push(
          item("plaatsing", {
            sleutel: `plaatsing:${p.id}:eind`,
            kleur: "amber",
            titel: `Plaatsing stopt: ${p.naam}`,
            sub: p.klant,
            dag: eind,
            href: p.href,
            telaat: eind < vandaag,
          }),
        );
      }
    }
  }

  // --- Evaluatie gepland / te laat -----------------------------------------
  for (const e of bron.evaluaties ?? []) {
    const dag = dagKey(e.datum);
    if (!inVenster(dag, v)) continue;
    const telaat = !e.definitief && dag < vandaag;
    uit.push(
      item("evaluatie", {
        sleutel: `evaluatie:${e.id}`,
        titel: `${telaat ? "Evaluatie te laat" : "Evaluatie"}: ${e.persoon}`,
        sub: e.definitief ? "Definitief" : "Concept",
        dag,
        href: e.href,
        telaat,
        gedaan: e.definitief,
      }),
    );
  }

  // --- Factuur vervalt / te laat -------------------------------------------
  for (const f of bron.facturen ?? []) {
    const dag = dagKey(f.vervalt);
    if (!inVenster(dag, v)) continue;
    const telaat = !f.betaald && dag < vandaag;
    uit.push(
      item("factuur", {
        sleutel: `factuur:${f.id}`,
        titel: `Factuur ${f.nummer}${telaat ? " te laat" : " vervalt"}`,
        sub: f.klant,
        dag,
        href: f.href,
        telaat,
        gedaan: f.betaald,
      }),
    );
  }

  // --- Betaaldag ZZP --------------------------------------------------------
  for (const b of bron.betalingen ?? []) {
    const dag = dagKey(b.betaaldag);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("betaaldag", {
        sleutel: `betaaldag:${b.id}`,
        titel: `Betalen: ${b.persoon}`,
        sub: b.nummer ? `Factuur ${b.nummer}` : "Zonder factuurnummer",
        dag,
        href: b.href,
        telaat: dag < vandaag,
      }),
    );
  }

  // --- Urenstaat-inleverdag -------------------------------------------------
  for (const u of bron.urenstaten ?? []) {
    const dag = dagKey(u.dag);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("urenstaat", {
        sleutel: `urenstaat:${u.sleutel}`,
        titel: `Urenstaten inleveren: ${u.periode}`,
        sub: u.aantal === 1 ? "1 persoon" : `${u.aantal} personen`,
        dag,
        href: u.href,
        telaat: dag < vandaag,
      }),
    );
  }

  // --- Interview met een kandidaat -----------------------------------------
  for (const i of bron.interviews ?? []) {
    const dag = dagKey(i.datum);
    if (!inVenster(dag, v)) continue;
    uit.push(
      item("interview", {
        sleutel: `interview:${i.id}`,
        titel: `Interview: ${i.naam}`,
        sub: i.gehouden ? "Gehouden" : "Gepland",
        dag,
        tijd: null,
        href: i.href,
        telaat: !i.gehouden && dag < vandaag,
        gedaan: i.gehouden,
      }),
    );
  }

  return uit.sort(ordeVan);
}

/** Dag → tijd → laag → titel: dezelfde volgorde in de maand, de week en de lijst. */
export function ordeVan(a: AgendaItem, b: AgendaItem): number {
  return (
    a.dag.localeCompare(b.dag) ||
    a.minuut - b.minuut ||
    (LAAG_RANG.get(a.laag) ?? 99) - (LAAG_RANG.get(b.laag) ?? 99) ||
    a.titel.localeCompare(b.titel, "nl")
  );
}

// ===========================================================================
// Wat de schermen ervan maken
// ===========================================================================

/**
 * De items per dag binnen het venster. Een reeks (afwezigheid) staat op élke
 * dag die hij raakt, geknipt op het venster — zo hoeft de kalender zelf niet
 * te rekenen.
 */
export function perDag(items: readonly AgendaItem[], v: Venster): Map<string, AgendaItem[]> {
  const uit = new Map<string, AgendaItem[]>();
  const zet = (dag: string, it: AgendaItem) => {
    const rij = uit.get(dag);
    if (rij) rij.push(it);
    else uit.set(dag, [it]);
  };
  for (const it of items) {
    if (it.totDag === it.dag) {
      if (inVenster(it.dag, v)) zet(it.dag, it);
      continue;
    }
    const van = it.dag < v.van ? v.van : it.dag;
    const tot = it.totDag > v.tot ? v.tot : it.totDag;
    for (let d = van; d <= tot; d = plusDagen(d, 1)) zet(d, it);
  }
  for (const rij of uit.values()) rij.sort(ordeVan);
  return uit;
}

/** Loopt dit item op deze dag? (reeksen meegerekend) */
export function opDag(it: AgendaItem, dag: string): boolean {
  return it.dag <= dag && it.totDag >= dag;
}

/** De items van één dag, in volgorde. */
export function vanDag(items: readonly AgendaItem[], dag: string): AgendaItem[] {
  return items.filter((it) => opDag(it, dag)).sort(ordeVan);
}

/**
 * De strook "Vandaag & deze week": wie is er afwezig, wie is jarig, wat moet er
 * opgepakt worden en hoeveel afspraken er staan. `week` kijkt zeven dagen
 * vooruit (vandaag meegerekend), de rest naar vandaag.
 */
export function tellingen(items: readonly AgendaItem[], vandaag: string) {
  const vandaagItems = vanDag(items, vandaag);
  const tot = plusDagen(vandaag, 6);
  const dezeWeek = items.filter((it) => it.dag <= tot && it.totDag >= vandaag);
  const telaat = items.filter((it) => it.telaat && !it.gedaan);
  return {
    afspraken: vandaagItems.filter((it) => AFSPRAAK_LAGEN.includes(it.laag) && !it.gedaan).length,
    afwezig: vandaagItems.filter((it) => it.laag === "afwezig").length,
    jarig: vandaagItems.filter((it) => it.laag === "verjaardag").length,
    teDoen: vandaagItems.filter((it) => TE_DOEN_LAGEN.includes(it.laag) && !it.gedaan).length,
    telaat: telaat.length,
    weekJarig: dezeWeek.filter((it) => it.laag === "verjaardag").length,
    weekAfwezig: dezeWeek.filter((it) => it.laag === "afwezig").length,
    weekVervalt: dezeWeek.filter((it) => WEEK_LAGEN.includes(it.laag) && it.laag !== "verjaardag").length,
  };
}

/** De komende zeven dagen in de lagen van "Deze week", vroegste eerst. */
export function dezeWeek(items: readonly AgendaItem[], vandaag: string, dagen = 7): AgendaItem[] {
  const tot = plusDagen(vandaag, dagen - 1);
  return items
    .filter((it) => WEEK_LAGEN.includes(it.laag) && it.dag >= vandaag && it.dag <= tot)
    .sort(ordeVan);
}

/** Wat er opgepakt moet worden: te laat eerst, dan vandaag, dan de rest. */
export function teDoen(items: readonly AgendaItem[], vandaag: string): AgendaItem[] {
  return items
    .filter((it) => TE_DOEN_LAGEN.includes(it.laag) && !it.gedaan && it.dag <= plusDagen(vandaag, 6))
    .sort((a, b) => Number(b.telaat) - Number(a.telaat) || ordeVan(a, b));
}
