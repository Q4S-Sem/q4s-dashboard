# Facturatie nieuw — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Facturatie in v2 van 12+ pagina's naar 5 (Deze week, Facturen, Openstaand, Afspraken, Cijfers) plus een controlepagina per week, volgens de goedgekeurde mockup.

**Architecture:** Nieuwe RSC-pagina's bovenop de bestaande pure laag (`src/lib/facturatie-flow.ts`, `facturatie-checks.ts`, `verzendcontrole.ts`, `zzp-betalen.ts`, `facturatie-lijsten.ts`). Pagina's halen op, pure functies beslissen. Testmodus (standaard, `facturatie-testdata.ts`) en `?bron=echt` via de bestaande `TestBron.tsx`. Oude lijstpagina's verdwijnen en worden via `next.config.ts` `redirects()` doorgestuurd; server actions en detailpagina's blijven.

**Tech Stack:** Next.js 16 App Router (RSC), TypeScript, Tailwind v4, Prisma 6 (alleen lezen), node:test + tsx.

**Spec:** `docs/superpowers/specs/2026-12-08-facturatie-nieuw-design.md` · Mockup: `mockups/facturatie-nieuw.html`

## Global Constraints
- Werk alleen in `C:/Hermes Agent/q4s-dashboard-v2` op branch `v2`; push alleen `origin v2`. Nooit `main`, nooit de map `C:/Hermes Agent/q4s-dashboard`.
- Niet aanraken: `src/proxy.ts` (ALLEEN_LEZEN), `package.json`, `vercel.json`, `prisma/`, `.env*`. Geen migraties, geen nieuwe dependencies.
- Bestaande server actions (`actions.ts`, `declaraties-actions.ts`, `concepten.ts`) nooit verwijderen; alleen `page.tsx`-lijstpagina's gaan weg.
- UI-tekst Nederlands, code/comments Engels of Nederlands zoals het bestand al doet.
- **Knoppen-uitlijning (prio):** in elke tabel staat elke actie in een eigen `<td>` (component `ActieCel`), vaste volgorde over alle rijen, ontbrekende actie = lege `ActieCel`, knop vult de cel; kop = `ActieKop` met `colSpan`. Nooit meerdere knoppen in één cel.
- Elke knop: lucide-icoon + kort werkwoord; max. één primaire (oranje) knop per lijst.
- Bedragen rechts uitgelijnd met `num`/tabular-nums; kolommen 2-3 krijgen `hidden md:table-cell`.
- Gate per commit: `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`.
- Na elke UI-taak: headless screenshot (`chrome --headless=new --window-size=1500,950 --screenshot=...`) is niet mogelijk op de echte pagina (geen login lokaal) → vergelijk de JSX-structuur met de mockup en noem in de commit welke schermen niet visueel gezien zijn.

## Review Focus
- Lege week (0 verwacht, 0 rijen): elke stap toont 0 en een lege-staat-zin, geen crash. → test in Task 1.
- Check-id die nergens in de bron-tabel staat: bron valt terug op `"dossier"`. → test in Task 1.
- ZZP-factuur zonder factuurdatum of IBAN: staat in Betalen als blokkade en is niet aanvinkbaar. → test in Task 1.
- Facturen-zoekterm zonder resultaat en filter `soort=onbekend`: lege lijst, geen fout. → test in Task 4.
- Eén correctie op een veld geeft géén voorstel; pas vanaf 2× hetzelfde veld bij dezelfde plaatsing. → test in Task 6.

---

### Task 1: Pure helpers voor Deze week en de controlepagina

**Files:**
- Modify: `src/lib/facturatie-flow.ts` (onderaan toevoegen)
- Modify: `src/lib/zzp-betalen.ts` (onderaan toevoegen)
- Test: `tests/facturatie-flow.test.ts`, `tests/zzp-betalen.test.ts`

**Interfaces:**
- Produces: `STAP_LABEL: Record<"inleveren"|"uitzonderingen"|"versturen"|"betalen", string>` = `{inleveren:"Binnen", uitzonderingen:"Controleren", versturen:"Versturen", betalen:"Betalen"}`
- Produces: `bronVanCheck(c: { id: string; group: CheckGroup }): "urenstaat" | "factuur" | "contract" | "klantprofiel" | "dossier"`
- Produces: `teBetalen<T>(rijen: T[], advies: (r: T) => BetaalAdvies, bedrag: (r: T) => number): { regels: (T & { advies: BetaalAdvies; kiesbaar: boolean })[]; aantal: number; totaal: number }` — `aantal`/`totaal` tellen alleen `kiesbaar` rijen.

