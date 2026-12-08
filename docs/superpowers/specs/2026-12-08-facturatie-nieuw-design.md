# Facturatie nieuw — design (v2)

Datum: 8 december 2026 · Branch: `v2` (alleen GitHub, geen Vercel) · Mockup: `mockups/facturatie-nieuw.html`

## Doel
Facturatie gaat van 12+ pagina's naar **5**. HR werkt de hele week op één scherm af: van urenstaat
tot betaling. Wat klopt gaat vanzelf door; een mens ziet alleen uitzonderingen.

## Vast (niet opnieuw ontwerpen)
- Layout van v2: home met AppIcon-tegels, binnen een app een zijbalk met alleen die app's pagina's,
  werkplek-kiezer, "+ Nieuw", Databricks-oranje accent (`brand-*`), witte zwevende panel.
- Database en `src/lib` rekenregels blijven. v2 is alleen-lezen (`ALLEEN_LEZEN` in `src/proxy.ts`);
  geen migraties, testdata uit `src/lib/facturatie-testdata.ts`.
- Rechten: hub "Facturatie" via `AppUser.allowedHubs` (bestaat).

## Pagina's (zijbalk, in deze volgorde)
| # | Route | Pagina | Vervangt |
|---|---|---|---|
| 1 | `/facturatie` | **Deze week** | Overzicht, Inleveren, Uitzonderingen, Versturen, Betalen, Week verwerken (oud), deze-week |
| 2 | `/facturatie/facturen` | **Facturen** | Verkoopfacturen (+personen), Inkoop (+personen, declaraties), Bonnetjes |
| 3 | `/facturatie/openstaand` | **Openstaand** | Openstaand, herinnering |
| 4 | `/facturatie/afspraken` | **Afspraken** | Afspraken per persoon, Instellingen & regels (facturatie-deel) |
| 5 | `/facturatie/cijfers` | **Cijfers** | Rapportage, Kosten & winst |

Detailpagina's blijven als drill-down (geen zijbalk-item): de bestaande factuurdetails
(`/facturatie/verkoop/[id]`, `/facturatie/inkoop/[id]`, `/facturatie/inkoop/declaraties/[id]`) en de week per
persoon (`/facturatie/[placementId]/[week]`, = het controle-paneel). Oude routes redirecten naar hun nieuwe pagina.

## 1. Deze week
- Kop: titel, uitleg in één zin, weekkiezer (`week-nav`), knop **Uploaden**.
- **4 stappen** als één balk met tellers; klik = lijst eronder (`?stap=`). Standaard opent de eerste stap
  met werk (`eersteStap(stapStatus(...))`).
  | Stap | Teller | Lijst | Bron |
  |---|---|---|---|
  | Binnen | `ontvangen / verwacht` + voortgangsbalk | wie mist, ritme, laatst ontvangen | `inleverStand`, `inleverritme` |
  | Controleren | aantal uitzonderingen (+ "n automatisch goed") | reden in gewone taal, bedrag, wie pakt op | `uitzonderingen`, `facturatie-checks` |
  | Versturen | aantal klaar + totaal | per klant/persoon, periode, bedrag, controle-label | `verzendcontrole`, `verdeelWeek` |
  | Betalen | aantal nu te betalen + totaal | afspraak, vervaldatum, reden | `zzp-betalen.betaalAdvies` |
- Bulkknop rechtsboven in de lijst: "Verstuur n facturen" / "SEPA-bestand maken (n)"; rijen met
  vinkjes, standaard aan. Rood (fout/blokkade) is niet aanvinkbaar.
- Uitzondering: knoppen **Mailen · Op wacht · Aanpassen**; kolom "Wie" = **Oppakken** of naam.
  "Aanpassen" opent de bestaande drawer (document links, velden rechts, notitie verplicht bij handmatig
  goedkeuren, logregel).

