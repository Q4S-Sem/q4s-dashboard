# Plan: Contracten — mappenstructuur, vervalmeldingen, strakke layout (nieuw / blanco / lijst)

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context (lees eerst)
- ALLE harde regels uit `docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md` gelden (alleen-lezen v2 → schrijf-acties
  `NogNiet`; geen deps/migraties/schema-wijzigingen; nooit `.env`; commit per taak vanuit repo-root, nooit `git -C`, nooit pushen;
  gate `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`; routes 307 niet 500; actieknoppen in
  vaste cellen). Bouwstenen `src/components/ui/lijst.tsx`, `src/lib/lijst.ts`; voorbeeld `src/app/(app)/klanten/`.
- Ronde 2 heeft `/contracten` al in de nieuwe stijl gezet (`ContractenTable.tsx`, `src/lib/contracten-lijst.ts`, `[id]`).
- De eigenaar: "de contracten zelf zijn allemaal al goed" → de INHOUD van de formulieren/documenten (`ContractForm.tsx`,
  `nieuw/[soort]`, `nieuw/overeenkomst`, `blanco`, `timesheet`, `print`, de Word/PDF-generatie) NIET wijzigen qua velden/logica.
  Alleen de layout/opmaak van die pagina's mooier en strakker in de nieuwe stijl.
- Let op: tegelijk (of net daarvoor) loopt/liep een facturatie-run (`2026-12-09-facturatie-ronde3.md`). Raak niets onder
  `src/app/(app)/facturatie/` aan. Commit alleen je eigen bestanden (`git add <paden>`, nooit `git add -A`).

## Wens van de eigenaar
1. Pagina's **Nieuw contract**, **Blanco** en **Contracten** veel mooier/strakker.
2. **Mappenstructuur** op de contractenpagina: per soort document een map — **Overeenkomsten van opdracht** (ZZP),
   **Offertes** (bij bedrijven/klanten), **Arbeidsovereenkomsten** (personen in loondienst) — en alles goed terug te zien.
3. Zien **wanneer een contract vervalt**, en **1 maand van tevoren een melding** (in het meldingen-belletje én zichtbaar op de pagina).

## Taken
### T1 Contracten: mappen + verval
- `/contracten` krijgt bovenaan een rij **mappen** (tegels in de nieuwe stijl, geen dikke kaarten): Overeenkomsten van opdracht ·
  Offertes · Arbeidsovereenkomsten (+ eventueel Overig/Blanco als die soort in de data bestaat), elk met aantal en een rood/amber
  tellertje "verloopt ≤ 30 d" / "verlopen". Klik op een map = filter (URL `?map=` zodat het deelbaar is) en de lijst toont alleen die
  soort; binnen een map gegroepeerd per **bedrijf** (offertes/overeenkomsten) of per **persoon** (arbeidsovereenkomsten) als
  uitklapbare groepen, of — als dat te druk is — gewoon sorteerbaar op bedrijf/persoon met een groepskop. Kies wat het strakst oogt.
- Kolom **Vervalt**: einddatum + pil (`over 23 d` amber als ≤ 30 dagen, rood `verlopen`, grijs als geen einddatum/onbepaalde tijd).
  Weergave **Verloopt binnen 30 dagen** bovenaan de weergaven. Bovenaan de pagina een amber balk als er contracten binnen 30 dagen
  vervallen ("3 contracten vervallen binnen een maand — bekijk"), rood als er al verlopen zijn die nog actief lijken.
- Zoek in `prisma/schema.prisma` (`model Contract` rond regel 1256) welke velden soort/einddatum/status geven; offertes en
  arbeidsovereenkomsten kunnen in hetzelfde model zitten (veld `kind`/`soort`) of elders — gebruik wat bestaat, verzin niets.
  Einddatum ontbreekt bij een soort → geen verval tonen (grijs "geen einddatum").
- Pure logica (map-indeling, vervalstatus met 30-dagen-drempel als constante `VERVAL_WAARSCHUWING_DAGEN = 30`) in
  `src/lib/contracten-lijst.ts` uitbreiden + tests.
### T2 Melding 1 maand vooraf
- Bekijk `src/lib/notifications.ts` en `src/lib/meldingen-prio.ts`: hoe worden meldingen (het belletje rechtsboven) opgebouwd?
  Voeg een bron toe "Contract vervalt binnenkort" voor contracten die binnen 30 dagen vervallen (en "verlopen" voor die al
  verlopen zijn), met link naar het contract. Als meldingen live afgeleid worden bij het laden: zo doen (geen DB-schrijfacties).
  Als meldingen alleen uit een DB-tabel komen via een automation: voeg de afleiding toe op dezelfde manier als vergelijkbare
  bestaande afgeleide meldingen (bv. certificaat-verloopt), en als dat schrijven vereist: alleen de pure regel + test bouwen en in
  het eindrapport melden dat het bij de livegang aangezet moet worden. Test voor de 30-dagen-grens (29/30/31 dagen, verlopen).
### T3 Nieuw contract + Blanco strakker
- `/contracten/nieuw`: de drie grote kaarten worden compacte keuzetegels in de nieuwe stijl (icoon in een zacht vierkant, titel,
  één regel uitleg, pijl; gelijke hoogte, op één rij); daaronder "Concepten / Klaar om te versturen / Wacht op handtekening /
  Getekend" als `Weergaven`-segment + een lijst in dezelfde tabelstijl als `/contracten` (geen losse kaart-rijen), acties in vaste
  cellen (openen, verwijderen = bestaand of `NogNiet`).
- `/contracten/nieuw/[soort]` en `/contracten/nieuw/overeenkomst`: zelfde formulier, maar de pagina-opmaak strak: kop met titel +
  terug-link + acties rechts (opslaan/concept), formulier in secties met kopjes en rustige grijze scheidingen, labels boven
  velden, max-breedte zodat regels niet over de hele breedte lopen, sticky actiebalk onderaan als het formulier lang is.
  GEEN velden/validatie/logica wijzigen.
- `/contracten/blanco`: idem opmaak.
- Zijbalk-menu Contracten: logische volgorde **Contracten** (de mappen) · **Nieuw contract** · **Blanco**; check `src/components/nav.ts`.

## Eindrapport
Per taak: commit-hash, wat waar staat, hoe de melding werkt (live of pas bij livegang), welke velden voor soort/einddatum gebruikt,
wat `NogNiet` is, tests-aantal.