- [ ] **Step 1: Write failing tests**

```ts
// tests/facturatie-flow.test.ts
test("bronVanCheck: groep en bekende ids", () => {
  assert.equal(bronVanCheck({ id: "factuur-tarief", group: "factuur" }), "contract");
  assert.equal(bronVanCheck({ id: "factuur-overuren", group: "factuur" }), "contract");
  assert.equal(bronVanCheck({ id: "contract-marge", group: "contract" }), "contract");
  assert.equal(bronVanCheck({ id: "timesheet-handtekening", group: "timesheet" }), "klantprofiel");
  assert.equal(bronVanCheck({ id: "timesheet-uren", group: "timesheet" }), "urenstaat");
  assert.equal(bronVanCheck({ id: "factuur-po", group: "factuur" }), "factuur");
  assert.equal(bronVanCheck({ id: "iets-nieuws", group: "match" }), "dossier");
});
test("stapStatus: lege week geeft nergens werk", () => {
  const s = stapStatus({ inleveren: { verwacht: 0, binnen: 0 }, uitzonderingen: 0, versturen: { klaar: 0, geblokkeerd: 0 }, betalen: { open: 0, teLaat: 0 }, openstaand: { bedrag: 0, teLaat: 0 } });
  assert.equal(eersteStap(s), null);
});
// tests/zzp-betalen.test.ts
test("teBetalen: alleen stap betalen is kiesbaar en telt mee", () => {
  const r = teBetalen([{ id: "a", e: 100 }, { id: "b", e: 50 }],
    (x) => ({ stap: x.id === "a" ? "betalen" : "blokkade", vervaldatum: null, reden: "" }), (x) => x.e);
  assert.deepEqual(r.regels.map((x) => x.kiesbaar), [true, false]);
  assert.equal(r.aantal, 1); assert.equal(r.totaal, 100);
});
test("teBetalen: factuur zonder datum is blokkade", () => {
  assert.equal(betaalAdvies({ ...basis, issueDate: null }, termijn30, vandaag).stap, "blokkade");
});
```

- [ ] **Step 2: Run** `node --import tsx --test tests/facturatie-flow.test.ts tests/zzp-betalen.test.ts` → FAIL (`bronVanCheck`/`teBetalen` not exported).
- [ ] **Step 3: Implement** `STAP_LABEL`, `bronVanCheck` (ids met `tarief|overuren|toeslagen|marge|contract-` → contract; `timesheet-handtekening|factuur-geadresseerde` → klantprofiel; group `timesheet` → urenstaat; group `factuur`/`fraude` → factuur; rest → dossier) in `facturatie-flow.ts`; `teBetalen` in `zzp-betalen.ts` (`kiesbaar = advies.stap === "betalen"`, `totaal` via `round2`).
- [ ] **Step 4: Run** gate → PASS.
- [ ] **Step 5: Commit** `git commit -m "v2 facturatie: bronVanCheck, STAP_LABEL, teBetalen (getest)"`

### Task 2: Tabel-acties component (uitlijnregel)

**Files:**
- Create: `src/components/ui/acties.tsx`

**Interfaces:**
- Produces: `ActieKop({ aantal }: { aantal: number })` → `<th colSpan={aantal} className="text-right">Acties</th>`; `ActieCel({ children }: { children?: React.ReactNode })` → `<td className="w-px whitespace-nowrap pl-0 [&>*]:w-full [&>*]:justify-center">`.

- [ ] **Step 1:** Maak het bestand met beide componenten (classes zoals hierboven, padding gelijk aan `TD` in `src/components/ui/table.tsx`).
- [ ] **Step 2:** `npx tsc --noEmit` → PASS.
- [ ] **Step 3: Commit** `"v2 ui: ActieKop/ActieCel voor uitgelijnde actieknoppen"`

### Task 3: Deze week (`/facturatie`)

**Files:**
- Modify (herschrijven): `src/app/(app)/facturatie/page.tsx`
- Create: `src/app/(app)/facturatie/StapBalk.tsx`, `LijstBinnen.tsx`, `LijstControleren.tsx`, `LijstVersturen.tsx`, `LijstBetalen.tsx` (zelfde map)

