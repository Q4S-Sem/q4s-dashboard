# Plan: Facturatie ronde 3 — facturen splitsen, controle-pagina, afspraken per persoon

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context (lees eerst)
- Vorige plannen: `docs/superpowers/plans/2026-12-08-facturatie-nieuw.md`, `2026-12-08-lijsten-nieuwe-stijl.md`,
  `2026-12-08-ronde2-nieuwe-stijl.md`. ALLE harde regels uit `lijsten-nieuwe-stijl.md` gelden hier ongewijzigd
  (alleen-lezen v2 → schrijf-acties = `NogNiet`; geen nieuwe deps/migraties; nooit `.env` lezen; commit per taak vanuit
  repo-root, nooit `git -C`, nooit pushen; gate `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`;
  routes moeten 307 geven, niet 500; uitlijning actieknoppen in vaste cellen is prio).
- Facturatie draait op testdata (`src/lib/facturatie-testdata.ts`) met `BronSchakelaar` Test/Echte gegevens + `TestmodusBalk`
  (`src/app/(app)/facturatie/TestBron.tsx`). Behoud dat mechanisme op elke pagina die je aanraakt.
- Facturen MOETEN kloppen met het contract van de ZZP'er: checks in `src/lib/facturatie-checks.ts` (`evaluateFacturatieWeek`),
  `src/lib/contract-tarieven.ts`. Bij afwijking een foutmelding die precies toont WAT niet klopt (verwacht vs. gevonden).
- Bestaande pagina's/onderdelen om te hergebruiken (niet dupliceren): `facturatie/page.tsx` + `DezeWeekLijsten.tsx` (Deze week),
  `facturatie/[placementId]/...` (weekpagina per persoon = de controlepagina met sticky balk Mail/Op wacht/Waarden aanpassen/
  Toch goedkeuren), `UploadPaneel.tsx`, `facturen/page.tsx` + `src/lib/facturatie-lijsten.ts` (`filterFacturen`, `FactuurRij`),
  `bonnetjes/`, `inkoop/`, `verkoop/`, `afspraken/page.tsx`, `src/lib/zzp-betalen.ts`, `src/lib/facturatie-flow.ts`.
- Nieuwe stijl-bouwstenen: `src/components/ui/lijst.tsx`, `src/lib/lijst.ts`; voorbeeld `src/app/(app)/klanten/KlantenTable.tsx`
  en het klantdossier `src/app/(app)/klanten/[id]/(dossier)/`. Navigatie in `src/components/nav.ts`.

## Wens van de eigenaar (letterlijk samengevat)
1. "Facturen" splitsen: **Inkoop** (facturen van de freelancers die wij ontvangen) en daar **tegenover** de **Verkoop**
   (onze facturen aan de klant voor dezelfde persoon/periode), plus een aparte pagina **Bonnetjes** (die komen hier ook binnen).
2. Bij "Deze week": je ziet wat binnen is; je kunt op de **factuur** en de **timesheet** klikken (document openen), ze
   **aanpassen** als dat nodig is en **uploaden** als iets niet goed binnenkwam. Eén mooie pagina waar je alles ziet wat **mis**
   is gegaan, met de knop **"vraag de freelancer om aan te passen"** óf **"wij passen het zelf aan in het dashboard"**.
3. **Afspraken** veel strakker: eerst een lijst van **personen**, klik → een pagina per persoon met **alles** wat in de
   afspraken met een freelancer/detacheringsbureau kan voorkomen.

## Taken
### T1 Facturen gesplitst (menu + pagina's)
- Menu Facturatie wordt: Deze week · Inkoop · Verkoop · Bonnetjes · Openstaand · Afspraken · Cijfers
  (`/facturatie/facturen` → redirect naar `/facturatie/inkoop`; pas `next.config.ts`-redirects/`nav.ts`/rechten-migratie aan zodat
  bewaarde rechten blijven werken; de verborgen items `verkoop`/`inkoop` worden zichtbaar, check dat de bestaande routes daar
  niet botsen — als `/facturatie/inkoop` en `/facturatie/verkoop` nu al pagina's zijn, vervang die door de nieuwe lijsten en
  behoud hun functies).
- **Inkoop**: lijst in de nieuwe stijl (weergaven: Alle · Te controleren · Afwijking · Goedgekeurd · Te betalen · Betaald, zoek `/`,
  sorteren, snel-paneel). Elke rij toont **de tegenhanger**: kolom "Verkoop" met het verkoopfactuurnummer + bedrag voor dezelfde
  plaatsing/periode, en **marge** (verkoop excl. btw − inkoop excl. btw); ontbreekt de verkoop → grijze "nog geen verkoop".
  Snel-paneel: inkoop links / verkoop rechts naast elkaar (uren, tarief, bedrag), contract-check (✓/✗ per regel met verwacht vs.
  gevonden), knoppen document openen.
