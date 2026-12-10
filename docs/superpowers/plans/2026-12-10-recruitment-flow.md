# Recruitment — één heldere flow voor de recruiter

Eigenaar (2026-12-10, letterlijk samengevat): haal "WNS+Deta vast" weg; alleen een mooi overzicht waar de
recruiter ziet hoe alles ervoor staat. "Binnen (24 uur)" moet weg → wordt **Beoordelen**. Alle cv's
(website + e-mail) komen daar binnen, maar er is al een filter overheen gegaan of het een
Nederlandse/EU-persoon is, zodat de recruiter die stap niet meer hoeft te doen. Zij leest/bekijkt het cv en
beoordeelt met een knop of het goed genoeg is voor de talentpool. Goed → talentpool, daar houden we de
mensen. Komt er een vacature, dan zoekt een AI in de talentpool matches. Goed genoeg → in de pipeline,
daar afgehandeld. Alles afgehandeld → "Geplaatst" → komt bij Plaatsingen en op de Contracten-pagina, waar
we alles in orde maken. "Verzin en bouw zelf nog prachtige ideeën eromheen om het proces soepeler,
sneller en gestructureerder te maken."

**De flow (één richting, vijf stappen):**
`Binnen (gefilterd) → Beoordelen → Talentpool → Match op vacature → Pipeline → Geplaatst → Plaatsing + Contract`

## Harde regels (gelden voor elke taak)
- Branch `v2` is ALLEEN-LEZEN (`ALLEEN_LEZEN` in `src/proxy.ts`). Schrijfacties tonen als `NogNiet`
  (`src/app/(app)/facturatie/TestBron.tsx`). GEEN migraties, GEEN schemawijziging, GEEN nieuwe dependencies.
- Hergebruik: `src/lib/eu-herkomst.ts` (EU/BUITEN_EU/ONBEKEND), `CANDIDATE_RATINGS` (`src/lib/domain.ts`),
  `src/lib/kandidaten-lijst.ts`, `src/lib/binnen-lijst.ts`, `src/lib/ai-match.ts` + `VacancyMatch`,
  `src/lib/candidate-dedupe.ts`, de CRM-pipeline (`src/app/(app)/crm`, `vast/pipeline`), `src/components/ui/lijst.tsx`,
  `lijst-shell.tsx`, `zij-paneel.tsx`. Stijl = lijst + snelpaneel + dossier (zie `2026-12-08-lijsten-nieuwe-stijl.md`).
- Nooit automatisch mailen naar kandidaat/klant: alleen concept tonen + kopiëren.
- Buiten-EU wordt nooit gewist: aparte map met aantal, terug te zetten.
- Salaris/tarief alleen voor beheerders (`••••`). Geen Excel-export van kandidaten.
- Actieknoppen exact uitgelijnd: vaste cellen, vaste volgorde, lege cel als de actie ontbreekt.
- UI Nederlands. Elke pure functie (filter, telling, volgorde) krijgt een test in `tests/`.
- Gate: `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`.

## T1 — Menu + Overzicht (het "hoe staat alles ervoor"-scherm)
- `src/components/nav.ts`: Recruitment-menu wordt plat: **Overzicht · Beoordelen · Talentpool · Pipeline ·
  Geplaatst**. Sectie "WNS+Deta vast" en "Binnen (24 uur)" weg uit het menu (routes `/vast*` blijven bestaan
  en redirecten niet kapot; het spoor VAST wordt een filterchip "Vast" in Beoordelen/Talentpool/Pipeline
  i.p.v. een eigen menu). "Geplaatst" linkt naar Plaatsingen gefilterd op recent.