**Interfaces:**
- Consumes: `stapStatus`, `eersteStap`, `STAP_LABEL`, `uitzonderingen`, `inleverStand`, `verzendStand` (facturatie-flow); `conceptFacturen` (`./concepten`); `betaalAdvies`, `teBetalen` (zzp-betalen); `ActieKop`/`ActieCel`; `BronSchakelaar`, `TestmodusBalk`, `bronHref` (`./TestBron`); `WeekStrip`; testdata `TEST_WEEK_ROWS`, `TEST_INLEVER_ROWS`, `TEST_CONCEPTEN`, `testPayables`.
- Produces: route `/facturatie?stap=inleveren|uitzonderingen|versturen|betalen&week=YYYY-MM-DD[&bron=echt]`.

- [ ] **Step 1:** `StapBalk`: 4 knoppen-als-links in één rij (`grid-cols-2 md:grid-cols-4`), per stap nummer/✓, `STAP_LABEL[key]`, getal, `regel`; actieve stap oranje onderrand; Binnen met voortgangsbalk `binnen/verwacht`. Openstaand-stap niet tonen.
- [ ] **Step 2:** `page.tsx`: kop (titel "Deze week", uitlegzin uit spec, `WeekStrip`, knop "Uploaden" → bestaande upload-flow), `StapBalk`, daaronder de lijst van `?stap=` (default `eersteStap(...)?.key ?? "inleveren"`), onder elke lijst de regel "Alles blijft handmatig aan te passen…".
- [ ] **Step 3:** Lijsten met vaste actiekolommen: Binnen `[Uploaden, Bellen, Herinneren]`; Controleren kolom "Wie" (`Oppakken`/naam) + `[Mailen, Op wacht, Aanpassen]` waarbij Aanpassen linkt naar `/facturatie/<placementId>/<week>`; Versturen vinkje + `[PDF]` + bulkknop "Verstuur n facturen" (geblokkeerd = geen vinkje); Betalen vinkje (alleen `kiesbaar`) + kolom Bedrag + `[Bevestigen]` bij IBAN-blokkade + bulkknop "SEPA-bestand maken (n)". In testmodus zijn alle knoppen dood (bestaand TestBron-patroon).
- [ ] **Step 4:** Gate → PASS. Controleer JSX tegen mockup `?v=week` per stap.
- [ ] **Step 5: Commit** `"v2 facturatie: Deze week met 4 stappen (Binnen/Controleren/Versturen/Betalen)"`

### Task 4: Facturen (`/facturatie/facturen`)

**Files:**
- Create: `src/app/(app)/facturatie/facturen/page.tsx`
- Modify: `src/lib/facturatie-lijsten.ts` (toevoegen) · Test: `tests/facturatie-lijsten.test.ts`

**Interfaces:**
- Produces: `type FactuurRij = { id: string; nummer: string; soort: "verkoop" | "inkoop" | "bonnetje"; partij: string; periode: string; bedrag: number; datum: Date; status: string; href: string }`
- Produces: `filterFacturen(rijen: FactuurRij[], f: { q?: string; soort?: string; status?: string }): FactuurRij[]` — zoekt case-insensitive in nummer+partij, onbekende soort = lege lijst, sorteert op `datum` aflopend.

- [ ] **Step 1: Failing test**

```ts
test("filterFacturen: zoeken, soort, onbekende soort, volgorde", () => {
  const r = [rij("2026-0312","verkoop","HSM Smulders","2026-12-01"), rij("JB-0412","inkoop","Jordy Balder","2026-12-03")];
  assert.deepEqual(filterFacturen(r, {}).map((x) => x.nummer), ["JB-0412", "2026-0312"]);
  assert.deepEqual(filterFacturen(r, { q: "hsm" }).map((x) => x.nummer), ["2026-0312"]);
  assert.equal(filterFacturen(r, { soort: "inkoop" }).length, 1);
  assert.equal(filterFacturen(r, { soort: "onbekend" }).length, 0);
  assert.equal(filterFacturen(r, { q: "zzzz" }).length, 0);
});
```
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Pagina: kop + knoppen "Excel naar OneDrive" (dood in testmodus) en "Handmatige factuur" (→ bestaande verkoop-aanmaakroute), filterbalk (`q`, `soort`, `status`, periode) als GET-form, tabel Nummer|Soort|Klant · persoon|Periode|Bedrag|Status, rij = link naar `href` (`/facturatie/verkoop/[id]`, `/facturatie/inkoop/[id]`, `/facturatie/inkoop/declaraties/[id]`). Echte bron: bestaande queries uit `verkoop/page.tsx`, `inkoop/page.tsx`, `bonnetjes/page.tsx` mappen naar `FactuurRij`.
- [ ] **Step 6:** Gate → PASS. **Commit** `"v2 facturatie: Facturen (verkoop+inkoop+bonnetjes één lijst)"`

