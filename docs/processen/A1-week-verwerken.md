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
