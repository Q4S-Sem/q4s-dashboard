// ---------------------------------------------------------------------------
// DE TELEFOONFEED VAN DE AGENDA (T3). Eén geheime, persoonlijke iCal-URL die je
// op je telefoon (iPhone/Android) of in Outlook abonneert, met exact dezelfde
// items als de agenda-pagina — want ze komen uit dezelfde lagenbron
// (`src/lib/agenda-lagen.ts`).
//
// Puur: dit bestand rekent alleen. Geen database, geen fetch, geen React, en
// het schrijft NIETS. De route (`/api/agenda/feed/[token].ics`) haalt de items
// op en geeft ze hier door.
//
// Wat er wél in gaat: titel, dag/tijd, één regel extra en een link terug naar
// het dashboard. Wat er NOOIT in gaat:
//   * de gevoelige lagen (facturen, freelancers betalen) — geen bedragen,
//     tarieven of andere financiële details in een URL die op een telefoon
//     belandt. Dat volgt uit `Laag.gevoelig`, dus een nieuwe geld-laag is
//     automatisch ook uit de feed;
//   * lagen waar de gebruiker geen recht op heeft (zijn `allowedHubs`);
//   * volledige persoonsgegevens: namen gaan als "Jan B." mee en vrije
//     opmerkingen bij afwezigheid blijven thuis (die kunnen over gezondheid
//     gaan). Zie `FEED_REGEL` — dat is de privacy-afspraak van de feed, per laag.
// ---------------------------------------------------------------------------

import { createHmac, timingSafeEqual } from "node:crypto";
import { laagVan, plusDagen, type AgendaItem, type LaagId } from "./agenda-lagen";

// ===========================================================================
// Het token: één geheime URL per gebruiker
// ===========================================================================

/**
 * Domeinscheiding. De sessie-cookie is de HMAC over "<userId>"; de feed gebruikt
 * de HMAC over "agenda-feed:<userId>". Daardoor is een feed-URL nóóit een
 * geldige sessie-cookie: lekt iemands agenda-link, dan geeft dat géén toegang
 * tot het dashboard.
 *
 * Intrekken kan nu alleen door de gebruiker te deactiveren (de route kijkt elke
 * keer of hij nog actief is). Bij livegang hoort hier een `calendarTokenVersion`
 * in het `AppUser`-model bij, zodat je één persoon een nieuwe link kunt geven
 * zonder het AUTH_SECRET van iedereen te wisselen.
 */
const DOEL = "agenda-feed:";

/** De geheime URL-staart voor deze gebruiker, of null zonder bruikbaar secret. */
export function feedToken(userId: string, secret: string | null): string | null {
  if (!userId || !secret) return null;
  return `${userId}.${createHmac("sha256", secret).update(DOEL + userId).digest("base64url")}`;
}

/**
 * De userId uit "<userId>.<hmac>" — met of zonder de ".ics" die de URL
 * leesbaar maakt voor agenda-apps. Null zodra er iets niet klopt.
 */
export function userIdUitFeedToken(token: string | undefined, secret: string | null): string | null {
  if (!token || !secret) return null;
  const kaal = token.endsWith(".ics") ? token.slice(0, -4) : token;
  const i = kaal.lastIndexOf(".");
  if (i < 1) return null;
  const userId = kaal.slice(0, i);
  const gegeven = Buffer.from(kaal.slice(i + 1));
  const echt = Buffer.from(createHmac("sha256", secret).update(DOEL + userId).digest("base64url"));
  // Lengte eerst: timingSafeEqual gooit bij verschillende lengtes.
  return gegeven.length === echt.length && timingSafeEqual(gegeven, echt) ? userId : null;
}

// ===========================================================================
// Welke lagen en wat daarvan in de feed mag
// ===========================================================================

/** Hoeveel de feed terug- en vooruitkijkt (een jaar vooruit = alle verjaardagen). */
export const FEED_DAGEN_TERUG = 30;
export const FEED_DAGEN_VOORUIT = 365;

/**
 * Lagen die om een andere reden dan "gevoelig" buiten de feed blijven.
 * "Mijn Outlook" komt al uit Outlook: die afspraken terugsturen naar de agenda
 * waar ze vandaan komen geeft alleen dubbele regels op je telefoon.
 */
export const FEED_UIT: readonly LaagId[] = ["outlook"];

/**
 * De lagen die in de feed komen: wat de gebruiker mag zien, min de gevoelige
 * (geld) lagen en min wat elders al in zijn agenda staat.
 */
export function feedLagen(toegestaan: readonly LaagId[]): LaagId[] {
  return toegestaan.filter((id) => !laagVan(id).gevoelig && !FEED_UIT.includes(id));
}

/** De items die in de feed mogen, in de volgorde waarin ze binnenkwamen. */
export function feedItems(items: readonly AgendaItem[], toegestaan: readonly LaagId[]): AgendaItem[] {
  const mag = new Set(feedLagen(toegestaan));
  return items.filter((it) => mag.has(it.laag));
}

