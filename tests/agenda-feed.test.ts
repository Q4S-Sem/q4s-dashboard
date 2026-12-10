import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FEED_REGEL,
  FEED_UIT,
  feedItems,
  feedLagen,
  feedSub,
  feedTitel,
  feedToken,
  icsTekst,
  kortNaam,
  naarIcs,
  userIdUitFeedToken,
  vouw,
} from "../src/lib/agenda-feed";
import { LAGEN, bouwLagen, venster, zichtbareLagen, type LaagId, type LagenBron } from "../src/lib/agenda-lagen";
import { userIdUitCookie } from "../src/lib/proxy-auth";

// De telefoonfeed (T3): het token, wat er in de .ics komt en vooral wat er
// NIET in komt (geld, vrije opmerkingen, volledige achternamen).

const SECRET = "test-secret-niet-echt";
const NU = new Date(2026, 11, 10, 9, 30); // donderdag 10 december 2026
const V = venster("2026-12-01", "2026-12-31");
const op = (j: number, m: number, d: number, u = 0, min = 0) => new Date(j, m - 1, d, u, min).toISOString();

/** De .ics-regels los, met de gevouwen vervolgregels weer aan elkaar. */
function regels(ics: string): string[] {
  return ics.replace(/\r\n /g, "").split("\r\n").filter(Boolean);
}

function eventBlok(ics: string, summary: string): string[] {
  const alle = regels(ics);
  const i = alle.findIndex((r) => r === `SUMMARY:${summary}`);
  assert.notEqual(i, -1, `geen event met SUMMARY:${summary}\n${alle.join("\n")}`);
  const start = alle.lastIndexOf("BEGIN:VEVENT", i);
  const eind = alle.indexOf("END:VEVENT", i);
  return alle.slice(start, eind + 1);
}

// --- Het token -------------------------------------------------------------

test("het feed-token hoort bij één gebruiker en één secret", () => {
  const token = feedToken("gebruiker-1", SECRET);
  assert.ok(token, "token gemaakt");
  assert.match(token!, /^gebruiker-1\.[\w-]+$/);
  assert.equal(userIdUitFeedToken(token!, SECRET), "gebruiker-1");
  // Met en zonder de ".ics" die de URL leesbaar maakt voor agenda-apps.
  assert.equal(userIdUitFeedToken(`${token}.ics`, SECRET), "gebruiker-1");
  // Een ander secret, een andere gebruiker of een verknipte staart: niets.
  assert.equal(userIdUitFeedToken(token!, "ander-secret"), null);
  assert.equal(userIdUitFeedToken(token!.replace("gebruiker-1", "gebruiker-2"), SECRET), null);
  assert.equal(userIdUitFeedToken(`${token}x`, SECRET), null);
  assert.equal(userIdUitFeedToken("gebruiker-1", SECRET), null);
  assert.equal(userIdUitFeedToken(undefined, SECRET), null);
  assert.equal(userIdUitFeedToken(token!, null), null);
  assert.equal(feedToken("gebruiker-1", null), null);
});

test("een feed-link is géén geldige sessie-cookie (en omgekeerd)", () => {
  const token = feedToken("gebruiker-1", SECRET)!;
  // Dit is de hele reden voor de domeinscheiding: lekt de agenda-URL, dan kan
  // niemand hem als sessie-cookie gebruiken om in het dashboard te komen.
  assert.equal(userIdUitCookie(token, SECRET), null);
  assert.equal(userIdUitCookie(token.replace(/\.ics$/, ""), SECRET), null);
});

// --- Welke lagen mogen mee -------------------------------------------------