### Task 5: Openstaand (`/facturatie/openstaand`)

**Files:** Modify (herschrijven): `src/app/(app)/facturatie/openstaand/page.tsx`

**Interfaces:** Consumes `groepeerOpenstaand`, `openstaandTotaal`, `testTeOntvangen`, `testTeBetalen`, `BankImport` (`../inkoop/BankImport.tsx`), `ActieKop`/`ActieCel`.

- [ ] **Step 1:** 4 kerncijfers (Te ontvangen, Te laat (rood), Te betalen, Saldo 30 dagen = ontvangen − betalen binnen 30 d), twee tabellen naast elkaar (`md:grid-cols-2`): klanten → ons met `[Bellen, Herinnering]`, wij → ZZP'ers met link "Naar betalen →" (`/facturatie?stap=betalen`). Knop "Bankafschrift inlezen" = bestaande `BankImport`.
- [ ] **Step 2:** Gate → PASS. **Commit** `"v2 facturatie: Openstaand vernieuwd"`

### Task 6: Afspraken (`/facturatie/afspraken`) + voorstellen

**Files:**
- Modify: `src/app/(app)/facturatie/afspraken/page.tsx`
- Modify: `src/lib/facturatie-flow.ts` · Test: `tests/facturatie-flow.test.ts`

**Interfaces:**
- Produces: `afspraakVoorstellen(c: { placementId: string; velden: string[] }[]): { placementId: string; veld: string; aantal: number }[]` — telt per (placementId, veld); alleen `aantal >= 2`; gesorteerd op aantal aflopend.

- [ ] **Step 1: Failing test**

```ts
test("afspraakVoorstellen: pas vanaf 2x hetzelfde veld", () => {
  assert.deepEqual(afspraakVoorstellen([{ placementId: "p1", velden: ["overuren"] }]), []);
  assert.deepEqual(afspraakVoorstellen([{ placementId: "p1", velden: ["overuren", "kilometers"] }, { placementId: "p1", velden: ["overuren"] }]),
    [{ placementId: "p1", veld: "overuren", aantal: 2 }]);
});
```
- [ ] **Step 2-4:** Run FAIL → implement → PASS.
- [ ] **Step 5:** Pagina: schakelaar Per persoon / Per klant (`?per=`), tabel Persoon|Klant|Inleveren|Inkoop / verkoop|Bijzonderheden|Betalen (uit `afspraakRegels`/`cadansVanKlant`), rij → bestaande afsprakenkaart; kaart "Voorstel" per resultaat van `afspraakVoorstellen` (echte bron: `TimesheetCorrection.changedJson`) met `[Negeren, Afspraak maken]` (dood op v2).
- [ ] **Step 6:** Gate → PASS. **Commit** `"v2 facturatie: Afspraken + voorstellen bij herhaalde correcties (getest)"`

### Task 7: Cijfers (`/facturatie/cijfers`)

**Files:** Create: `src/app/(app)/facturatie/cijfers/page.tsx`

- [ ] **Step 1:** 4 kerncijfers (Omzet maand, Marge + %, Uren gefactureerd, Bedrijfskosten) en een staafgrafiek omzet/marge per maand (laatste 12) met de bestaande grafiekcomponent die `rapportage/page.tsx` gebruikt; data uit dezelfde lib-functies als `rapportage/page.tsx` en `kosten/page.tsx` (`marge-overzicht`, `kosten`, `dashboard-analytics`); knop "Excel naar OneDrive" (dood in testmodus).
- [ ] **Step 2:** Gate → PASS. **Commit** `"v2 facturatie: Cijfers (rapportage + kosten samengevoegd)"`

### Task 8: Controlepagina per week (`/facturatie/[placementId]/[week]`)

