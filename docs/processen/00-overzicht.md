# Q4S-processen — opnieuw beschreven (startpunt voor het herontwerp)

Uitgangspunt (eigenaar, 2 dec 2026): alle bestaande flows staan ter discussie. Per proces
beschrijven we hoe het NU werkt, wat er knelt, en ontwerpen we samen de nieuwe, simpelere
werkwijze. Vaste regels voor elk nieuw proces:
1. Het systeem doet het voorwerk; de mens kijkt, beslist en klikt.
2. Elke fout of automatische stap is **altijd handmatig aan te passen** (met notitie + logregel).
3. Niets gaat naar een klant, kandidaat of de boekhouding zonder een bewuste klik.
4. Eén scherm per proces, met de stappen zichtbaar; telefoon-proof.

---

## A. Facturatie & geld

### A1. Week verwerken (urenstaat + ZZP-factuur → controle)
**Nu:** ZZP'er mailt timesheet + eigen factuur (vaak één PDF) → mailbox wordt 1×/dag om 07:00
opgehaald → PDF wordt gesplitst en uitgelezen (uren, tarief, btw, handtekening) → gekoppeld aan
persoon/plaatsing/week → checks (getekend, uren sheet = factuur, tarief = contract, btw, overuren)
→ HR opent per persoon het dossier, kijkt, keurt goed of mailt een afwijking.
**Knelt:** verspreid over "Week verwerken", dossierpagina's, losse uploads; groene weken moeten
nog met de hand doorgezet; één keer per dag ophalen.

### A2. Verkoopfactuur maken en versturen (Q4S → klant)
**Nu:** goedgekeurde weken × verkooptarief → per persoon/periode een factuur ("Factuur maken")
→ conceptfactuur met timesheets als bijlage → versturen (klantmail staat bewust UIT) → status
verzonden → betalingsherinneringen.
**Knelt:** per persoon i.p.v. per klant; periodes (week/maand/4 weken) per klant verschillend.

### A3. ZZP'er betalen (inkoop)
**Nu:** ZZP-factuur = inkoopfactuur, vervaldatum = factuurdatum + 30 dagen → lijst "eerst betalen"
→ SEPA-bestand → bankafschrift importeren → op betaald gezet. Melding 2 dagen voor vervaldatum.

### A4. Openstaand overzicht (wie betaalt ons nog / wie moeten wij nog betalen)
**Nu:** status per factuur in Verkoop- en Inkooplijsten; geen samenvattend scherm.

### A5. Bonnetjes, kosten & winst, rapportage
**Nu:** losse pagina's: declaraties/bonnetjes koppelen, bedrijfskosten, marge-rapportage.

### A6. Boekhouding (SnelStart)
**Nu:** koppeling gebouwd maar uit (geen sleutels). Handmatige "Naar SnelStart"-knop per factuur.

### Stand v2 (8 dec 2026) — Facturatie nieuw gebouwd
Facturatie is in v2 teruggebracht naar 5 pagina's: **Deze week** (Binnen → Controleren → Versturen →
Betalen), **Facturen** (verkoop + inkoop + bonnetjes), **Openstaand**, **Afspraken**, **Cijfers**, plus de
controlepagina per week (urenstaat ↔ factuur ↔ contract, "wat er niet klopt" met bron). Spec:
`docs/superpowers/specs/2026-12-08-facturatie-nieuw-design.md`. Nog terug te brengen bij livegang:
bonnetjes-intake/toewijzen, bulk-goedkeuren en SEPA-download (acties bestaan, knoppen staan op "nog niet").

## B. Recruitment

### B1. Kandidaat komt binnen
**Nu:** sollicitatie via website/vacaturepagina, CV-inbox, of handmatig "Nieuwe kandidaat"
(1. CV inlezen · 2. Persoon · 3. Profiel & beoordeling · 4. Ervaring). AI leest het CV uit.
Lijst "Binnen (24 uur)".
**Knelt:** 61 sollicitaties te laat; recruiter moet alles zelf openen en beoordelen.

### B2. Beoordelen & filteren (talentpool)
**Nu:** talentpool met mappen, filters op discipline/beschikbaarheid, beoordeling per kandidaat.
**Knelt:** het filteren is het grootste tijdverlies; geen voorsortering op certificaten/regio/match.

### B3. Pipeline (kandidaat → vacature → plaatsing)
**Nu:** Kanban-bord met fases; aparte stroom voor "Projecten" en "WNS+Deta vast"; opvolging
(terugbellen) in CRM.

### B4. Vacatures
**Nu:** vacature-intake (ook MSP-meldingen) → uitwerken & publiceren op de website → matches.

### B5. Opvolging klanten/kandidaten (CRM)
**Nu:** deals met opvolgdatum, notities met opvolgvlag, inzichten.

## C. Plaatsing & personeel

### C1. Plaatsing aanmaken
**Nu:** werknemer + klant + functie + inkoop/verkooptarief (+ overuren-marge, btw-vlaggen) →
status actief → loopt mee in de facturatie. Melding als hij in de laatste maand zit.

### C2. Contract opstellen en ondertekenen
**Nu:** "Nieuw contract" (vooringevuld uit plaatsing) of blanco → document → ondertekenen.

### C3. Certificaten bewaken
**Nu:** certificaten met vervaldatum; melding als (bijna) verlopen.

### C4. Evaluaties
**Nu:** VG-evaluatie en inlener-evaluatie als formulieren; printbaar.

### C5. Medewerkers (Q4S-team)
**Nu:** gegevens, loonstroken, verlof, bonussen, beoordelingen.

## D. Overig
- **D1 Agenda & taken** — kalender, takenlijst, afwezigheid.
- **D2 Socials & CV's** — LinkedIn-studio, campagnelinks, CV-generator in Q4S-opmaak.
- **D3 Data & documenten** — OneDrive/SharePoint-koppeling, documenten, archief, analyses.
- **D4 Audits** — ISO 9001, NEN 4400-1 (incl. facturen-steekproef), VCU.
- **D5 Instellingen** — gebruikers & rechten, e-mailhandtekening, AI-sleutels.

---

## Volgorde om samen door te lopen
1. **A1 → A2 → A3 → A4** (facturatie, kost HR de meeste uren)
2. **B1 → B2 → B3** (kandidaten filteren)
3. C1 → C2 → C3 (plaatsing, contract, certificaten)
4. De rest (D, A5, A6, B4, B5, C4, C5) — kort, vaak alleen opruimen.

Per proces leggen we vast: **wie** doet het, **wanneer**, **wat het systeem zelf doet**, **wat de
mens beslist**, en **hoe je het handmatig corrigeert**. Daarna mockup → bouwen in v2.
