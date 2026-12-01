# Plan: Facturatie "Deze week" (test-first, zero impact on current system)

Spec: `docs/superpowers/specs/2026-12-01-facturatie-deze-week-design.md`.

## Hard constraints (owner)
- Work ONLY in the v2 worktree `C:/Hermes Agent/q4s-dashboard-v2` (branch `v2`). The live
  dashboard (`main`) is never touched. v2 is read-only at the proxy (`ALLEEN_LEZEN`), keep it.
- `tests/facturatie-flow.test.ts` already exists from an aborted run: review it, keep what fits this plan.
- Do NOT change existing pages, server actions, crons, schema, `KLANTMAIL_UIT`,
  SnelStart or mail code. No DB writes, no API calls. New files + one nav line only.
- Page opens in **Testmodus** (fixture data, all buttons disabled) by default.
  `?bron=echt` shows real data READ-ONLY (links to existing pages only).

## Files
1. `src/lib/facturatie-flow.ts` — pure, no Prisma import:
   - `verdeelWeek(rows)` over `WeekRow` (from `facturatie-week.ts`, type-only import):
     - `binnen`: status `NIET_INGELEVERD` | `WACHT`
     - `controleren`: status `FOUT` && !geaccepteerd
     - `versturen`: (status `KLAAR` || geaccepteerd) grouped by `klantNaam ?? "Onbekende klant"`,
       each row keeps `gefactureerd`, `verkoopFactuurId`, `verkoopFactuurNummer`.
   - `geldTegels({ verkoop: {total,status}[], inkoop: {amount,status}[], marge: {uren,costRate,chargeRate}[] })`
     → `teOntvangen` = sum total where status SENT|OVERDUE; `teBetalen` = sum amount
     where status NEW|APPROVED; `marge` = sum uren*(chargeRate-costRate) (null uren = 0). Round 2 decimals (`round2` from `utils`).
2. `src/lib/facturatie-testdata.ts` — fixture: ~8 fake `WeekRow`s (names like "Test – Lasser A",
   klant "Test Staalbouw BV" / "Test Offshore GmbH") covering every status (niet ingeleverd,
   wacht op factuur, fout met `problemen` e.g. "Handtekening ontbreekt", "Uren staat 40 ≠ factuur 44",
   klaar, gefactureerd), plus fake open sales invoices, fake payables (due dates: overdue, ≤2 days, later)
   and rates for the margin. No real person/client names.
3. `src/app/(app)/facturatie/deze-week/page.tsx` — RSC, `dynamic = "force-dynamic"`:
   - Header: `PageHeader`-style title "Deze week" + toggle links Testgegevens / Echte gegevens.
     Testmodus → amber banner "Testmodus — voorbeeldgegevens. Er wordt niets opgeslagen of verstuurd."
   - `WeekStrip` (existing) for week navigation; real mode uses `resolveWeek` + `getWeekOverview`
     (check its signature), open `db.invoice` / `payableReceivedInvoices()` from `betalingen.ts`,
     placement rates via `db.placement.findMany({ where:{ id:{ in: ids } }, select:{id,costRate,chargeRate} })`.
   - Three money tiles (Te ontvangen / Te betalen / Marge deze week), `formatCurrency`-style util from `utils`.
   - Four columns (`grid gap-4 md:grid-cols-2 xl:grid-cols-4`), each a `Card` with count badge:
     1 Binnen (wat ontbreekt per persoon), 2 Controleren (problemen; link `row.href` = existing dossier),
     3 Versturen (per klant; gefactureerd → link `/facturatie/verkoop/<id>` "Bekijk", else link
     `/facturatie/verkoop/personen/<consultantId>` "Factuur maken"), 4 Betalen (payables sorted by due,
     amber ≤2 days, red overdue; link `/facturatie/inkoop` for SEPA).
   - Testmodus: same markup, links/buttons rendered as disabled `<span>`s.
   - Phone-first: columns stack, nothing overflows at 375px. Match existing UI primitives
     (`Card`, `Badge`, `PersoonVierkant`, ink-* tokens, 13px text) — look at `facturatie/page.tsx`.
4. `src/components/nav.ts` — add `{ href: "/facturatie/deze-week", label: "Deze week", icon: <existing lucide icon> }`
   as FIRST Facturatie item. Nothing else.
5. `tests/facturatie-flow.test.ts` (node:test, like `tests/facturatie-volgende.test.ts`):
   column split (FOUT+geaccepteerd → versturen; WACHT → binnen), money sums, and that every
   fixture row lands in exactly one column.

## Verify
`npx tsc --noEmit && node --import tsx --test tests/facturatie-flow.test.ts && git diff --check`
`git status` must show only the files above. Do NOT commit, push or run `npm run build`.
