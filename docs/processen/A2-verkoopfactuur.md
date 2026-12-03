# A2 — Verkoopfactuur maken en versturen (nieuw proces)

Antwoorden eigenaar (2 dec 2026):
- **Hoe vaak:** per klant verschillend.
- **Vorm:** één factuur per persoon.
- **Versturen:** PDF per mail naar een vast factuuradres.
- **Eisen:** timesheets als bijlage, PO-/projectnummer, projectleider/goedkeurder; per klant verschillend.
- **Grootste probleem:** menselijke fouten → klant betaalt niet of later, wij moeten het oplossen.

## Doel
Geen factuur meer die terugkomt. Het systeem kent per klant de eisen en **controleert elke factuur
vóór versturen**; een fout blokkeert de verstuurknop tot hij is opgelost (of bewust overruled).

## Nieuwe flow
1. **Klantprofiel (eenmalig per klant, bestaat grotendeels al):** facturatieritme
   (`Client.billingCycle`), betaaltermijn, factuuradres(sen); per plaatsing PO-nummer, t.a.v.,
   projectleider, btw verlegd (`Placement.poNumber/invoiceAttention/projectManager/salesVatReverseCharge`).
2. **Concept automatisch:** zodra alle weken van de klantperiode zijn goedgekeurd (A1), staat per
   persoon een conceptfactuur klaar met de juiste periode, uren × tarief + toeslagen (afsprakenkaart)
   en de getekende timesheets als bijlage.
3. **Verzendcontrole (automatisch, per factuur)** — `src/lib/verzendcontrole.ts`, getest:
   | Punt | Fout = blokkeert | Let op = waarschuwt |
   |---|---|---|
   | Al eerder gefactureerd (zelfde persoon + periode) | ✓ | |
   | Factuuradres leeg of ongeldig | ✓ | |
   | PO-nummer ontbreekt of wijkt af (als de klant er één heeft) | ✓ | |
   | T.a.v. ontbreekt of wijkt af | ✓ | |
   | Projectleider wijkt af | | ✓ |
   | Uren op factuur ≠ goedgekeurde uren | ✓ | |
   | Getekende timesheet ontbreekt voor een week | ✓ | |
   | Btw verlegd ≠ afspraak; verlegd zonder btw-nr klant | ✓ | |
   | Buitenlandse klant met 21% btw | | ✓ |
   | Bedrag wijkt >30% af van eerdere facturen | | ✓ |
4. **Versturen:** alle groene facturen in één klik ("Verstuur 7 facturen"). Rood: per punt een
   knop **Oplossen** (springt naar het veld) of **Toch versturen** (notitie verplicht, gelogd).
5. **Na versturen:** status verzonden, betaaltermijn loopt; herinnering-voorstel bij te laat (A4).

## Handmatig blijft kunnen
Elke regel, tekst, bijlage en elk bedrag op een concept aanpassen; handmatige factuur maken;
factuur crediteren. Elke wijziging en elke overrule wordt gelogd.

## Leren
Elke overrule of correctie op een factuur ("PO-nummer aangepast", "t.a.v. veranderd") wordt een
voorstel om het **klantprofiel** bij te werken, zodat dezelfde fout niet terugkomt.

Mockup: `mockups/a2-verzendcontrole.html`.