/** Wat er van één laag naar buiten mag. */
type FeedRegel = {
  /** De staart van de titel ná ": " is een persoonsnaam → inkorten. */
  naamInTitel?: boolean;
  /**
   * De extra regel (`sub`): "nee" = weglaten, "ja" = hele regel, "naam" = de
   * regel is een persoonsnaam en wordt ingekort, "eerste" = alleen het deel
   * vóór de eerste " · " (de rest is vrije tekst van een collega).
   */
  sub: "nee" | "ja" | "naam" | "eerste";
};

/**
 * Per laag de privacy-afspraak van de feed. Expliciet, zodat je in één blik
 * ziet wat er van elke laag op een telefoon terechtkomt.
 */
export const FEED_REGEL: Record<LaagId, FeedRegel> = {
  // Het aantal staat al in de titel; de actie-tekst voegt niets toe op een telefoon.
  tedoen: { sub: "nee" },
  // Je eigen werkagenda: titel, klant/locatie en van wie — daar is de agenda voor.
  afspraak: { sub: "ja" },
  // Zit in FEED_UIT (komt uit Outlook zelf), maar de regel staat er voor als
  // iemand dat ooit omzet.
  outlook: { sub: "ja" },
  taak: { sub: "naam" },
  // "Vakantie" mag mee, de opmerking erachter niet (kan over gezondheid gaan).
  afwezig: { naamInTitel: true, sub: "eerste" },
  verjaardag: { naamInTitel: true, sub: "nee" },
  feestdag: { sub: "nee" },
  jubileum: { naamInTitel: true, sub: "ja" },
  interview: { naamInTitel: true, sub: "ja" },
  plaatsing: { naamInTitel: true, sub: "ja" },
  contract: { naamInTitel: true, sub: "ja" },
  proeftijd: { naamInTitel: true, sub: "ja" },
  // Hier is de titel de naam van het certificaat; de persoon staat in `sub`.
  certificaat: { sub: "naam" },
  evaluatie: { naamInTitel: true, sub: "ja" },
  // Gevoelig (geld): deze twee komen niet in de feed. Toch een regel, zodat
  // `FEED_REGEL` compleet blijft als iemand de gevoelig-vlag ooit omzet.
  factuur: { sub: "nee" },
  betaaldag: { sub: "nee" },
  urenstaat: { sub: "ja" },
};

/** "Jan Bakker" → "Jan B."; één woord blijft heel, leeg blijft leeg. */
export function kortNaam(naam: string): string {
  const delen = naam.trim().split(/\s+/).filter(Boolean);
  if (delen.length === 0) return "";
  if (delen.length === 1) return delen[0];
  const laatste = delen[delen.length - 1];
  return `${delen[0]} ${[...laatste][0]}.`;
}

/** De titel zoals hij in de feed komt: persoonsnamen ingekort, klaar afgevinkt. */
export function feedTitel(item: AgendaItem): string {
  const regel = FEED_REGEL[item.laag];
  let titel = item.titel;
  if (regel.naamInTitel) {
    const i = titel.indexOf(": ");
    titel = i === -1 ? kortNaam(titel) : `${titel.slice(0, i)}: ${kortNaam(titel.slice(i + 2))}`;
  }
  return item.gedaan ? `✓ ${titel}` : titel;
}

/** De ene extra regel, volgens `FEED_REGEL`; null als die laag niets mag zeggen. */
export function feedSub(item: AgendaItem): string | null {
  const modus = FEED_REGEL[item.laag].sub;
  if (modus === "nee" || !item.sub) return null;
  if (modus === "ja") return item.sub;
  if (modus === "eerste") return item.sub.split(" · ")[0] || null;
  return kortNaam(item.sub) || null;
}

// ===========================================================================
// iCalendar (RFC 5545) opbouwen
// ===========================================================================

const CRLF = "\r\n";
const TZID = "Europe/Amsterdam";

