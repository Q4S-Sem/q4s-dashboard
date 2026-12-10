// ---------------------------------------------------------------------------
// OUTLOOK → DASHBOARD (T4): de eigen @q4s.nl-werkagenda als laag "Mijn Outlook".
//
// Leest `GET /users/{adres}/calendarView` met het BESTAANDE app-token van de
// Entra-app (dezelfde als mail en OneDrive, zie `graph-mail.ts`). Alleen-lezen:
// het dashboard schrijft nooit in Outlook.
//
// Privacy: alleen het eigen adres van de ingelogde gebruiker, en alleen op
// @q4s.nl. Een app-token mág technisch élk postvak lezen, dus de grens zit hier
// in de code — niet in de permissie.
//
// Gated zoals de rest: zonder MS_*-gegevens of zonder de APPLICATIE-permissie
// `Calendars.Read` (met beheerderstoestemming) valt de laag stil uit en legt het
// koppel-paneel uit wat de beheerder moet aanzetten. Nooit een foutpagina —
// de agenda moet het ook zonder Outlook gewoon doen.
// ---------------------------------------------------------------------------

import { graphAppToken, isGraphAppConfigured } from "./graph-mail";
import type { BronOutlook } from "./agenda-lagen";

const GRAPH = "https://graph.microsoft.com/v1.0";
/** Graph rekent de tijden voor ons om naar deze zone (zie de Prefer-header). */
const ZONE = "Europe/Amsterdam";
/** Alleen het werkadres; een privé-adres of een collega komt er niet in. */
const WERKDOMEIN = "@q4s.nl";
/** Hoe lang een antwoord (ook een fout) blijft staan — 5 minuten. */
const CACHE_MS = 5 * 60_000;
/** Meer dan dit in één venster laden we niet; de agenda toont een maand. */
const MAX = 200;

export type OutlookStand = {
  /** Kwamen de afspraken binnen? */
  ok: boolean;
  /** Is de koppeling bruikbaar (gegevens + permissie + een werkadres)? */
  gekoppeld: boolean;
  /** Wat de beheerder of de gebruiker moet doen; null als alles goed is. */
  melding: string | null;
  afspraken: BronOutlook[];
};

const NIET_GEKOPPELD =
  "Outlook-agenda nog niet gekoppeld — de beheerder moet `Calendars.Read` (application) toekennen in Azure/Entra en beheerderstoestemming geven.";

function stil(melding: string, ok = false, gekoppeld = false): OutlookStand {
  return { ok, gekoppeld, melding, afspraken: [] };
}

/** Is dit een adres waarvan we de agenda mogen lezen? */
export function isWerkAdres(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(WERKDOMEIN));
}

const vul = (n: number) => String(n).padStart(2, "0");

/** Een lokale datum als "2026-12-01T00:00:00" — Graph leest hem in ZONE. */
function lokaal(d: Date): string {
  return (
    `${d.getFullYear()}-${vul(d.getMonth() + 1)}-${vul(d.getDate())}` +
    `T${vul(d.getHours())}:${vul(d.getMinutes())}:${vul(d.getSeconds())}`
  );
}

/**
 * Graph geeft "2026-12-11T09:00:00.0000000" (lokaal, zonder zone). Zo laten we
 * het: een ISO-tijd zonder zone-achtervoegsel is lokale tijd, en de rest van de
 * agenda rekent ook in lokale dagen. De overtollige cijfers gaan eraf.
 */
function tijdstip(waarde: string | undefined): string | null {
  const m = waarde?.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : null;
}

/** Eén dag terug: Graph geeft bij hele dagen een exclusieve einddatum. */
function dagEerder(iso: string): string {
  const d = new Date(iso);
  d.setDate(d.getDate() - 1);
  return lokaal(d);
}

type GraphEvent = {
  id?: string;
  subject?: string;
  isAllDay?: boolean;
  isCancelled?: boolean;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  location?: { displayName?: string };
  webLink?: string;
  sensitivity?: string;
};

