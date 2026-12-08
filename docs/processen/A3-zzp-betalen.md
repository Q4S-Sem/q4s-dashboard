# A3 — ZZP'er betalen (nieuw proces)

Antwoorden eigenaar (8 dec 2026):
1. **Wanneer betalen (d):** per ZZP'er verschillend, volgens de afspraak in het contract.
2. **Hoe vaak (c):** geen vaste betaaldag; wanneer het uitkomt, handmatig.
3. **Wie keurt goed (c):** iedereen met de rol facturatie.
4. **Ander IBAN op factuur (a):** blokkeren tot het nieuwe IBAN gecontroleerd en bevestigd is.
5. **Ergernis:** geen specifieke; alles wat sneller en overzichtelijker kan.

## Wat er al was
SEPA-bestand voor ING uit goedgekeurde ZZP-facturen (`src/lib/betalingen.ts`, termijn vast 30 dagen),
bankafschrift (CAMT.053) inlezen en afboeken (`src/lib/camt053.ts`, `src/lib/bank-matching.ts`),
"mag al uitbetalen, heeft de klant betaald?" (`freelancerReleaseStatus` in `src/lib/betaalmatching.ts`),
IBAN-vergelijking in de factuurcontrole (`facturatie-checks.ts`, check `fraude-iban`),
`Contract.paymentTermDays` (termijn per contract).

## Nieuwe flow — één scherm "ZZP'ers betalen"
1. **Betaalafspraak per persoon** (uit het contract, AI vult voor, mens bevestigt):
   - *termijn* — N dagen na factuurdatum (standaard 30);
   - *termijn, maar tegenhouden als de klant te laat is*;
   - *na betaling klant* — pas betalen als de klant de bijbehorende verkoopfactuur betaald heeft.
2. **Elke goedgekeurde factuur (A1) krijgt automatisch één stap** — `src/lib/zzp-betalen.ts`, getest:
   | Stap | Wanneer |
   |---|---|
   | **Nu betalen** | klopt en vervalt binnen 7 dagen (of al verstreken), of klant heeft betaald bij "na klant" |
   | **Wacht** | nog niet goedgekeurd in A1, klant nog niet betaald / te laat (volgens afspraak), geen verkoopfactuur |
   | **Geblokkeerd** | IBAN factuur ≠ dossier, geen IBAN in dossier, factuurnummer/-datum ontbreekt |
   | **Later** | klopt, maar vervalt pas over meer dan 7 dagen |
   | Betaald | afgeboekt via bankafschrift of handmatig |
3. **Betalen wanneer het uitkomt:** tabblad "Nu betalen" staat al aangevinkt → vinkje uit wat je niet wil
   → **SEPA-bestand maken (n · € totaal)** → uploaden bij ING. Iedereen met rol facturatie mag dit.
4. **Bankafschrift inlezen** zet ze op betaald (bestaat al).

## Handmatig blijft kunnen
- **IBAN bevestigen** (drawer: factuur links met het IBAN gemarkeerd, dossier- vs factuur-IBAN rechts):
  notitie "hoe gecontroleerd" verplicht → dossier-IBAN bijgewerkt + logregel (wie, wanneer, oud → nieuw).
- **Toch betalen…** bij "Wacht" (notitie verplicht, gelogd); **Nu al betalen** bij "Later".
- **Markeer betaald (handmatig)**, **Handmatig toevoegen** van een factuur, betaalafspraak per persoon wijzigen.

## Leren
Wordt dezelfde persoon ≥2× handmatig eerder/later betaald dan de afspraak zegt → voorstel
"Afspraak aanpassen / Negeren". Nooit stil automatisch.

## Bij livegang nodig (database)
- Betaalafspraak per contract: `Contract.zzpBetaalSoort` (`termijn` | `naKlant`) +
  `Contract.tegenhoudenBijKlantTeLaat Boolean`; termijn = bestaande `Contract.paymentTermDays`.
- `betalingen.ts`: vaste `ZZP_PAYMENT_TERM_DAYS` vervangen door `betaalAdvies()`.
- IBAN-bevestiging loggen (bestaande audit-log) en `Consultant.iban` bijwerken.

Mockup: `mockups/a3-zzp-betalen.html` (`?v=betalen|wacht|blokkade|later`, `&fix=1` opent de IBAN-drawer).