test("de geld-lagen gaan nooit mee in de feed, ook niet voor een beheerder", () => {
  const alles = zichtbareLagen(null);
  const mee = feedLagen(alles);
  assert.equal(mee.includes("factuur"), false);
  assert.equal(mee.includes("betaaldag"), false);
  assert.ok(mee.includes("afspraak"));
  assert.ok(mee.includes("verjaardag"));
  // Elke gevoelige laag valt eruit, dus een nieuwe geld-laag ook.
  for (const l of LAGEN) {
    if (l.gevoelig) assert.equal(mee.includes(l.id), false, `${l.id} hoort niet in de feed`);
  }
  assert.equal(mee.length, LAGEN.filter((l) => !l.gevoelig && !FEED_UIT.includes(l.id)).length);
});

test("je eigen Outlook-afspraken gaan niet mee (anders zie je ze dubbel)", () => {
  // De feed abonneer je júist IN Outlook; dezelfde afspraken terugsturen zou
  // ze op je telefoon twee keer zetten.
  assert.ok(FEED_UIT.includes("outlook"));
  assert.equal(feedLagen(zichtbareLagen(null)).includes("outlook"), false);
  const bron: LagenBron = {
    outlook: [
      {
        id: "o1",
        titel: "Teamoverleg",
        start: "2026-12-11T09:00:00",
        eind: "2026-12-11T10:00:00",
        heleDag: false,
        locatie: "Teams",
        href: "https://outlook.office.com/calendar/item/o1",
        geannuleerd: false,
      },
    ],
  };
  const items = bouwLagen(bron, V, NU);
  assert.ok(items.some((i) => i.laag === "outlook"), "wel in de agenda zelf");
  const mee = feedItems(items, zichtbareLagen(null));
  assert.equal(mee.some((i) => i.laag === "outlook"), false);
  const ics = naarIcs(mee, { basisUrl: "https://dash.q4s.nl", nu: NU });
  assert.equal(ics.includes("Teamoverleg"), false);
});

test("de feed volgt de werkplekken van de gebruiker", () => {
  const mee = feedLagen(zichtbareLagen(["/agenda"]));
  assert.ok(mee.includes("afwezig"));
  assert.equal(mee.includes("contract"), false);
  assert.equal(mee.includes("interview"), false);
});

test("elke laag heeft een feed-regel (anders valt een nieuwe laag stil)", () => {
  for (const l of LAGEN) {
    assert.ok(FEED_REGEL[l.id], `laag ${l.id} zonder feed-regel`);
  }
});

// --- Namen en regels inkorten ---------------------------------------------

test("namen gaan ingekort mee", () => {
  assert.equal(kortNaam("Jan Bakker"), "Jan B.");
  assert.equal(kortNaam("Jan van der Berg"), "Jan B.");
  assert.equal(kortNaam("  Piet   Jansen  "), "Piet J.");
  assert.equal(kortNaam("Madonna"), "Madonna");
  assert.equal(kortNaam(""), "");
});

test("de titel kort de persoonsnaam in, de rest blijft staan", () => {
  const bron: LagenBron = {
    mensen: [
      { id: "1", naam: "Jan Bakker", geboortedatum: op(1988, 12, 12), sinds: null, href: "/medewerkers/1", medewerkerId: "1" },
    ],
    certificaten: [{ id: "c1", naam: "VCA VOL", persoon: "Piet Jansen", href: "/werknemers/9", verloopt: op(2026, 12, 14) }],
    afspraken: [
      {
        id: "a1",
        titel: "Bellen met de klant",
        soort: "CALL",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 11, 9, 0),
        eind: op(2026, 12, 11, 9, 30),
        locatie: null,
        gekoppeld: "Shell Moerdijk",
        toegewezenId: null,
        toegewezen: null,
      },
    ],
  };
  const items = bouwLagen(bron, V, NU);
  const titel = (sleutelDeel: string) => {
    const it = items.find((i) => i.sleutel.startsWith(sleutelDeel))!;
    return { titel: feedTitel(it), sub: feedSub(it) };
  };
  assert.deepEqual(titel("verjaardag:"), { titel: "Verjaardag: Jan B.", sub: null });
  // De titel is hier de naam van het certificaat; de persoon staat in de regel eronder.
  assert.deepEqual(titel("certificaat:"), { titel: "Certificaat verloopt: VCA VOL", sub: "Piet J." });
  // Een afspraak is je eigen werkagenda: titel en klant mogen heel mee.
  assert.deepEqual(titel("afspraak:"), { titel: "Bellen met de klant", sub: "Shell Moerdijk" });
});

