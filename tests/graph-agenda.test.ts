import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { isWerkAdres, outlookAgenda, vergeetOutlookCache } from "../src/lib/graph-agenda";
import { bouwLagen, venster } from "../src/lib/agenda-lagen";

// De Outlook-koppeling (T4). Graph zit achter een gemockte fetch: we testen wat
// de agenda doet bij 200 (afspraken erin) en bij 403 (laag stil uit + de
// melding die de beheerder nodig heeft), plus de grenzen eromheen.

const VANAF = new Date(2026, 11, 1);
const TOT = new Date(2027, 0, 1);
const NU = new Date(2026, 11, 10, 10, 0);

type Aanroep = { url: string; headers: Record<string, string> };

const echteFetch = globalThis.fetch;
const echteEnv = { ...process.env };
let aanroepen: Aanroep[] = [];

/** Doet het token-endpoint altijd, en de calendarView zoals meegegeven. */
function mockFetch(agenda: { status: number; body?: unknown }) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    aanroepen.push({ url, headers: (init?.headers as Record<string, string>) ?? {} });
    if (url.includes("login.microsoftonline.com")) {
      return new Response(JSON.stringify({ access_token: "test-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(typeof agenda.body === "string" ? agenda.body : JSON.stringify(agenda.body ?? {}), {
      status: agenda.status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof globalThis.fetch;
}

beforeEach(() => {
  aanroepen = [];
  vergeetOutlookCache();
  process.env.MS_TENANT_ID = "tenant-test";
  process.env.MS_CLIENT_ID = "client-test";
  process.env.MS_CLIENT_SECRET = "secret-test";
});

afterEach(() => {
  globalThis.fetch = echteFetch;
  process.env = { ...echteEnv };
});

// --- De grenzen ------------------------------------------------------------

test("alleen een @q4s.nl-adres, en nooit dat van een collega", () => {
  assert.equal(isWerkAdres("sem@q4s.nl"), true);
  assert.equal(isWerkAdres("Sem@Q4S.NL"), true);
  assert.equal(isWerkAdres("sem@gmail.com"), false);
  assert.equal(isWerkAdres("q4s.nl"), false);
  assert.equal(isWerkAdres(null), false);
  assert.equal(isWerkAdres(undefined), false);
});

test("zonder werkadres gaat er niets naar Microsoft", async () => {
  mockFetch({ status: 200, body: { value: [] } });
  const stand = await outlookAgenda("iemand@gmail.com", VANAF, TOT, NU);
  assert.equal(stand.ok, false);
  assert.equal(stand.gekoppeld, false);
  assert.match(stand.melding!, /@q4s\.nl/);
  assert.deepEqual(aanroepen, [], "geen enkel verzoek");
});

test("zonder MS-gegevens blijft de laag stil uit met uitleg voor de beheerder", async () => {
  delete process.env.MS_CLIENT_SECRET;
  mockFetch({ status: 200, body: { value: [] } });
  const stand = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.equal(stand.ok, false);
  assert.equal(stand.gekoppeld, false);
  assert.match(stand.melding!, /Calendars\.Read/);
  assert.deepEqual(aanroepen, []);
});

// --- 200: de afspraken komen binnen ---------------------------------------

test("200: de eigen afspraken komen als laag Mijn Outlook in de agenda", async () => {
  mockFetch({
    status: 200,
    body: {
      value: [
        {
          id: "o1",
          subject: "Teamoverleg",
          isAllDay: false,
          isCancelled: false,
          start: { dateTime: "2026-12-11T09:00:00.0000000" },
          end: { dateTime: "2026-12-11T10:30:00.0000000" },
          location: { displayName: "Teams" },
          webLink: "https://outlook.office.com/calendar/item/o1",
        },
        {
          id: "o2",
          subject: "Vrij",
          isAllDay: true,
          start: { dateTime: "2026-12-14T00:00:00.0000000" },
          // Graph geeft bij hele dagen een EXCLUSIEVE einddatum: t/m de 15e.
          end: { dateTime: "2026-12-16T00:00:00.0000000" },
        },
        {
          id: "o3",
          subject: "Gesprek over mijn contract",
          sensitivity: "private",
          start: { dateTime: "2026-12-12T13:00:00.0000000" },
          end: { dateTime: "2026-12-12T13:30:00.0000000" },
          location: { displayName: "Kamer 2" },
        },
      ],
    },
  });

  const stand = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.equal(stand.ok, true);
  assert.equal(stand.gekoppeld, true);
  assert.equal(stand.melding, null);
  assert.equal(stand.afspraken.length, 3);

  // Het verzoek zelf: alleen-lezen, één postvak, Nederlandse tijd.
  const agenda = aanroepen.find((a) => a.url.includes("calendarView"))!;
  assert.ok(agenda, "calendarView opgevraagd");
  assert.ok(agenda.url.includes("/users/sem%40q4s.nl/calendarView"));
  assert.ok(agenda.url.includes("startDateTime=2026-12-01T00%3A00%3A00"));
  assert.ok(agenda.url.includes("endDateTime=2027-01-01T00%3A00%3A00"));
  assert.equal(agenda.headers.Prefer, 'outlook.timezone="Europe/Amsterdam"');
  assert.equal(agenda.headers.Authorization, "Bearer test-token");

  // En in de kalender: tijd, reeks en een privé-afspraak zonder inhoud.
  const items = bouwLagen({ outlook: stand.afspraken }, venster("2026-12-01", "2026-12-31"), NU).filter(
    (i) => i.laag === "outlook",
  );
  const overleg = items.find((i) => i.sleutel === "outlook:o1")!;
  assert.equal(overleg.titel, "Teamoverleg");
  assert.equal(overleg.tijd, "09:00–10:30");
  assert.equal(overleg.sub, "Teams");
  assert.equal(overleg.href, "https://outlook.office.com/calendar/item/o1");

  const vrij = items.find((i) => i.sleutel === "outlook:o2")!;
  assert.equal(vrij.tijd, null);
  assert.equal(vrij.dag, "2026-12-14");
  assert.equal(vrij.totDag, "2026-12-15", "de exclusieve einddatum van Graph wordt de laatste dag");

  const prive = items.find((i) => i.sleutel === "outlook:o3")!;
  assert.equal(prive.titel, "Privé (Outlook)", "een privé-afspraak laat alleen zien dat je bezet bent");
  assert.equal(prive.sub, null);
});

test("een tweede keer binnen vijf minuten komt uit de cache", async () => {
  mockFetch({ status: 200, body: { value: [] } });
  await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  const na1 = aanroepen.filter((a) => a.url.includes("calendarView")).length;
  await outlookAgenda("sem@q4s.nl", VANAF, TOT, new Date(NU.getTime() + 60_000));
  assert.equal(aanroepen.filter((a) => a.url.includes("calendarView")).length, na1, "niet opnieuw opgehaald");
  // Na vijf minuten wel weer.
  await outlookAgenda("sem@q4s.nl", VANAF, TOT, new Date(NU.getTime() + 6 * 60_000));
  assert.equal(aanroepen.filter((a) => a.url.includes("calendarView")).length, na1 + 1);
});

// --- 403 en andere fouten --------------------------------------------------

test("403: de laag valt stil uit en de melding noemt Calendars.Read", async () => {
  mockFetch({ status: 403, body: { error: { code: "ErrorAccessDenied", message: "Access is denied." } } });
  const stand = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.equal(stand.ok, false);
  // Gekoppeld (de gegevens zijn er), maar de permissie ontbreekt.
  assert.equal(stand.gekoppeld, true);
  assert.deepEqual(stand.afspraken, []);
  assert.match(stand.melding!, /Calendars\.Read/);
  assert.match(stand.melding!, /beheerder/);
});

test("404: duidelijk dat dit postvak niet bestaat", async () => {
  mockFetch({ status: 404, body: { error: { code: "ResourceNotFound" } } });
  const stand = await outlookAgenda("niemand@q4s.nl", VANAF, TOT, NU);
  assert.equal(stand.ok, false);
  assert.equal(stand.gekoppeld, true);
  assert.match(stand.melding!, /niemand@q4s\.nl/);
});

test("een onverwachte fout of kapot antwoord laat de agenda gewoon werken", async () => {
  mockFetch({ status: 500, body: "boem" });
  const stand = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.equal(stand.ok, false);
  assert.deepEqual(stand.afspraken, []);
  assert.match(stand.melding!, /500/);

  vergeetOutlookCache();
  // Een antwoord zonder `value` mag niet omvallen.
  mockFetch({ status: 200, body: { iets: "anders" } });
  const leeg = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.equal(leeg.ok, true);
  assert.deepEqual(leeg.afspraken, []);

  vergeetOutlookCache();
  // Een afspraak zonder id of begintijd slaan we over i.p.v. te raden.
  mockFetch({ status: 200, body: { value: [{ subject: "Zonder id" }, { id: "x", subject: "Zonder tijd" }] } });
  const half = await outlookAgenda("sem@q4s.nl", VANAF, TOT, NU);
  assert.deepEqual(half.afspraken, []);
});