**Files:** Modify: `src/app/(app)/facturatie/[placementId]/[week]/page.tsx`

**Interfaces:** Consumes `bronVanCheck` (Task 1), bestaande `checks`, `comparison`, `DossierDocument`, `CorrectieFormulier`, actions `bewaarCorrecties`, `naarWachtkamer`, `akkoordNaarVerkoopfactuur`.

- [ ] **Step 1:** Layout volgens spec "Contractcontrole": kop (persoon · klant · week, "n fouten · n let op · n in orde", opgepakt door); links `DossierDocument` met tabs Factuur | Urenstaat | Contract; rechts tabel **Vergelijking** (Punt | Urenstaat | Factuur | Contract, `ok=false` → cel rood) en **Wat er niet klopt** (errors eerst, dan warns; titel, detail, rechts `bronVanCheck(c)` als label); notitieveld; onderbalk `grid-cols-4` met Mail [voornaam] de afwijking · Op wacht · Waarden aanpassen (opent `CorrectieFormulier`) · Toch goedkeuren (notitie verplicht). Geen eigen rekensom: alleen `checks`/`comparison` tonen.
- [ ] **Step 2:** Gate → PASS. **Commit** `"v2 facturatie: controlepagina met vergelijking urenstaat/factuur/contract en bron per fout"`

### Task 9: Navigatie, redirects, opruimen, OneDrive-mappen

**Files:**
- Modify: `src/components/nav.ts` (Facturatie-items), `next.config.ts` (`redirects()`), `src/lib/cloud.ts` (`CLOUD_FOLDERS`)
- Delete: `page.tsx` van `facturatie/{inleveren,uitzonderingen,versturen,deze-week,week-verwerken,herinnering,rapportage,kosten,bonnetjes,instellingen}`, `facturatie/verkoop/page.tsx`, `facturatie/verkoop/personen/page.tsx`, `facturatie/inkoop/page.tsx`, `facturatie/inkoop/personen/page.tsx` (detailroutes `[id]` en alle `actions.ts`/componenten blijven)

- [ ] **Step 1:** nav Facturatie-items exact: `/facturatie` "Deze week" (CalendarClock), `/facturatie/facturen` "Facturen" (Files), `/facturatie/openstaand` "Openstaand" (Hourglass), `/facturatie/afspraken` "Afspraken" (Handshake), `/facturatie/cijfers` "Cijfers" (BarChart3). Geen secties "Meer"/"Beheer".
- [ ] **Step 2:** redirects (`permanent: false`, boven bestaande catch-alls): inleveren→`/facturatie?stap=inleveren`, uitzonderingen→`?stap=uitzonderingen`, versturen→`?stap=versturen`, deze-week/week-verwerken→`/facturatie`, herinnering→`/facturatie/openstaand`, verkoop(exact)+verkoop/personen→`/facturatie/facturen?soort=verkoop`, inkoop(exact)+inkoop/personen→`/facturatie/facturen?soort=inkoop`, bonnetjes→`?soort=bonnetje`, rapportage+kosten→`/facturatie/cijfers`, instellingen→`/facturatie/afspraken`.
- [ ] **Step 3:** `CLOUD_FOLDERS` + `{category:"Verkoopfacturen"}`, `{category:"Betalingen"}`, `{category:"Exports"}` met korte beschrijving. `DEFAULT_ROOT_FOLDER` blijft (wijzigen bij livegang, spec).
- [ ] **Step 4:** `npx tsc --noEmit` — fix kapotte imports naar verwijderde pagina's door ze naar de nieuwe route te laten wijzen; `grep -rn "facturatie/inkoop\"\|facturatie/verkoop\"" src` mag alleen nog redirects/detail-links tonen.
- [ ] **Step 5:** Gate → PASS. **Commit** `"v2 facturatie: menu naar 5 pagina's, oude routes doorsturen, OneDrive-mappen"`

### Task 10: Eindcontrole

- [ ] **Step 1:** Volledige gate + `git status --short` in beide mappen (main moet schoon zijn).
- [ ] **Step 2:** Per pagina JSX naast mockup leggen; elke tabel: tel `ActieCel`s per rij = `ActieKop aantal`.
- [ ] **Step 3:** Update `docs/processen/00-overzicht.md` A1-A4 met "gebouwd in v2: …" en push `origin v2`.