/**
 * De tijdzone als vast blok. Nederland zit op CET/CEST met de EU-regels (laatste
 * zondag van maart/oktober); die staan sinds 1996 vast, dus dit hoeft niet uit
 * een bibliotheek te komen. Zonder VTIMEZONE raden agenda-apps de zone zelf.
 */
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${TZID}`,
  "BEGIN:STANDARD",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
];

/** Escapen volgens RFC 5545: backslash, puntkomma, komma en nieuwe regels. */
export function icsTekst(waarde: string): string {
  return waarde
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

const meter = new TextEncoder();

/**
 * Regels mogen 75 octetten zijn; wat langer is gaat door op de volgende regel
 * met een spaarzame spatie ervoor ("folding"). We knippen op tekens (nooit
 * midden in een letter), maar rekenen met octetten — zoals de norm wil.
 */
export function vouw(regel: string): string {
  if (meter.encode(regel).length <= 75) return regel;
  const stukken: string[] = [];
  let huidig = "";
  let bytes = 0;
  // De vervolgregels beginnen met een spatie en hebben dus één octet minder ruimte.
  for (const teken of regel) {
    const n = meter.encode(teken).length;
    const ruimte = stukken.length === 0 ? 75 : 74;
    if (bytes + n > ruimte) {
      stukken.push(huidig);
      huidig = "";
      bytes = 0;
    }
    huidig += teken;
    bytes += n;
  }
  if (huidig) stukken.push(huidig);
  return stukken.join(`${CRLF} `);
}

/** "2026-12-10" → "20261210". */
function datumWaarde(dag: string): string {
  return dag.replace(/-/g, "");
}

const vul = (n: number) => String(n).padStart(2, "0");

/** Een lokale dag + minuut-op-die-dag → "20261210T090000", dag overlopend. */
function tijdWaarde(dag: string, minuut: number): string {
  let d = dag;
  let m = minuut;
  while (m >= 1440) {
    m -= 1440;
    d = plusDagen(d, 1);
  }
  return `${datumWaarde(d)}T${vul(Math.floor(m / 60))}${vul(m % 60)}00`;
}

/** Het moment waarop de feed is gemaakt, in UTC (DTSTAMP wil altijd UTC). */
function stempel(nu: Date): string {
  return (
    `${nu.getUTCFullYear()}${vul(nu.getUTCMonth() + 1)}${vul(nu.getUTCDate())}` +
    `T${vul(nu.getUTCHours())}${vul(nu.getUTCMinutes())}${vul(nu.getUTCSeconds())}Z`
  );
}

/** De eindminuut uit "09:00–10:30"; null als er maar één tijd staat. */
function eindMinuut(tijd: string | null): number | null {
  const m = tijd?.match(/^\d{1,2}:\d{2}\s*[–-]\s*(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Een afspraak zonder eindtijd krijgt een uur, zodat hij een blok vult. */
const STANDAARD_DUUR = 60;

/**
 * Een stabiele UID per item. De sleutel uit de lagenbron ("verjaardag:mw-1:2026")
 * blijft gelijk zolang het item bestaat, dus een agenda-app werkt bij i.p.v.
 * dubbel toe te voegen.
 */
function uid(item: AgendaItem): string {
  return `${item.sleutel.replace(/[^A-Za-z0-9._-]/g, "-")}@q4s.nl`;
}

export type FeedOpties = {
  /** Absolute basis-URL van het dashboard, voor de links terug (zonder slash). */
  basisUrl: string;
  /** Wanneer de feed is opgebouwd (DTSTAMP). */
  nu: Date;
  /** De naam die de telefoon bij de agenda zet. */
  naam?: string;
};

/** Eén VEVENT. All-day items gebruiken floating datums, de rest Europe/Amsterdam. */
function vevent(item: AgendaItem, opties: FeedOpties): string[] {
  const regels: string[] = ["BEGIN:VEVENT", `UID:${uid(item)}`, `DTSTAMP:${stempel(opties.nu)}`];

  if (item.minuut < 0) {
    // Hele dag(en): DTEND is exclusief, dus de dag ná de laatste dag.
    regels.push(`DTSTART;VALUE=DATE:${datumWaarde(item.dag)}`);
    regels.push(`DTEND;VALUE=DATE:${datumWaarde(plusDagen(item.totDag, 1))}`);
  } else {
    const eind = eindMinuut(item.tijd);
    const tot = eind !== null && eind > item.minuut ? eind : item.minuut + STANDAARD_DUUR;
    regels.push(`DTSTART;TZID=${TZID}:${tijdWaarde(item.dag, item.minuut)}`);
    regels.push(`DTEND;TZID=${TZID}:${tijdWaarde(item.dag, tot)}`);
  }

  const laag = laagVan(item.laag);
  regels.push(`SUMMARY:${icsTekst(feedTitel(item))}`);

  const link = item.href ? `${opties.basisUrl}${item.href}` : null;
  const sub = feedSub(item);
  const omschrijving = [sub, link ? `Openen: ${link}` : null].filter(Boolean).join("\n");
  if (omschrijving) regels.push(`DESCRIPTION:${icsTekst(omschrijving)}`);
  if (link) regels.push(`URL;VALUE=URI:${link}`);

  regels.push(`CATEGORIES:${icsTekst(laag.label)}`);
  // Alleen echte afspraken zetten je op "bezet"; een verjaardag of een
  // vervaldatum mag nooit een vergadering blokkeren.
  regels.push(item.laag === "afspraak" && !item.gedaan ? "TRANSP:OPAQUE" : "TRANSP:TRANSPARENT");
  regels.push("END:VEVENT");
  return regels;
}

/** De hele .ics-tekst (CRLF-regels, gevouwen op 75 octetten). */
export function naarIcs(items: readonly AgendaItem[], opties: FeedOpties): string {
  const regels: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Q4S//Dashboard agenda//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsTekst(opties.naam || "Q4S agenda")}`,
    "X-WR-CALDESC:Afspraken, taken, afwezigheid, verjaardagen, feestdagen en vervaldatums uit het Q4S-dashboard",
    `X-WR-TIMEZONE:${TZID}`,
    // Een uur is genoeg: de feed is alleen-lezen en verandert met het werk mee.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...VTIMEZONE,
  ];
  for (const item of items) regels.push(...vevent(item, opties));
  regels.push("END:VCALENDAR");
  return `${regels.map(vouw).join(CRLF)}${CRLF}`;
}
