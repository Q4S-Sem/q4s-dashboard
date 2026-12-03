# A1 — Week verwerken (nieuw proces)

Antwoorden eigenaar (2 dec 2026):
- **Wie:** meerdere mensen door elkaar.
- **Waar:** één mailbox, `admin@q4s.nl`.
- **Als iets niet klopt:** per geval kiezen (mail naar ZZP'er na klik / zelf bellen en op wacht /
  zelf aanpassen en goedkeuren met notitie).
- **Grootste ergernis:** alles moet handmatig en het zijn te veel stappen.

## Doel
Van "elke week per persoon een dossier openen" naar: **het systeem doet alles, de mens handelt
alleen de uitzonderingen af, met één klik per uitzondering.**

## Nieuwe flow

1. **Binnenkomst (automatisch, elk uur op werkdagen)**
   Mail op `admin@q4s.nl` → bijlagen eruit → gecombineerde PDF gesplitst in timesheet + factuur →
   uitgelezen → gekoppeld aan persoon, plaatsing en week. Mail zonder timesheet/factuur wordt
   genegeerd (blijft gewoon in de mailbox).

2. **Controle (automatisch)**
   Per week: getekend? uren timesheet = uren factuur? tarief = plaatsing? btw klopt? overuren?
   - **Alles klopt →** week staat direct op *Klaar om te factureren*. Niemand hoeft hem te openen.
   - **Iets klopt niet →** week komt in de lijst *Uitzonderingen*.
   - **Iets ontbreekt** (alleen timesheet of alleen factuur) → *Wacht op…*, met na X dagen
     een herinnering-voorstel.

3. **Uitzonderingen afhandelen (mens, één scherm)**
   Eén lijst, belangrijkste bovenaan. Per regel staat de fout in gewone taal
   ("Handtekening ontbreekt", "Factuur 44 u, timesheet 40 u") en **drie knoppen**:
   - **Mail ZZP'er** → voorgeschreven mail met wat er mist, jij klikt Versturen.
   - **Op wacht** → je belt/regelt het zelf; week blijft geparkeerd met jouw notitie.
   - **Zelf oplossen** → paneel met document links en velden rechts; aanpassen + notitie →
     Goedkeuren.
   Elke actie wordt gelogd (wie, wanneer, oud → nieuw).

4. **Samenwerken (meerdere mensen)**
   - Bij een uitzondering zie je **wie ermee bezig is** (avatar). Klik *Oppakken* = jij bent eigenaar;
     anderen zien dat en slaan hem over.
   - Geen dubbel werk: een week die iemand anders al goedkeurde verdwijnt direct uit de lijst.

5. **Altijd handmatig kunnen**
   - Zelf een bestand slepen naar een persoon/week (als een ZZP'er niet mailt of iets verkeerd
     gekoppeld is).
   - Een goedgekeurde week heropenen.
   - Elk uitgelezen veld aanpassen.

## Wat dit scheelt (t.o.v. nu)
| Nu | Nieuw |
|---|---|
| Elke week elke persoon openen | Alleen uitzonderingen openen |
| Groene weken handmatig doorzetten | Gaan vanzelf door |
| Mailbox 1×/dag | Elk uur |
| Niet zichtbaar wie wat doet | "Opgepakt door …" per regel |
| Fout oplossen = zoeken waar | Fout staat in de regel + 3 knoppen |

## Open punten voor de bouw
- Herinnering na hoeveel dagen? (voorstel: 2 werkdagen na het einde van de week)
- `admin@q4s.nl` controleren als ingestelde intake-mailbox (staat nu op een andere/onbekende
  mailbox in de instellingen; niet zelf wijzigen zonder akkoord).
- "Oppakken" vraagt één klein veld in de database (wie/wanneer). In v2 alleen tonen, pas
  opslaan bij livegang.

## Aanvulling eigenaar (2 dec 2026)
- **Herinnering:** woensdag 08:00 na de eerste maandag na de periode. Keuze per bedrijf:
  concept klaarzetten (jij klikt Versturen) óf automatisch versturen.
- **Ritme per persoon:** elke week · elke maand · elke N weken (vanaf startweek) · half jaar.
  Rekenregel gebouwd + getest: `src/lib/inleverritme.ts` (`tests/inleverritme.test.ts`).
- **Uitzonderingen als vinkjes per persoon:** herinnering aan/uit · uren via klantportal (geen
  handtekening nodig) · loon i.p.v. factuur · btw verlegd · altijd zelf controleren.
- **Afsprakenkaart per persoon:** tarief, overuren-trappen (bv. 9e–10e uur 125%, 11e+ 150%),
  max. uren/dag, toeslagen (za/zo/ploeg/offshore/buitenland/km) in gewone taal, met bron-artikel
  uit het contract en een rekenvoorbeeld van de week. Bestaande motor: `src/lib/toeslag.ts`.
  AI vult de kaart voor uit het contract (`contract-tarieven.ts`), mens bevestigt per regel.
- **Leren:** elke handmatige correctie wordt al opgeslagen (`TimesheetCorrection`). Nieuw: patronen
  (≥2× dezelfde correctie) worden een voorstel "Afspraak maken" dat de mens overneemt of negeert.
- Mockup: `mockups/a1-afspraken.html`.
- **Bij livegang nodig (database):** ritme + startweek + uitzonderings-vinkjes per plaatsing,
  instelling "herinnering automatisch", "opgepakt door" per uitzondering, extra overuren-trappen
  als 2 trappen niet genoeg blijken. v2 is alleen-lezen, dus dit gaat mee met de overstap.
