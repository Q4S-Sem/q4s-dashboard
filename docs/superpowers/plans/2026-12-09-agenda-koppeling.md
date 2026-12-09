# Plan: Agenda als centrale werkkalender (telefoon-koppeling, @q4s.nl-agenda, alles wat belangrijk is)

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context (lees eerst)
- ALLE harde regels uit `docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md` gelden (alleen-lezen v2 → schrijf-acties `NogNiet`;
  geen deps/migraties/schema-wijzigingen; nooit `.env` lezen; commit per taak met expliciete paden, nooit `git -C`/`-A`/push; gate;
  routes 307). Ronde 2 heeft de agenda-kop/taken/afwezigheid al in de nieuwe stijl gezet (`AgendaKop.tsx`, `src/lib/taken-lijst.ts`,
  `src/lib/afwezigheid-lijst.ts`). De kalender zelf (`AgendaCalendar.tsx`) mag nu WEL vernieuwd worden.
- Bestaand: `CalendarEvent` (bron o.a. EMAIL), `src/lib/ics.ts` (`parseIcs`), `/api/inbox/calendar` (inkomende .ics-uitnodigingen),
  verjaardagen + feestdagen + verlof + meetings + mededelingen al als lagen in de kalender, knop "Koppel aan de agenda van je telefoon"
  (onderaan, kijk wat die nu doet), Verlofoverzicht (HR). Microsoft Graph app-token bestaat (`src/lib/graph-mail.ts`, `onedrive.ts`,
  `.default`-scope) — of `Calendars.Read` als app-permissie is verleend weten we niet.
- Meldingen: `src/lib/notifications.ts`, `src/lib/meldingen-prio.ts` (het belletje). Taken: `Task`-model.

## Wens van de eigenaar
- Koppeling met de **agenda op je telefoon**, zodat iedereen de belangrijke dingen ziet.
- **Werkagenda van de @q4s.nl-mail** (Outlook/Microsoft 365) koppelen.
- In de agenda: **feestdagen**, **wie er jarig is**, "en nog veel meer wat belangrijk is", en **meldingen die opgepakt moeten worden**.

## Eigenaar (aanvulling): maak er ÉÉN agenda-pagina van
- Menu Agenda heeft nu Kalender · Takenlijst · Afwezigheid + een segment-knop met dezelfde drie. Wordt: **één pagina `/agenda`**,
  één menu-item (de hub opent direct de agenda; geen zijbalk-items meer nodig behalve eventueel niets).
- Opbouw: links de kalender (Maand · Week · Lijst), rechts één rail met **Vandaag**, **Afwezig** (met Ziek melden / Verlof aanvragen),
  **Te doen** (open taken + meldingen die opgepakt moeten worden, afronden in de rij) en **Deze week** (verjaardagen, feestdagen,
  vervaldatums). Taken en afwezigheid zijn ook lagen in de kalender. De volledige takenlijst en het verlofoverzicht (HR) openen als
  vergrootbaar zijpaneel (`ZijPaneel`) vanuit de rail ("Alle taken", "Verlofoverzicht"), niet als aparte pagina's.
- `/agenda/taken` en `/agenda/afwezigheid` → redirect naar `/agenda` (met query die het betreffende paneel opent); rechten-migratie
  in `nav.ts` (oude hrefs → `/agenda`) + test. `AgendaKop`-segment Kalender/Taken/Afwezigheid verdwijnt.

## Taken
### T1 Wat is "belangrijk" — één lagenbron (pure functie, `src/lib/agenda-lagen.ts` + test)
Alle items die in de kalender (en de telefoonfeed) komen, elk met laag, kleur, icoon, titel, datum(range), link, zichtbaarheid:
- Bestaand: verlof/vakantie/ziek, meetings/afspraken, mededelingen, verjaardagen (medewerkers; ook freelancers/kandidaten in plaatsing
  als geboortedatum bekend), feestdagen (NL; check of er al een lijst is, anders berekend incl. Pasen/Hemelvaart/Pinksteren/Koningsdag/
  5 mei lustrum — test de berekening).
- Nieuw afgeleid (alleen-lezen, uit bestaande data): **contract vervalt** (binnen 30 d; dezelfde regel als de contracten-run als die
  al bestaat in `src/lib/contracten-lijst.ts` — hergebruik), **certificaat verloopt**, **plaatsing start/stopt**, **evaluatie gepland/
  te laat**, **factuur te laat / betaaldag ZZP** (uit `zzp-betalen.ts`), **urenstaat-deadline / inleverdag** (uit `inleverritme.ts`),
  **taken met deadline** (`Task`), **interviews** (kandidaten), **jubilea** (in dienst sinds, 1/5/10 jaar) en **proeftijd eindigt** als
  die velden bestaan. Verzin niets: alleen lagen waarvoor velden bestaan; noem de rest in het eindrapport.