- **Verkoop**: spiegelbeeld (kolom "Inkoop" = tegenhanger + marge), weergaven Concept · Te versturen · Verzonden · Te laat · Betaald.
- **Bonnetjes**: eigen lijst (weergaven Nieuw · Toe te wijzen · Doorbelasten · Verwerkt), kolommen leverancier, persoon/plaatsing,
  datum, bedrag, doorbelasten ja/nee, status; snel-paneel met het bonnetje (preview als er een bestand is). Inlezen/toewijzen = `NogNiet`.
- Pure koppel-logica (inkoop↔verkoop matchen op plaatsing+periode, marge) in `src/lib/factuur-koppel.ts` + `tests/factuur-koppel.test.ts`.
### T2 Controle-pagina "Wat moet er gebeuren"
- Op "Deze week": de stap-tegels blijven, maar onder **Controleren** komt een duidelijke lijst **"Afwijkingen"**: per persoon wat er
  mis is (in mensentaal, bv. "Tarief op factuur € 52,00 — contract € 49,50 (+ € 2,50/u)", "Uren factuur 42 — timesheet 40",
  "IBAN wijkt af van dossier", "Timesheet ontbreekt"), met in vaste kolommen: **Factuur** (open), **Timesheet** (open),
  **Uploaden** (opnieuw), **Vraag aanpassing** (opent een mailconcept naar de freelancer met de afwijkingen erin — tonen als concept,
  NIET versturen; in v2 = `NogNiet` voor het versturen zelf), **Zelf aanpassen** (naar de weekpagina in bewerkmodus).
- Rij-klik → de bestaande weekpagina per persoon (`/facturatie/[placementId]/...`). Maak die pagina strakker in de nieuwe stijl:
  links de documenten (factuur + timesheet naast elkaar of als tabs, inline preview), rechts een rail met de checks (✓ groen, ✗ rood
  met verwacht vs. gevonden) en de velden die je kunt aanpassen; sticky actiebalk blijft (Mail freelancer · Op wacht ·
  Waarden aanpassen · Toch goedkeuren met verplichte notitie).
- De tekst per afwijking komt uit één pure functie (`src/lib/afwijking-tekst.ts` + test) gevoed door de bestaande check-resultaten.
### T3 Afspraken per persoon
- `/facturatie/afspraken`: lijst van **personen** (freelancers/ZZP + via bureau) in de nieuwe stijl: naam, klant, soort (ZZP /
  bureau / eigen personeel), tarief inkoop/verkoop, betaaltermijn, inleverritme, signaal "afspraak onvolledig". Weergaven:
  Alle · ZZP · Via bureau · Onvolledig.
- Klik → `/facturatie/afspraken/[placementId]` (dossier-opzet: kop + rail + secties) met ALLE afspraken die bij detachering /
  ZZP / bureaus voorkomen, gegroepeerd. Toon wat er in de data al bestaat (Placement-tarieven + alle toeslagen
  weekday/weekday2/saturday/sunday/offshore/shift/weekend, overuren-drempels `otFromHours`/`ot1Hours`, all-in, rateUnit, kilometers/
  reiskosten, declaraties, BTW verlegd, factuurperiode/billingCycle van de klant, betaaltermijn, inleverritme, PO-nummer,
  contract-documenten, IBAN/G-rekening als die velden bestaan) en zet wat nog niet in de data zit als lege regel met "nog niet
  vastgelegd" zodat zichtbaar is wat ontbreekt: bv. G-rekening/WKA-percentage, inlenersbeloning, VAR/modelovereenkomst-nummer,
  verzekeringen (BAV/AVB), opzegtermijn, concurrentie-/relatiebeding, vakantie/feestdagen-regeling, kost & inwoning, gereedschap/PBM.
  Zoek per veld in `prisma/schema.prisma` wat echt bestaat; verzin geen data. Bewerken = link naar bestaande bewerkpagina of `NogNiet`.
- Pure groepering/compleetheid in `src/lib/afspraken-overzicht.ts` + test.

## Eindrapport
Per taak: commit-hash, wat waar staat, wat `NogNiet` is, wat weggelaten en waarom, tests-aantal. Lijst van "nog niet vastgelegd"-velden.
