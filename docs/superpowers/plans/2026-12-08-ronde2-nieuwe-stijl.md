# Plan: ronde 2 nieuwe stijl (certificeringen, kandidaten-schermen, contracten, evaluaties, agenda)

Datum: 2026-12-08 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context
Ronde 1 (`docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md`) is af en goedgekeurd: Klanten, Medewerkers,
Plaatsingen, Kandidaten hebben de nieuwe lijst + dossier-stijl. Alle regels en de referentie-implementatie uit dat plan
gelden hier ONGEWIJZIGD (lees het eerst). Gedeelde bouwstenen: `src/lib/lijst.ts`, `src/components/ui/lijst.tsx`
(`Initiaal`, `Pil`, `Weergaven`, `Eigenschap`, `Kpi`, `KpiStrook`, `Sectie`, `Tijdlijn`, `SECTIE_*`). Hergebruik die;
voorbeelden: `src/app/(app)/klanten/KlantenTable.tsx`, `src/app/(app)/medewerkers/`, `src/app/(app)/plaatsingen/`.

Beslissingen van de eigenaar:
- Kandidaten-Excel moet WEG (privacy). Schrijf-acties die al bestonden (beoordeling/beschikbaarheid/interview kiezers)
  mogen blijven zoals ze zijn (niet grijs maken).

## Taken (commit per taak, zelfde gate als ronde 1; nooit pushen; nooit `git -C`; nooit `.env` lezen)
### T0 Kandidaten-Excel weg
`src/app/(app)/kandidaten/KandidatenTable.tsx`: Excel-knop in de kop en in de bulkbalk weg; `naarCsv` voor kandidaten en zijn
test verwijderen als die nergens anders gebruikt wordt. Selectie mag blijven als er nog een andere bulk-actie is, anders ook weg.
### T1 Certificeringen (`/certificeringen`, `[consultantId]`, `cert/[certId]`)
Nu: 3 StatCards + "mappen per medewerker" (grote rijen met mapicoon). Nieuw: lijst in de nieuwe stijl met weergaven
Alle · Verloopt binnenkort (≤ 60 d) · Verlopen · Zonder certificaten (met aantallen), zoek met `/`, kolommen: medewerker
(Initiaal + functie), aantal certificaten, eerstvolgende vervaldatum (pil groen/amber/rood met "over 12 d"/"7 d verlopen"),
soorten (korte chips, max 3 + "+n"), laatste wijziging. Snel-paneel: certificaten van die persoon met vervalstatus + "Open map".
`[consultantId]` = dossier-opzet (kop + KPI-strook + tabel certificaten + rail met persoonsgegevens/documentstatus).
`cert/[certId]` = zelfde kop/rail-opzet. Uploaden/toevoegen = `NogNiet` als het een POST is.
### T2 Kandidaten: "Binnen (24 uur)" (`TalentpoolVandaag.tsx`, stap 1 van de werving) en `/kandidaten/beschikbaar`
Zelfde lijst-stijl als `/kandidaten/alle` (hergebruik `KandidatenTable`/bouwstenen waar het past). Werving-flow-balk behouden.
### T3 Contracten (`/contracten` + `[id]`)
Lijst + dossier in de nieuwe stijl. Weergaven op basis van wat de data heeft (bv. Alle · Concept · Te tekenen · Getekend · Loopt af).
Behoud `nieuw/`, `blanco/`, `timesheet/`, `print/` (alleen de links/knoppen ernaartoe stylen, die pagina's zelf niet herbouwen).
### T4 Evaluaties (`/evaluaties` + `[id]`)
Lijst + detail in de nieuwe stijl. Behoud `inlener/`, `vcu/`, `sjabloon/`, `nieuw/`, `print/`, `bewerken/` (links behouden).
### T5 Agenda (`/agenda`, `taken/`, `afwezigheid/`, `[id]`)
De kalender zelf NIET herbouwen (alleen kop/werkbalk in de nieuwe stijl: titel, segment-knop voor weergaven, knoppen rechts).
`taken/` en `afwezigheid/` worden lijsten in de nieuwe stijl. `[id]` = detail met kop + rail.

## Eindrapport
Per taak: commit-hash, wat staat waar, wat is weggelaten en waarom, tests-aantal. Routes moeten 307 geven (niet 500).