- `/recruitment` (Overzicht) volledig nieuw:
  1. **Trechter** bovenaan, 6 tegels met pijl ertussen, klikbaar: Binnen deze week (+ "x buiten EU apart
     gezet") → Te beoordelen → Talentpool (goed) → Gematcht op open vacatures → In pipeline (per fase) →
     Geplaatst deze maand.
  2. **Nu doen** (links, breed): wachtrij met wat vandaag actie vraagt, gesorteerd op urgentie — cv's die
     > 2 werkdagen op beoordeling wachten (rood), pipeline-kaarten zonder beweging > 5 dagen, open
     vacatures zonder match, interviews vandaag/morgen. Elke regel één knop naar de juiste plek.
  3. **Pipeline per fase** (rechts) als horizontale balkjes + doorlooptijd (gem. dagen binnen → geplaatst).
  4. **Vacatures die kandidaten nodig hebben** (rechts onder): open vacatures met #matches in de pool.
- Pure logica in `src/lib/recruitment-overzicht.ts` + `tests/recruitment-overzicht.test.ts`.

## T2 — Beoordelen (vervangt "Binnen (24 uur)")
- Route `/kandidaten` (projecten) wordt "Beoordelen"; `/vast` → zelfde scherm met chip Vast.
- Instroom = alle kandidaten met rating `ONBEKEND` uit website + e-mail + handmatig, **na** het EU-filter:
  `BUITEN_EU` gaat automatisch naar de map "Buiten EU" (tab met aantal, terug te zetten); `ONBEKEND`
  herkomst blijft in de wachtrij met een grijs label "herkomst onbekend".
- Scherm in twee kolommen (volle breedte): links de lijst/wachtrij (oudste eerst, wachttijd zichtbaar),
  rechts het **cv inline** (bestaande cv-viewer/pdf) met kerngegevens erboven (vakgebied, locatie,
  certificaten, beschikbaarheid, bron).
- Drie grote knoppen, vaste plek: **Goed → talentpool** (`GOED`) · **Twijfel** (`REDELIJK`) · **Niet
  geschikt** (`NIET_MEER`). Na een klik direct de volgende. Sneltoetsen 1/2/3 en J/K (volgende/vorige).
  In v2: knoppen tonen `NogNiet`, navigatie werkt.
- Ideeën die we meteen meenemen:
  - **Dubbel-melding** via `candidate-dedupe.ts` ("lijkt op X, al in de pool").
  - **AI-voorzet** (alleen als hulp, nooit automatisch beslissen): 1 regel "past bij vakgebied X, 2 open
    vacatures" uit de deterministische laag van `ai-match.ts` (geen externe AI-call nodig).
  - **Concept-afwijsbericht** (kopiëren, nooit automatisch sturen).
- Pure logica in `src/lib/beoordelen.ts` (wachtrij, volgorde, wachttijd, map-indeling) + test.

## T3 — Talentpool + AI-match op vacature
- Talentpool (`/kandidaten/alle`) krijgt bovenaan een vacaturekiezer "Zoek voor vacature…". Gekozen → de
  pool wordt gerangschikt met `ai-match.ts` (score + 1 zin waarom), beste eerst; knop **In pipeline** per
  rij (vaste cel). Zonder AVG-veilige sleutel: de gratis deterministische laag.
- Vanaf de vacature (Online → vacature) een knop "Zoek kandidaten" die hier landt met de vacature gekozen.
- Idee: **Beschikbaarheidscheck** — rij-label "laatst gesproken > 90 dagen" + concept-berichtje kopiëren.

## T4 — Pipeline → Geplaatst → Plaatsing + Contract
- Pipeline-kaart krijgt in de laatste fase de knop **Geplaatst**. Die opent een korte stap-wizard (zijpaneel,
  vergrootbaar): 1) bevestig kandidaat, klant, vacature, startdatum, tarief (tarief `••••` voor
  niet-beheerders) → 2) maakt Plaatsing → 3) opent Contracten "Nieuw contract → Overeenkomst van opdracht"
  **vooraf ingevuld** met die gegevens (querystring/prefill, bestaande `ContractForm`).
- In v2: stap 2 is `NogNiet`; stap 3 (vooraf ingevuld formulier openen) werkt wél, zodat de flow te zien is.
- Checklist "alles in orde" op de plaatsing: contract getekend, certificaten geldig, eerste timesheet —
  hergebruik bestaande velden, geen nieuwe.

## Volgorde
Na de Agenda (BACKLOG 5). Eén taak per run, na elke run tonen. T1+T2 mogen samen (zelfde menu).