- **Meldingen die opgepakt moeten worden**: elke open melding uit het belletje met een datum wordt een item op die dag in de laag
  "Te doen" (rood), met link naar de melding; zonder datum → op vandaag in een "Te doen"-strook bovenaan.
### T2 Kalender vernieuwen (`/agenda`)
- Nieuwe stijl: weergaven **Maand · Week · Lijst** (segment), filterchips per laag met kleur en aan/uit (onthouden in localStorage),
  "Iedereen / Alleen ik"-keuze blijft. Bovenaan een strook **Vandaag & deze week**: wie is er afwezig, wie is jarig, wat moet er opgepakt
  worden (aantallen + klik). Maandcellen: max 3 items + "+n meer"; klik op item = snel-paneel (gebruik het gedeelde `ZijPaneel` uit de
  paneel-run als dat bestaat, anders hetzelfde patroon), klik op dag = dagweergave (`dag/[date]` bestaat).
- Verlofoverzicht (HR) en Ziek melden / Verlof aanvragen blijven (schrijfacties = bestaande gedrag of `NogNiet` volgens de regels).
### T3 Telefoon-koppeling (abonneren via iCal-feed)
- Een **persoonlijke, geheime agenda-feed** `GET /api/agenda/feed/[token].ics` (text/calendar) met de lagen uit T1 die de gebruiker mag zien
  (respecteer `allowedHubs/allowedPages` — salaris/financiële details nooit in de feed; alleen titel/datum/korte omschrijving + link naar het
  dashboard; kandidaat-/persoonsgegevens minimaal: "Verjaardag Jan B." i.p.v. volledige gegevens).
- Token zonder schemawijziging: HMAC van userId met `AUTH_SECRET` (zoals `src/lib/session.ts` `sign`) → `<userId>.<hmac>`; geldig zolang
  de gebruiker actief is. Intrekken = later (noem in eindrapport: bij livegang een `calendarTokenVersion`-veld zodat je hem kunt resetten).
  Route moet `proxy.ts`/auth niet blokkeren voor deze publieke-maar-geheime URL (kijk hoe `/api/public` dat doet) en mag NIETS schrijven.
- UI: de knop "Koppel aan de agenda van je telefoon" opent een paneel met: de `webcal://`-link (één tik op iPhone), uitleg Android/Google
  ("Toevoegen via URL"), Outlook ("Agenda toevoegen → Van internet"), QR-code alleen als er al een QR-lib in package.json zit (anders
  overslaan), en kopieerknop. Test: token-ondertekening + ICS-opbouw (escapen, all-day events, UTC, `VTIMEZONE` Europe/Amsterdam of
  floating dates voor all-day).
### T4 @q4s.nl-werkagenda (Microsoft 365)
- Twee richtingen, allebei zonder nieuwe dependency:
  1. **Dashboard → Outlook**: dezelfde feed uit T3 abonneren in Outlook (werkt meteen; uitleg in het paneel).
  2. **Outlook → Dashboard**: eigen Outlook-afspraken tonen als laag "Mijn Outlook". Bouw `src/lib/graph-agenda.ts` met
     `GET /users/{email}/calendarView?startDateTime=&endDateTime=` via het bestaande app-token (`graph-mail.ts`), alleen-lezen, server-side,
     per ingelogde gebruiker op zijn eigen `@q4s.nl`-adres, met cache. Faalt het (geen `Calendars.Read`-permissie / 403) → laag stil uit +
     in het koppel-paneel de melding "Outlook-agenda nog niet gekoppeld — de beheerder moet `Calendars.Read` (application) toekennen in
     Azure/Entra". Test met een gemockte fetch voor 200 en 403.
- Privacy: alleen de eigen agenda van de ingelogde gebruiker, nooit die van collega's tonen (behalve vrij/bezet als later gewenst).

## Eindrapport
Per taak: commit-hash, alle lagen (bestaand/nieuw/niet mogelijk + waarom), feed-URL-vorm en wat erin staat/niet staat, Graph-status
(wat de beheerder moet aanzetten), wat `NogNiet` is, tests-aantal.