### Contractcontrole (kern van Controleren)
Elke ZZP-factuur moet kloppen met het contract dat de ZZP'er met Q4S is aangegaan én met de getekende
urenstaat. Motor bestaat: `evaluateFacturatieWeek()` (`src/lib/facturatie-checks.ts`) → `checks[]`
(33 punten: timesheet, factuur, match, contract, fraude; level ok/warn/error) + `comparison[]`
(urenstaat ↔ factuur ↔ contract per punt, `ok=false` = rood). Tarieven uit het contract via
`contract-tarieven.ts` (art. 6: dag-, overuur-, za/zo-, shift-, offshore-, km-tarief).
- Eén `error` = week staat in Controleren met een **foutmelding**; niets gaat door naar Versturen of Betalen.
- Controle-paneel = de pagina `/facturatie/[placementId]/[week]` (opent via **Aanpassen** of klik op de rij):
  - kop: persoon · klant · week + telling "n fouten · n let op · n in orde" + wie heeft hem opgepakt;
  - links het document met tabs **Factuur · Urenstaat · Contract**, afwijkende waarde gemarkeerd;
  - rechts **Vergelijking** (`comparison`): Punt | Urenstaat | Factuur | Contract, foute cel rood;
  - daaronder **Wat er niet klopt**: per `error`/`warn` de titel + uitleg met de getallen en de **bron**
    (urenstaat / contract art. x / klantprofiel), fouten eerst;
  - notitieveld (verplicht bij handmatig goedkeuren, gaat in de logregel);
  - onderbalk, 4 gelijke knoppen: **Mail [persoon] de afwijking · Op wacht · Waarden aanpassen · Toch goedkeuren**.
- Groen (`status KLAAR`, geen `error`) gaat automatisch door; die verschijnen niet in de lijst, alleen in de teller.

## 2. Facturen
Eén lijst: verkoop, inkoop (ZZP), bonnetjes. Zoeken (nummer/klant/persoon) + filters soort, status, periode.
Knoppen: **Excel naar OneDrive**, **Handmatige factuur**. Klik = factuurdetail. Bron: `facturatie-lijsten`,
`factuuroverzicht`.

## 3. Openstaand
4 kerncijfers (te ontvangen, te laat, te betalen, saldo 30 dagen) + twee lijsten naast elkaar:
klanten → ons (acties **Bellen · Herinnering**), wij → ZZP'ers (link naar Deze week › Betalen).
Knop **Bankafschrift inlezen** (`camt053` + `bank-matching`). Bron: `groepeerOpenstaand`, `openstaandTotaal`.

## 4. Afspraken
Tabel per persoon (schakelaar per klant): inleverritme, inkoop/verkoop-tarief, bijzonderheden
(overuren, toeslagen, btw verlegd), betaalafspraak. Klik = afsprakenkaart (`afspraakRegels`,
`afspraakVinkjes`). Kaart "Voorstel" bij ≥2× dezelfde handmatige correctie: **Negeren · Afspraak maken**.

## 5. Cijfers
4 kerncijfers (omzet, marge, uren, bedrijfskosten) + grafiek omzet/marge per maand + Excel-knop.
Bron: `marge-overzicht`, `dashboard-analytics`, `kosten`.

## UI-regels (eigenaar, prio)
- **Knoppen altijd exact uitgelijnd:** in tabellen staat elke actie in een eigen kolom, vaste volgorde
  over alle rijen, ontbrekende actie = lege cel, knoppen vullen hun cel (gelijke breedte), kop "Acties".
  Nooit een wisselend aantal knoppen in één cel.
- Elke knop: icoon + kort werkwoord. Primaire actie oranje, maximaal één per lijst.
- Bedragen rechts uitgelijnd, monospace cijfers.
- Telefoon: kolommen 2-3 verbergen (`hm`), stappenbalk 2×2.
- Handmatig blijft altijd kunnen (regel onder elke lijst), elke wijziging met logregel.

## OneDrive
Alles wat Facturatie maakt (verkoop-pdf, SEPA, bankafschrift, Excel-export) gaat ook naar
`Dashboard/<categorie>` via `cloud.mirrorToCloud`; Excel alleen op knop naar `Dashboard/Exports`.
Nieuwe `CLOUD_FOLDERS`-categorieën: Verkoopfacturen, Betalingen, Exports. Map-naam `Dashboard` bij livegang
(nu `DEFAULT_ROOT_FOLDER = "Q4S Dashboard"`).

## Testen
- Pure regels hebben tests (`tests/facturatie-flow.test.ts`, `verzendcontrole`, `zzp-betalen`).
- Nieuw: één test voor de stap-telling van Deze week inclusief Betalen.
- Gate per commit: `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`.
- Visueel: headless screenshot per pagina + crop-controle op uitlijning van knoppen.

## Bij livegang nodig (database)
`Contract.zzpBetaalSoort`, `Contract.tegenhoudenBijKlantTeLaat` (A3); verder geen schemawijzigingen.

## Buiten scope
Andere apps (Recruitment, Gegevens, …) krijgen elk een eigen design. SnelStart-koppeling blijft zoals hij is.
