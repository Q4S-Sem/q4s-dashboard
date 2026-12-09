# Plan: snel-paneel overal vergrootbaar (één gedeeld paneel)

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context
- ALLE harde regels uit `docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md` gelden (gate, commit per taak met expliciete paden,
  nooit `git -C`/`-A`/push/`.env`, routes 307).
- Elke lijst heeft nu een eigen snel-paneel (`<aside aria-label="Snel-paneel …">`) rechts: o.a. `klanten/KlantenTable.tsx`,
  `medewerkers/MedewerkersTable.tsx`, `plaatsingen/PlaatsingenTable.tsx`, `kandidaten/KandidatenTable.tsx`, `kandidaten/BinnenTable.tsx`,
  `certificeringen/CertificeringenTable.tsx`, `contracten/ContractenTable.tsx`, `evaluaties/EvaluatiesTable.tsx`, facturatie
  (inkoop/verkoop/bonnetjes/afspraken/…) en mogelijk `src/components/ui/lijst-shell.tsx`. Grep op `Snel-paneel`, `SnelPaneel`,
  `fixed inset-y-0 right-0` en `max-w-[440px]` om ze ALLEMAAL te vinden.

## Wens van de eigenaar
In elk zijpaneel een knop om het te **vergroten**: als je iets beter wilt zien of moet aanpassen is een hele pagina makkelijker
dan een smalle zijbalk. Overal in het dashboard.

## Ontwerp (root cause = één gedeeld onderdeel, niet per lijst plakken)
1. Nieuw `src/components/ui/zij-paneel.tsx` (client): `<ZijPaneel titel sub icoon open sluit volledigHref? children acties?>`.
   - Kopbalk: icoon/Initiaal, titel + sub, rechts in vaste volgorde: **Vergroten** (`Maximize2`, title "Vergroten") ·
     **Open als pagina** (`ExternalLink`/`ArrowUpRight`, alleen als `volledigHref` er is, title "Open volledige pagina") · **Sluiten** (`X`, Esc).
   - Vergroten = het paneel wordt breed: `inset-2.5` over het hele werkvlak naast de zijbalk (laat de app-zijbalk links zichtbaar,
     ≥900px: `left-[246px]`; op mobiel is het al schermvullend), inhoud krijgt `max-w-5xl mx-auto` en mag in 2 kolommen
     (`@container`/grid) zodat het als een pagina leest. Knop wordt dan **Verkleinen** (`Minimize2`). Keuze onthouden in
     `localStorage` (`q4s-paneel-groot`) zodat het de volgende keer groot opent. Toets `F` (buiten invoervelden) wisselt.
   - Gedeelde gedragingen die nu per lijst gedupliceerd zijn (Esc sluiten, focus, animatie, schaduw, `z-40`) verhuizen hierheen.
   - Achtergrond bij groot: lichte overlay op de lijst (klik = verkleinen, niet sluiten).
2. Alle bestaande snel-panelen ombouwen naar `ZijPaneel` (inhoud ongewijzigd). `volledigHref` = het bestaande dossier/detail
   (klant, medewerker, plaatsing, kandidaat, certificaat-map, contract, evaluatie, facturatie-weekpagina, …) waar dat er is.
   Inhoud die in groot formaat beter past (bv. inkoop↔verkoop naast elkaar, documentpreviews) mag responsief breder uitlopen
   (`@container` breakpoints), maar niets van de inhoud weghalen.
3. Facturatie: wordt door een andere run aangepast vóór deze; neem de facturatie-panelen in de staat waarin ze dan zijn.
4. Test: pure helper voor de localStorage-voorkeur is triviaal → geen test nodig; wel een test die (met grep over `src/`)
   faalt als er nog een `<aside aria-label="Snel-paneel` buiten `zij-paneel.tsx` staat (zodat nieuwe lijsten het gedeelde paneel gebruiken).

## Eindrapport
Commit-hash, lijst van alle omgebouwde panelen met hun `volledigHref`, tests-aantal.
