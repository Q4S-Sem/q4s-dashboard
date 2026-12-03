# Plan: Facturatie-hub compleet vernieuwd (v2, nieuwe processen A1–A4)

Bronnen (lees eerst): `docs/processen/00-overzicht.md`, `A1-week-verwerken.md`, `A2-verkoopfactuur.md`,
mockups `mockups/v2-structuur.html` (stijl, `#v-fact`), `mockups/a1-afspraken.html`,
`mockups/a2-verzendcontrole.html`. Pure logica die al bestaat en getest is:
`src/lib/inleverritme.ts`, `src/lib/verzendcontrole.ts`, `src/lib/facturatie-flow.ts`,
`src/lib/toeslag.ts` (`computeTimesheetMoney`), `src/lib/facturatie-week.ts` (`getWeekOverview`).
Oude stash "facturatie-hub run (oude flow)" NIET gebruiken: die volgt het oude proces.

## Harde grenzen
- Alleen deze worktree (branch v2). Niet aanraken: `src/proxy.ts`, `package.json`, `vercel.json`,
  `prisma/`, `.env*`, `**/actions.ts`, businesslogica in `src/lib/**` behalve nieuwe pure helpers.
- Geen DB-writes, geen nieuwe dependencies, geen externe calls. v2 is alleen-lezen: elke actieknop
  linkt naar de bestaande pagina/actie of is in Testmodus uitgeschakeld.
- Oude pagina's blijven bestaan en bereikbaar (handmatige wegen). Niets verwijderen.
- Telefoon eerst (375px), `prefers-reduced-motion`. Stijl = v2: oranje accent, AppIcon-illustraties,
  onderstreepte tabs, cijferstrook, tabellen uit `ui/table`, `ui/button`.

## 1. Navigatie Facturatie (alleen dit blok in `src/components/nav.ts`)
Volgorde = het werk:
1. **Overzicht** `/facturatie` (de nieuwe hub, badge "verwerken")
2. **Inleveren** `/facturatie/inleveren`
3. **Uitzonderingen** `/facturatie/uitzonderingen`
4. **Versturen** `/facturatie/versturen`
5. **Betalen** `/facturatie/inkoop` (bestaand; label "Betalen", badge "ontvangen")
6. **Openstaand** `/facturatie/openstaand`
— sectie **"Meer"**: Afspraken per persoon `/facturatie/afspraken`, Verkoopfacturen
`/facturatie/verkoop`, Week verwerken (oud) `/facturatie/week-verwerken`, Bonnetjes, Kosten & winst,
Rapportage — sectie **"Beheer"**: Instellingen & regels.
Verborgen items voor `/facturatie/deze-week` (redirect naar `/facturatie`) en het dossier
`/facturatie/[placementId]/[week]` moet zijn hub houden. Rechten: `tests/nav-access.test.ts` groen
houden; nieuwe routes vallen onder de Facturatie-hub. Bewaarde rechten op `/facturatie` blijven gelden
(zet desnoods `LEGACY_HREFS` aanvullen, niets weghalen).

## 2. De oude `/facturatie`-pagina
Verplaats `src/app/(app)/facturatie/page.tsx` ongewijzigd naar `facturatie/week-verwerken/page.tsx`
(relatieve imports naar `../`). Alles wat daar werkt, blijft werken.

## 3. Nieuwe pagina's (allemaal met `?bron=echt` = echte data alleen-lezen; standaard Testmodus
met fixtures uit `facturatie-testdata.ts`, uitbreiden waar nodig; amber Testmodus-banner)
- **`/facturatie` Overzicht (hub):** kop + WeekStrip; cijferstrook (Te ontvangen · Te betalen ·
  Marge · Uitzonderingen); daaronder 5 stap-kaarten in werkvolgorde (Inleveren x/y binnen ·
  Uitzonderingen n · Versturen n klaar / n geblokkeerd · Betalen n, waarvan te laat · Openstaand €)
  met AppIcon (tray, search, send, coins, rapport), één regel status en een knop naar de stap.
  Bovenaan een "Begin hier"-balk die naar de eerste stap met werk wijst.
- **`/facturatie/inleveren` (A1):** tabel persoon · ritme (`cadansLabel`, echte data: "Elke week"
  tenzij klant `billingCycle` maandelijks → "Elke maand") · timesheet ✓/⏱ · factuur ✓/⏱.
  Blok "Herinneringen klaar voor woensdag <datum> 08:00" (wie nog niets stuurde; knop "Bekijk mail"
  toont `herinneringMail` uit `timesheet-herinnering.ts` als voorbeeld; Versturen uitgeschakeld in v2)
  + schakelaar "Ik klik zelf / Automatisch" (alleen visueel). Knop "Handmatig uploaden" → bestaand.
- **`/facturatie/uitzonderingen` (A1):** alleen weken met fouten/waarschuwingen, belangrijkste
  bovenaan, fout in gewone taal, drie knoppen: **Mail ZZP'er** (→ bestaande discrepantie-mail op het
  dossier), **Op wacht**, **Zelf oplossen** (→ dossier `row.href`). Kolom "Opgepakt door" (in v2 leeg/
  fixture). Lege staat: "Geen uitzonderingen. Alles wat binnenkwam klopte." met AppIcon audit.
- **`/facturatie/versturen` (A2):** links tabel concept-verkoopfacturen (persoon · klant · periode ·
  bedrag · controle-pill), rechts paneel **Verzendcontrole** met `verzendControle()` per geselecteerde
  factuur (selectie via `?f=<id>`, server-rendered). Fout → verstuurknop uit + "Toch versturen…" met
  notitieveld (v2: uitgeschakeld). Kop-knop "Verstuur N goedgekeurde facturen". Echte data: bouw de
  `VerzendInvoer` uit Invoice (DRAFT) + Client + Placement + goedgekeurde uren; wat niet te bepalen is
  (bv. vorigeTotalen) leeg laten → die controle valt weg.
- **`/facturatie/openstaand` (A4):** twee kolommen: **Te ontvangen** per klant (open verkoop, te laat
  eerst) en **Te betalen** per ZZP'er (`payableReceivedInvoices()`, vervalt eerst), met totalen.
- **`/facturatie/afspraken`:** lijst actieve plaatsingen → kaart per persoon zoals mockup
  `a1-afspraken.html` tab "Afspraken per persoon": tarief, overuren (otFromHours/ot1Hours/overtime*),
  toeslagen uit `sideSurcharges()` in gewone taal, km, uitzonderings-vinkjes (alleen-lezen in v2),
  rekenvoorbeeld van de laatste week via `computeTimesheetMoney` als er data is.

## 4. Pure helpers + tests (TDD)
Nieuwe pure functies in `src/lib/facturatie-flow.ts` met tests in `tests/facturatie-flow.test.ts`:
`stapStatus(...)` (welke stap heeft werk, voor "Begin hier") en `afspraakRegels(placement)` (plaatsing
→ leesbare regels `{label, waarde, groep}`), plus wat nodig is voor de pagina's.

## Verify (alles groen)
`npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`
Niet committen, niet pushen, geen `npm run build`. Eindig met gewijzigde bestanden + 1 regel per pagina.
