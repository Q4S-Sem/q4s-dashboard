# Inspiratie: Databricks & Domino → Q4S v2

Bronnen (bekeken 2026-12-01): databricks.com, docs.databricks.com (Workspace UI, Navigate the workspace,
Genie One, Discover), domino.ai, docs.domino.ai (Projects, Governance, Launchers).

## Wat ze doen

### Databricks
- **Twee lagen voor twee soorten gebruikers.** De volledige *Workspace* voor bouwers, en *Genie One*: een
  vereenvoudigde UI voor business users, "zonder technische begrippen", één ingang voor dashboards, vragen
  en apps.
- **Homepage = vraag/zoekbalk bovenaan** ("Ask anything…" met modi Ask / Search), daaronder
  *Suggested* (op basis van je activiteit), *Favorited*, *Popular*.
- **Zijbalk:** ~7 vaste kernitems bovenaan (Workspace, Recents, Catalog, Jobs, Compute, Discover,
  Marketplace), daaronder gegroepeerd per domein. Slotje bij items waar je geen recht op hebt.
- **Eén "+ New"-knop** voor alles wat je kunt aanmaken (notebook, dashboard, job, upload).
- **Discover:** kaarten per bedrijfsdomein (icoon-tegel + titel + 1 regel uitleg + aantal items).
- **Uitstraling product:** wit, lichtgrijze randen, afgeronde kaarten, kleine gekleurde icoon-tegels,
  veel witruimte; merkkleur (rood) alleen voor de primaire actie.

### Domino
- **Project = de eenheid van organisatie**: alle code, data, resultaten en mensen van één stuk werk op één
  plek; alles wat eruit voortkomt blijft eraan gekoppeld.
- **Governance als ingebouwde lijn, niet achteraf:** *stages* (fases), *evidence* (bewijs, deels
  automatisch verzameld), *approvals* (wie tekent af), *gates* (actie geblokkeerd tot goedkeuring),
  *findings* (afwijkingen tot opgelost), *audit trail* (alles gelogd), *periodieke hervalidatie*.
- **Launchers:** een simpel formulier voor niet-technische gebruikers dat achter de schermen een complexe
  taak uitvoert; resultaat per mail en terug te vinden.
- **Uitstraling site:** zwarte topbalk, heel grote koppen, gecentreerde hero, één accentkleur per CTA.

## Vertaling naar Q4S v2

| Patroon | Q4S v2 |
|---|---|
| Genie One (simpele laag) | **Werkplek per rol**: HR en recruiter zien alleen hun taken; alle oude pagina's onder *Beheer* |
| Home met Ask/Search | **Home = zoek-/vraagbalk** ("Zoek kandidaat, klant, factuur…") + *Vandaag te doen* + *Recent* |
| 7 kernitems | **Zijbalk met 5 items**: Home · Kandidaten · Plaatsingen · Facturatie · Beheer |
| + New | **Eén "+ Nieuw"-knop**: kandidaat, plaatsing, upload (timesheet/factuur/cv), klant |
| Discover-kaarten | Overzichtskaarten met icoon-tegel + aantal ("Controleren · 2", "Te betalen · 9") |
| Domino Project | **Plaatsing = het dossier**: kandidaat + klant + contract + uren + verkoop- + inkoopfactuur op één plek |
| Governance: stages/evidence/approvals/gates/findings | **Facturatieweek**: Binnen → Controleren → Versturen → Betalen; timesheet + factuur = bewijs; HR-klik = goedkeuring; versturen geblokkeerd tot akkoord; afwijkingen = findings; alles in audit-log. Dit is precies de anti-sjoemel-eis |
| Periodieke hervalidatie | **Certificaten** (VCA, lascertificaten) met vervaldatum → automatisch terug in de lijst vóór verloop |
| Launchers | Eén knop voor zware taken ("Week verwerken", "CV inlezen"), resultaat als melding |

## Uitstraling (binnen de Q4S-regels)
Blijft monochroom Q4S (ink/antraciet, geen oranje, lichte zijbalk: de donkere zijbalk is eerder afgewezen).
Overnemen: veel witruimte, afgeronde kaarten met dunne rand, kleine icoon-tegels, getal groot / label klein,
één primaire knop per scherm, statuskleuren (groen/oranje/rood) alleen voor status.
Niet overnemen: marketing-hero's, paarse/oranje accenten, chat-AI als hoofdingang (zoeken eerst; AI-vragen later).
