# Plan: inkoopfactuur ↔ timesheet koppelen (Facturatie)

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context (lees eerst)
- ALLE harde regels uit `docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md` gelden (alleen-lezen v2 → schrijf-acties `NogNiet`;
  geen deps/migraties/schema-wijzigingen; nooit `.env`; commit per taak vanuit repo-root met expliciete paden, nooit `git -C`, nooit
  `-A`, nooit pushen; gate `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`; routes 307; vaste cellen).
- Bouwt voort op `docs/superpowers/plans/2026-12-09-facturatie-ronde3.md` (net afgerond): `/facturatie/inkoop` met verkoop-tegenhanger
  + marge, `src/lib/factuur-koppel.ts`, afwijkingen (`src/lib/afwijking-tekst.ts`), weekpagina `/facturatie/[placementId]/...`.
  Testdata in `src/lib/facturatie-testdata.ts` met Test/Echte-gegevens-schakelaar — beide bronnen moeten werken.
- Data die al bestaat (gebruik dit, verzin niets): `Timesheet` (placementId + weekStart, `@@unique`), `TimesheetEntry` (uren per dag,
  km), `TimesheetInbox`, `TimesheetCorrection`; `ReceivedInvoice` (r.~2264) met `periodStart/periodEnd` en `weekKey` ("2026-W40",
  de expliciete koppelsleutel factuur ↔ urenstaat ↔ week); `PurchaseInvoiceLine` ↔ `Timesheet.purchaseLine`; `src/lib/kilometers.ts`.
  Lees de modellen helemaal en bestaande koppel-/match-code (`src/lib/betaalmatching.ts`, `bank-matching.ts`, `facturatie-checks.ts`,
  `factuur-week`, `factuur-periode`, `inleverritme.ts`) voordat je iets schrijft.

## Wens van de eigenaar
"Inkoopfacturen moeten verbonden zijn met de timesheets van de freelancers."

## Ontwerp
1. **Koppelregel (pure functie, `src/lib/inkoop-timesheet.ts` + test):** een inkoopfactuur hoort bij de timesheets van dezelfde
   plaatsing waarvan de week binnen de factuurperiode valt. Volgorde: (a) `weekKey` gezet → precies die week; (b) anders
   `periodStart..periodEnd` → alle weken (maandfactuur = 4/5 weken); (c) anders onbekend → "niet gekoppeld" met reden.
   Resultaat per factuur: lijst gekoppelde weken + per week de timesheet-uren (som entries), status timesheet, km; totaal uren
   timesheets vs. uren op de factuur; ontbrekende weken (periode zegt 4 weken, maar 1 timesheet ontbreekt); dubbel (dezelfde
   timesheet zit al aan een andere inkoopfactuur via `purchaseLine`).
2. **Vergelijking:** uren factuur vs. uren timesheets, km factuur vs. km timesheets, bedrag factuur vs. uren × contracttarief
   (+ toeslagen via bestaande `contract-tarieven`). Elk verschil wordt een afwijking in mensentaal via `afwijking-tekst.ts`
   ("Factuur 168 u — timesheets 160 u (week 46 ontbreekt)").
3. **UI Inkoop-lijst:** nieuwe kolom **Timesheets** tussen Periode en Inkoop: chips per week (`wk 45 ✓ 40u`, `wk 46 ✗ ontbreekt`) of
   compact "4/4 ✓ 160 u" / "3/4 · 1 ontbreekt" (amber) / "niet gekoppeld" (grijs); hover/klik toont details. Weergave **"Uren wijken af"**.
4. **Snel-paneel inkoop:** sectie **Gekoppelde timesheets**: tabel week · uren · km · status · open timesheet (vaste cellen);
   onderaan totaal timesheets vs. factuur met ✓/✗. Knop "Koppeling aanpassen" = `NogNiet` (handmatig andere week kiezen bij livegang).
5. **Weekpagina per persoon** (`/facturatie/[placementId]/...`): bij de timesheet een link "hoort bij inkoopfactuur X" en andersom
   bij de factuur "dekt week 45–48"; waar de factuur en timesheet naast elkaar staan, de uren-vergelijking per dag/week tonen.
6. **Verkoop-kant (spiegel):** in het snel-paneel van een verkoopfactuur ook dezelfde timesheets tonen (`invoiceLine` ↔ timesheet),
   zodat inkoop ↔ timesheets ↔ verkoop één keten is. Toon in de inkooplijst een klein ketting-icoon als alle drie sluiten.
7. **Testdata uitbreiden** in `facturatie-testdata.ts`: timesheets bij de testfacturen, waaronder één maandfactuur met een
   ontbrekende week en één met afwijkende uren, zodat alle toestanden zichtbaar zijn in testmodus.

## Eindrapport
Commit-hash(es), hoe de koppeling bepaald wordt, welke velden, wat `NogNiet` is, welke toestanden de testdata laat zien, tests-aantal.