/** Eén Graph-afspraak naar de vorm van de lagenbron; null als hij onbruikbaar is. */
function naarBron(ev: GraphEvent): BronOutlook | null {
  const start = tijdstip(ev.start?.dateTime);
  if (!ev.id || !start) return null;
  const eindRuw = tijdstip(ev.end?.dateTime);
  // Privé of vertrouwelijk gemarkeerd in Outlook? Dan alleen dat het druk is.
  const prive = ev.sensitivity === "private" || ev.sensitivity === "confidential";
  return {
    id: ev.id,
    titel: prive ? "Privé (Outlook)" : ev.subject?.trim() || "Afspraak",
    start,
    // Bij hele dagen is de einddatum van Graph exclusief; wij willen de laatste dag.
    eind: ev.isAllDay && eindRuw ? dagEerder(eindRuw) : eindRuw,
    heleDag: Boolean(ev.isAllDay),
    locatie: prive ? null : ev.location?.displayName?.trim() || null,
    href: ev.webLink ?? null,
    geannuleerd: Boolean(ev.isCancelled),
  };
}

const cache = new Map<string, { tijd: number; stand: OutlookStand }>();

/**
 * De eigen Outlook-afspraken tussen `vanaf` (incl.) en `tot` (excl.).
 * Gooit nooit: elke fout komt terug als een stand met een melding.
 */
export async function outlookAgenda(
  email: string | null | undefined,
  vanaf: Date,
  tot: Date,
  nu: Date = new Date(),
): Promise<OutlookStand> {
  if (!isWerkAdres(email)) {
    return stil("Je Outlook-agenda koppelt alleen op een @q4s.nl-account.");
  }
  if (!isGraphAppConfigured()) return stil(NIET_GEKOPPELD);

  const adres = email!.trim().toLowerCase();
  const sleutel = `${adres}|${lokaal(vanaf)}|${lokaal(tot)}`;
  const gevonden = cache.get(sleutel);
  if (gevonden && nu.getTime() - gevonden.tijd < CACHE_MS) return gevonden.stand;

  const stand = await haal(adres, vanaf, tot);
  cache.set(sleutel, { tijd: nu.getTime(), stand });
  // De cache mag niet oneindig groeien (per gebruiker per venster één regel).
  if (cache.size > 200) {
    for (const [k, v] of cache) {
      if (nu.getTime() - v.tijd >= CACHE_MS) cache.delete(k);
    }
  }
  return stand;
}

async function haal(adres: string, vanaf: Date, tot: Date): Promise<OutlookStand> {
  const token = await graphAppToken();
  if (!token) return stil("Geen toegangstoken voor Microsoft 365 (tenant/client/secret?).", false, true);

  const url =
    `${GRAPH}/users/${encodeURIComponent(adres)}/calendarView` +
    `?startDateTime=${encodeURIComponent(lokaal(vanaf))}` +
    `&endDateTime=${encodeURIComponent(lokaal(tot))}` +
    `&$select=id,subject,start,end,isAllDay,isCancelled,location,webLink,sensitivity` +
    `&$orderby=${encodeURIComponent("start/dateTime")}` +
    `&$top=${MAX}`;

  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        // Hiermee rekent Graph de tijden om naar Nederlandse tijd.
        Prefer: `outlook.timezone="${ZONE}"`,
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 403 || res.status === 401) {
        console.warn(`[outlook-agenda] ${res.status}: ${body.slice(0, 200)}`);
        return stil(NIET_GEKOPPELD, false, true);
      }
      if (res.status === 404) {
        return stil(`Microsoft 365 kent geen postvak voor ${adres}.`, false, true);
      }
      return stil(`Outlook-agenda gaf fout ${res.status}. Probeer het later nog eens.`, false, true);
    }
    const j = (await res.json()) as { value?: GraphEvent[] };
    const afspraken = (j.value ?? []).flatMap((ev) => naarBron(ev) ?? []);
    return { ok: true, gekoppeld: true, melding: null, afspraken };
  } catch (e) {
    return stil(`Outlook-agenda niet op te halen: ${(e as Error).message}`, false, true);
  }
}

/** Alleen voor de tests: de cache leegmaken. */
export function vergeetOutlookCache(): void {
  cache.clear();
}