test("de opmerking bij afwezigheid blijft thuis", () => {
  const bron: LagenBron = {
    verlof: [
      {
        id: "v1",
        naam: "Jan Bakker",
        medewerkerId: "1",
        soort: "ZIEK",
        van: op(2026, 12, 9),
        tot: op(2026, 12, 12),
        opmerking: "ziekenhuis, onderzoek rug",
      },
    ],
  };
  const it = bouwLagen(bron, V, NU).find((i) => i.laag === "afwezig")!;
  assert.equal(feedTitel(it), "Jan B.");
  assert.equal(feedSub(it), "Ziek");
  const ics = naarIcs([it], { basisUrl: "https://dash.q4s.nl", nu: NU });
  assert.equal(ics.includes("ziekenhuis"), false, "de opmerking mag niet in de feed staan");
});

test("een afgerond item is afgevinkt en blokkeert je agenda niet", () => {
  const bron: LagenBron = {
    taken: [
      { id: "t1", titel: "Urenstaat nakijken", deadline: op(2026, 12, 11), prioriteit: "NORMAL", klaar: true, toegewezenId: null, toegewezen: "Jan Bakker" },
    ],
  };
  const it = bouwLagen(bron, V, NU).find((i) => i.laag === "taak")!;
  assert.equal(feedTitel(it), "✓ Urenstaat nakijken");
  assert.equal(feedSub(it), "Jan B.");
});

// --- iCalendar-opbouw ------------------------------------------------------

test("escapen volgens RFC 5545", () => {
  assert.equal(icsTekst("Bellen; met Jan, snel"), "Bellen\\; met Jan\\, snel");
  assert.equal(icsTekst("pad\\naar"), "pad\\\\naar");
  assert.equal(icsTekst("regel1\nregel2"), "regel1\\nregel2");
  assert.equal(icsTekst("regel1\r\nregel2"), "regel1\\nregel2");
});

test("lange regels worden gevouwen op 75 octetten", () => {
  const kort = "SUMMARY:kort";
  assert.equal(vouw(kort), kort);
  const lang = `SUMMARY:${"a".repeat(200)}`;
  const gevouwen = vouw(lang);
  for (const r of gevouwen.split("\r\n")) {
    assert.ok(Buffer.byteLength(r, "utf8") <= 75, `regel te lang: ${r.length}`);
  }
  // Uitvouwen (de spatie na de regelovergang weg) geeft precies het origineel terug.
  assert.equal(gevouwen.replace(/\r\n /g, ""), lang);
  // Ook met letters van meerdere octetten mag een regel niet over de grens.
  const metAccenten = `SUMMARY:${"é".repeat(100)}`;
  for (const r of vouw(metAccenten).split("\r\n")) {
    assert.ok(Buffer.byteLength(r, "utf8") <= 75, "octetten, niet tekens");
  }
  assert.equal(vouw(metAccenten).replace(/\r\n /g, ""), metAccenten);
});

