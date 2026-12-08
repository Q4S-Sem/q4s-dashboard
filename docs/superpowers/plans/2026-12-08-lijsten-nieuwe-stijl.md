# Plan: lijsten + dossiers in de nieuwe stijl (Medewerkers, Plaatsingen, Kandidaten)

Datum: 2026-12-08 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Doel
De eigenaar keurde `mockups/lijst-en-dossier.html` goed en de bouw daarvan voor **Klanten** (commit `1e6919d`).
Zet nu **Medewerkers**, **Plaatsingen** en **Kandidaten** (lijst + dossier) in exact dezelfde stijl en werkwijze.

## Referentie-implementatie (EERST lezen, daarna kopiëren qua aanpak)
- Lijst: `src/app/(app)/klanten/page.tsx` (data, randloos via `-mx-4 -my-6 sm:-mx-6 lg:-mx-8`) + `src/app/(app)/klanten/KlantenTable.tsx`
  (kop met titel+aantal en Excel/+-knop, `Weergaven` met aantallen, zoekbalk met `/`-sneltoets, sorteerbare koppen met pijl,
  checkbox-selectie + zwarte bulkbalk met Excel, rij-klik = snel-paneel rechts, dubbelklik = dossier, hover-acties in vaste cellen).
- Pure logica + test: `src/lib/klanten-lijst.ts` + `tests/klanten-lijst.test.ts`.
- Bouwstenen: `src/components/ui/lijst.tsx` (`Initiaal`, `Pil`, `Weergaven`, `Eigenschap`) — HERGEBRUIKEN, niet kopiëren.
- Dossier: `src/app/(app)/klanten/[id]/(dossier)/layout.tsx` (kop met Initiaal groot, naam, meta, Pil, acties rechts, `⋯`-menu
  via `<details>`, `DossierTabs`, eigenschappen-rail rechts 340px) + `page.tsx` (KPI-strook `gap-px bg-ink-200`, secties met
  `Sectie`, tabel in `rounded-[10px] border`, tijdlijn).
- Mockup: `mockups/lijst-en-dossier.html` (open `?v=lijst`, `?v=peek`, `?v=dossier`).

## Globale regels (hard)
1. v2 is ALLEEN-LEZEN (`ALLEEN_LEZEN` in `src/proxy.ts`, niet aanpassen). Elke schrijf-ingang die je nieuw in beeld zet
   (toevoegen, verwijderen, status wijzigen) = `NogNiet` uit `src/app/(app)/facturatie/TestBron.tsx`. Bestaande links naar
   `/x/nieuw` of `/x/[id]/bewerken` mogen blijven (dat zijn GET-pagina's).
2. Geen nieuwe dependencies, geen DB-migraties, geen schema-wijzigingen. Lees nooit `.env*`.
3. Bestaande functionaliteit NIET kwijtraken: alles wat nu op een lijst/dossier-overzicht staat (filters, kolommen die werk doen,
   links naar andere pagina's, waarschuwingen zoals verlopen certificaten/documenten, CV-weergave, pipeline-acties) moet terugkomen —
   in de rail, een sectie, een kolom, een weergave of het snel-paneel. Twijfel = behouden. Schrijf in je eindrapport per pagina
   wat je waar hebt neergezet en wat je bewust hebt weggelaten.
4. Tabbladen (`DossierTabs`) en hun sub-pagina's blijven bestaan; alleen layout + overzichtspagina + lijst worden herbouwd.
   Andere sub-pagina's alleen aanraken als de nieuwe layout ze anders breekt.
5. Uitlijning is prio van de eigenaar: actieknoppen in tabellen altijd in vaste kolommen/cellen, lege cel als actie ontbreekt.
6. Nederlands in UI, Nederlandse commentaren zoals in de bestaande code. Nullen/lege waarden lichtgrijs (`text-ink-300`), bedragen
   rechts + `tabular-nums`.
7. Persoonsgegevens: toon niets extra's dat nu niet al zichtbaar is (bv. telefoonnummer kandidaten zit achter `PhoneReveal` — zo laten).
8. Per taak: `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`, dan `git add` + `git commit`
   (vanuit de repo-root, NOOIT `git -C`). NOOIT pushen. Als tsc klaagt over `.next/types`: `npx next typegen` en opnieuw.
9. Pure logica (filters/weergaven/status/sortering per lijst) in `src/lib/<x>-lijst.ts` met één testbestand `tests/<x>-lijst.test.ts`.
   Als iets generiek blijkt (bv. `sinds`, `domein`, `naarCsv`-achtig) mag je het uit `klanten-lijst.ts` hergebruiken of verplaatsen
   naar een gedeeld `src/lib/lijst.ts` — dan klanten-imports bijwerken.

## Taken
### T1 Medewerkers
- Lijst `/medewerkers`: weergaven bv. Alle · Aan het werk · Beschikbaar · Documenten verlopen (kies op basis van wat de data
  en de huidige pagina al tonen). Kolommen: naam (Initiaal + functie eronder), status-Pil, huidige klant, certificaten/documenten-
  signaal, laatste activiteit. Snel-paneel: kerngegevens + huidige plaatsing + documentstatus + "Open dossier".
- Dossier `/medewerkers/[id]`: zelfde kop/tabs/rail-opzet; overzicht = KPI-strook + lopend werk + tijdlijn/documenten.
### T2 Plaatsingen
- Lijst `/plaatsingen` (nu `page.tsx` 304 regels + `PlaatsingenList.tsx`): weergaven bv. Actief · Loopt af (≤ 4 weken) · Gestopt.
  Kolommen: medewerker, klant, functie, tarief inkoop/verkoop + marge, start/eind. Snel-paneel met tarieven en contract/uren-status.
  Behoud `?client=` filter (klanten linken ernaar) en de bestaande Excel-export als die er is.
- Dossier `/plaatsingen/[id]`: idem opzet; rail = tarieven, toeslagen, periode, klant, medewerker.
### T3 Kandidaten
- Lijst: `kandidaten/page.tsx` is een dunne wrapper; volg de echte lijst (`AlleKandidaten.tsx`, `TalentpoolVandaag.tsx`,
  `KandidatenFilters.tsx`, `alle/`, `beschikbaar/`). Behoud de werving-flow en pipeline-acties. Zelfde lijst-stijl + snel-paneel.
- Dossier `/kandidaten/[id]`: idem opzet; rail = contact (via PhoneReveal), beschikbaarheid, certificaten, rating.

## Visuele controle
Start GEEN eigen dev-server (er draait er al één op http://localhost:3000, inloggen is nodig, dus je kunt hem niet zelf bekijken).
Hermes controleert visueel na afloop. Zorg dat elke pagina server-side zonder fouten rendert: na elke taak
`curl -s -o NUL -w "%{http_code}" http://localhost:3000/<route>` moet 307 (naar login) geven, niet 500.

## Eindrapport
Per taak: commit-hash, wat staat waar, wat is weggelaten en waarom, tests-aantal.
