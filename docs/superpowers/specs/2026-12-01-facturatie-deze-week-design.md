# Facturatie — "Deze week" (one-screen weekly flow)

Status: approved flow (2026-12-01), spec awaiting review.
Part of the dashboard renewal: (1) structure → **(2) facturatie** → (3) candidate filtering.

## Goal
HR only *looks and clicks*. Everything between "mail arrives" and "invoice sent /
freelancer paid" runs automatically. One screen answers: what came in, what is
wrong, what can be sent, what must be paid, who still owes us / whom we owe.

## Business flow (from the owner)
1. Mail arrives with the freelancer's **timesheet + his invoice** (often one PDF).
2. Freelancer invoice = **purchase** (we pay it). Timesheet = **proof**: signed by
   the client, hours match → no fraud.
3. Margin (was an Excel) → sales amount = hours × charge rate per placement.
4. Sales invoice to the client; purchase invoice paid to the freelancer.
5. Bookkeeping in **SnelStart**.

## What already exists (reuse, do not rebuild)
| Need | Existing code |
|---|---|
| Mail intake | `src/lib/mail-intake.ts` `pullInboxMail`, cron `/api/jobs/mail-intake` (daily 07:00) |
| Split combined PDF | `src/lib/pdf-splitsen.ts` |
| Extraction | `inbox-extract.ts` (timesheet), `invoice-extract.ts` (ZZP invoice) |
| Fraud/consistency checks | `src/lib/facturatie-checks.ts` (signature, hours sheet↔invoice, rate↔contract, VAT, overtime tiers) |
| Week data | `src/lib/facturatie-week.ts` `getWeekOverview`; `verwerkGroeneWeken` |
| Margin | `Placement.costRate` / `chargeRate` — **all 14 active placements filled** (checked live 2026-12-01) |
| Sales invoice | `factureerPeriodeNu`, `createSalesInvoice`, `sendSalesInvoiceById` (+ timesheet attachments) |
| Purchase | `ReceivedInvoice` (status NEW/APPROVED/PAID/DISPUTED), SEPA export |
| Paid status | `importBankStatement` + `markBankMatchesPaid` (matches sales AND purchase) |
| SnelStart | `src/lib/snelstart.ts`, `pushInvoiceToSnelStart`, `pushReceivedInvoiceToSnelStart` — gated, **keys not set** |
| Client mail | `KLANTMAIL_UIT = true` in `src/lib/send-invoice.ts` |

## The screen: `/facturatie` → "Deze week"
Replaces the current `facturatie/page.tsx` (Week verwerken). Header: `WeekStrip`
(◀ week ▶) + three money tiles: **Te ontvangen** (open sales incl. VAT),
**Te betalen** (open ReceivedInvoice), **Marge** (this week, net). Tiles link to
an "Openstaand" view grouped per client / per freelancer.

Four columns, each a list of persons/clients with one status badge:

1. **Binnen** (read-only, automatic). Per active placement for the week:
   `compleet` / `mist timesheet` / `mist factuur`. Missing → "Herinnering sturen"
   (existing `zetHerinnering`, manual click).
2. **Controleren** — only weeks with a check `error`/`warn` from
   `facturatie-checks`. Click → existing dossier `[placementId]/[week]`
   (document left, fields right). Actions: *Akkoord* / *Afwijzen* (existing
   `sendDiscrepancyMail`, manual). Green weeks never appear here.
3. **Versturen** — per client one draft sales invoice for the approved weeks.
   *Bekijk* (existing preview) → *Verstuur*. On Verstuur, in this order:
   send mail (`sendSalesInvoiceById`) → status SENT → `pushInvoiceToSnelStart`.
   A SnelStart failure does not undo the send; it shows a retry badge.
4. **Betalen** — ReceivedInvoices APPROVED, sorted by due date (amber ≤2 days,
   red overdue). Select → *SEPA-batch* → on click also
   `pushReceivedInvoiceToSnelStart`. Paid status via bank import (existing).

Old pages (Verkoopfacturen, Inkoopfacturen, Bonnetjes, Kosten & winst,
Rapportage) move under a "Meer" menu inside Facturatie; nothing is deleted.

## Automation changes
- **Green = auto-advance**: weeks whose checks are all `ok` are approved and
  drafted automatically (run `verwerkGroeneWeken` logic after each intake),
  instead of HR clicking "verwerk groene weken". Draft only — never sent.
- **Mail intake frequency**: cron daily 07:00 → every hour on workdays
  (`0 7-18 * * 1-5`). Verify Vercel plan allows it; else keep 1×/day + the
  existing manual "ophalen" button.
- **Human gate (hard)**: nothing reaches a client or SnelStart without the HR
  click on *Verstuur* / *SEPA-batch*. `KLANTMAIL_UIT` flips to `false` only
  after the owner says "klantmail aan" following a test week.

## Manual override (hard rule, owner 2026-12-01)
Automation is a shortcut, never the only path. Every automatic step keeps a manual way that
already exists in the current dashboard (reuse those actions, never remove them):
| Automatic | Manual fallback (stays) |
|---|---|
| Mail intake + split + link to person/week | Manual upload / drag-drop per person and week; re-link a loose upload (`koppelLosseUpload`) |
| AI extraction of hours, rate, VAT, signature | Every extracted field editable in the dossier (document left, fields right) |
| Checks auto-approve green weeks | HR can reopen an approved week, approve a red one with a note, or reject (`sendDiscrepancyMail`) |
| Draft sales invoice from hours × rate | Edit lines/amounts/text before sending (`updateInvoice`), add lines (declaraties), delete draft |
| SEPA batch / bank import marks paid | "Markeer betaald" / status change by hand (`setReceivedStatus`, `setInvoiceStatus`) |
| SnelStart push after send | Manual "Naar SnelStart" retry button per invoice |
Every manual change is logged (who, when, old → new). In the UI: each row with an error shows
**Aanpassen** next to the error, and each tab has **+ Handmatig toevoegen**.

## Go-live prerequisites (owner actions, not code)
1. SnelStart: request B2B API subscription key + client key, put them in Vercel
   env (`SNELSTART_SUBSCRIPTION_KEY`, `SNELSTART_CLIENT_KEY`, ledger ids). We
   never handle these keys in chat.
2. Check placement data: only Jordy Balder has an overtime margin; confirm the
   others really have no overtime surcharge. "Sem de Snoo / Oceanco €18→€70"
   looks like test data → archive if so.
3. Run one real week in parallel with the Excel; compare totals; then switch
   klantmail on.

## Out of scope (this spec)
Candidate filtering, app-wide navigation redesign, auto-sending to clients,
automatic payments (bank API). Add bank API when SEPA-batch upload proves to be
the remaining bottleneck.

## Testing
- Unit: money tiles aggregation (open sales/purchase/margin) — one test file with
  real numbers from an existing week (pattern: `tests/rene-hartman-hsm.test.ts`).
- Unit: auto-advance only picks all-`ok` weeks (one warn → stays in Controleren).
- Verify gate: `tsc` + tests + `git diff --check`; live check on the Vercel URL,
  phone width included.