test("de .ics-kop staat er compleet in, met Europe/Amsterdam", () => {
  const ics = naarIcs([], { basisUrl: "https://dash.q4s.nl", nu: NU, naam: "Q4S agenda" });
  const r = regels(ics);
  assert.equal(r[0], "BEGIN:VCALENDAR");
  assert.equal(r[r.length - 1], "END:VCALENDAR");
  assert.ok(r.includes("VERSION:2.0"));
  assert.ok(r.includes("CALSCALE:GREGORIAN"));
  assert.ok(r.includes("X-WR-CALNAME:Q4S agenda"));
  assert.ok(r.includes("TZID:Europe/Amsterdam"));
  assert.ok(r.includes("BEGIN:VTIMEZONE") && r.includes("END:VTIMEZONE"));
  assert.ok(r.includes("TZNAME:CET") && r.includes("TZNAME:CEST"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"), "sluit af met CRLF");
  assert.equal(ics.includes("\n\n"), false, "geen losse regelafbrekingen");
});

test("DTSTAMP staat in UTC, los van de tijdzone van de server", () => {
  const ics = naarIcs(
    bouwLagen(
      { mensen: [{ id: "1", naam: "Jan Bakker", geboortedatum: op(1990, 12, 12), sinds: null, href: null, medewerkerId: null }] },
      V,
      NU,
    ),
    { basisUrl: "https://dash.q4s.nl", nu: new Date(Date.UTC(2026, 11, 10, 8, 30, 15)) },
  );
  assert.ok(regels(ics).includes("DTSTAMP:20261210T083015Z"));
});

test("een afspraak met een tijd krijgt start en eind in Europe/Amsterdam", () => {
  const bron: LagenBron = {
    afspraken: [
      {
        id: "a1",
        titel: "Intake",
        soort: "MEETING",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 11, 9, 0),
        eind: op(2026, 12, 11, 10, 30),
        locatie: "Rotterdam",
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
      {
        id: "a2",
        titel: "Kort bellen",
        soort: "CALL",
        status: "PLANNED",
        heleDag: false,
        start: op(2026, 12, 12, 23, 45),
        eind: null,
        locatie: null,
        gekoppeld: null,
        toegewezenId: null,
        toegewezen: null,
      },
    ],
  };
  const ics = naarIcs(bouwLagen(bron, V, NU), { basisUrl: "https://dash.q4s.nl", nu: NU });

  const intake = eventBlok(ics, "Intake");
  assert.ok(intake.includes("DTSTART;TZID=Europe/Amsterdam:20261211T090000"), intake.join("\n"));
  assert.ok(intake.includes("DTEND;TZID=Europe/Amsterdam:20261211T103000"));
  assert.ok(intake.includes("UID:afspraak-a1@q4s.nl"));
  assert.ok(intake.some((r) => /^DTSTAMP:\d{8}T\d{6}Z$/.test(r)));
  assert.ok(intake.includes("URL;VALUE=URI:https://dash.q4s.nl/agenda/a1"));
  assert.ok(intake.includes("CATEGORIES:Afspraken"));
  assert.ok(intake.includes("TRANSP:OPAQUE"), "een echte afspraak zet je op bezet");

  // Zonder eindtijd een uur, en dat mag over middernacht heen rollen.
  const bellen = eventBlok(ics, "Kort bellen");
  assert.ok(bellen.includes("DTSTART;TZID=Europe/Amsterdam:20261212T234500"));
  assert.ok(bellen.includes("DTEND;TZID=Europe/Amsterdam:20261213T004500"));
});

test("hele-dag-items gebruiken losse datums en een exclusieve einddag", () => {
  const bron: LagenBron = {
    verlof: [
      { id: "v1", naam: "Jan Bakker", medewerkerId: "1", soort: "VAKANTIE", van: op(2026, 12, 7), tot: op(2026, 12, 11), opmerking: null },
    ],
    mensen: [
      { id: "1", naam: "Piet Jansen", geboortedatum: op(1990, 12, 15), sinds: null, href: "/medewerkers/1", medewerkerId: "1" },
    ],
  };
  const ics = naarIcs(bouwLagen(bron, V, NU), { basisUrl: "https://dash.q4s.nl", nu: NU });

  const vakantie = eventBlok(ics, "Jan B.");
  assert.ok(vakantie.includes("DTSTART;VALUE=DATE:20261207"));
  // t/m 11 december → DTEND is de 12e (exclusief), anders mist de laatste dag.
  assert.ok(vakantie.includes("DTEND;VALUE=DATE:20261212"));
  assert.ok(vakantie.includes("TRANSP:TRANSPARENT"), "afwezigheid van een collega blokkeert jou niet");

  const verjaardag = eventBlok(ics, "Verjaardag: Piet J.");
  assert.ok(verjaardag.includes("DTSTART;VALUE=DATE:20261215"));
  assert.ok(verjaardag.includes("DTEND;VALUE=DATE:20261216"), "één dag = de dag erna als eind");
});

test("een feed voor iemand met beperkte rechten laat de rest weg", () => {
  const bron: LagenBron = {
    facturen: [{ id: "f1", nummer: "2026-100", klant: "Shell", href: "/facturatie/verkoop/f1", vervalt: op(2026, 12, 15), betaald: false }],
    betalingen: [{ id: "b1", nummer: "ZZP-7", persoon: "Jan Bakker", href: "/facturatie/inkoop/b1", betaaldag: op(2026, 12, 16) }],
    contracten: [{ id: "c1", naam: "Jan Bakker", href: "/contracten/c1", eind: op(2026, 12, 20), duur: null, geldend: true }],
    mensen: [{ id: "1", naam: "Jan Bakker", geboortedatum: op(1988, 12, 12), sinds: null, href: "/medewerkers/1", medewerkerId: "1" }],
  };
  const items = bouwLagen(bron, V, NU);
  // Alles aanwezig in de agenda zelf…
  assert.ok(items.some((i) => i.laag === "factuur"));
  assert.ok(items.some((i) => i.laag === "betaaldag"));

  // …maar de feed van een beheerder laat het geld weg.
  const alsBeheerder = feedItems(items, zichtbareLagen(null));
  assert.equal(alsBeheerder.some((i) => i.laag === "factuur" || i.laag === "betaaldag"), false);
  assert.ok(alsBeheerder.some((i) => i.laag === "contract"));

  // En de feed van iemand met alleen /agenda houdt ook de contracten buiten.
  const magAlleenAgenda: LaagId[] = zichtbareLagen(["/agenda"]);
  const alsGebruiker = feedItems(items, magAlleenAgenda);
  assert.equal(alsGebruiker.some((i) => i.laag === "contract"), false);
  assert.ok(alsGebruiker.some((i) => i.laag === "verjaardag"));

  const ics = naarIcs(alsGebruiker, { basisUrl: "https://dash.q4s.nl", nu: NU });
  assert.equal(ics.includes("2026-100"), false, "geen factuurnummer in de feed");
  assert.equal(ics.includes("ZZP-7"), false, "geen inkoopfactuur in de feed");
  assert.equal(ics.includes("Bakker"), false, "geen volledige achternamen in de feed");
});

test("elk event is compleet en de sleutels blijven stabiel", () => {
  const bron: LagenBron = {
    mensen: [{ id: "mw-1", naam: "Jan Bakker", geboortedatum: op(1988, 12, 12), sinds: op(2021, 12, 12), href: "/medewerkers/1", medewerkerId: "1" }],
  };
  const items = bouwLagen(bron, V, NU);
  const ics = naarIcs(items, { basisUrl: "https://dash.q4s.nl", nu: NU });
  const r = regels(ics);
  const begin = r.filter((x) => x === "BEGIN:VEVENT").length;
  assert.equal(begin, items.length);
  assert.equal(r.filter((x) => x === "END:VEVENT").length, begin);
  assert.equal(r.filter((x) => x.startsWith("UID:")).length, begin);
  assert.equal(r.filter((x) => x.startsWith("DTSTAMP:")).length, begin);
  assert.equal(r.filter((x) => x.startsWith("SUMMARY:")).length, begin);
  // Dezelfde gegevens → dezelfde UID's, dus een telefoon werkt bij i.p.v. dubbel.
  const nogmaals = naarIcs(bouwLagen(bron, V, NU), { basisUrl: "https://dash.q4s.nl", nu: NU });
  assert.equal(ics, nogmaals);
  for (const uid of r.filter((x) => x.startsWith("UID:"))) {
    assert.match(uid, /^UID:[A-Za-z0-9._-]+@q4s\.nl$/);
  }
});
