# Plan: hub "Online" — vacatures van maken tot online (website → LinkedIn, later Instagram/TikTok)

Datum: 2026-12-09 · branch `v2` · worktree `C:/Hermes Agent/q4s-dashboard-v2`

## Context (lees eerst)
- ALLE harde regels uit `docs/superpowers/plans/2026-12-08-lijsten-nieuwe-stijl.md` gelden (alleen-lezen v2 → schrijf-acties
  `NogNiet`; geen deps/migraties/schema-wijzigingen; nooit `.env`; commit per taak vanuit repo-root met expliciete paden
  (`git add <paden>`, nooit `-A`), nooit `git -C`, nooit pushen; gate `npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`;
  routes 307 niet 500; actieknoppen in vaste cellen). Bouwstenen `src/components/ui/lijst.tsx`, `src/lib/lijst.ts`.
- Er zijn eerder/tegelijk runs geweest voor facturatie en contracten: raak `src/app/(app)/facturatie/` en `src/app/(app)/contracten/`
  NIET aan.
- Nu: hub **Recruitment** (`src/components/nav.ts` rond r.180) bevat "Vacatures" (`/crm/vacatures`, sectie Werving) en verborgen
  `/vacatures` ("Uitwerken & publiceren"). Hub **Socials** (r.206, href `/socials`) bevat Overzicht, LinkedIn-studio
  (`/website/linkedin`), LinkedIn-afbeelding, Campagnelinks (`/socials/talentpool`). Er bestaan ook `src/app/(app)/website/`,
  `vacatures/`, `vacaturehub/`, `posts/`, `crm/vacatures`. Bekijk ze allemaal en hergebruik wat er al is (AI-tekst, website-publicatie,
  LinkedIn-studio, afbeelding) — de waarde zit in die bestaande functies, de nieuwe flow moet ze aan elkaar rijgen.
- Rechten: hubs/pagina's worden per gebruiker aangevinkt (`AppUser.allowedHubs/allowedPages`, migratie-map in `nav.ts`
  `migrateAccessHrefs` / oude→nieuwe hrefs). Bij verplaatsen/hernoemen: oude hrefs mappen zodat bewaarde rechten blijven werken,
  en `next.config.ts`-redirects voor oude URL's.

## Wens van de eigenaar
1. **Vacatures weg uit Recruitment**, naar de hub die nu Socials heet.
2. **Socials heet voortaan "Online"** (label, tegel op het startscherm, kruimelpad, app-kiezer; route mag `/socials` blijven of
   `/online` worden — kies `/online` met redirects als dat netjes kan, anders label-only; leg de keuze uit).
3. Een **compleet nieuwe flow** in één overzicht, onder één dak:
   **Vacature maken → Tekst (op elke manier een goede tekst) → Website (online op q4s.nl) → Social (nu LinkedIn; later Instagram, TikTok)**.

## Taken
### T1 Navigatie + naam
- Hub "Socials" → "Online"; vacature-items uit Recruitment naar Online. Menu Online (voorstel, pas aan op wat bestaat):
  **Overzicht** (de flow) · **Vacatures** · **Teksten** · **Website** · **LinkedIn** · **Campagnelinks** · (CV-generator blijft waar hij
  is als aparte hub). Instagram en TikTok als zichtbare maar uitgegrijsde kanalen ("binnenkort") in de flow — GEEN lege pagina's
  als menu-item.
- Rechten-migratie + redirects + test (bestaande test `tests/nav-access.test.ts` uitbreiden: oude hrefs → nieuwe).
- Recruitment-overzicht / dashboards die naar `/crm/vacatures` linken: links laten werken (redirect of bijgewerkt).
### T2 Overzicht = de flow (`/online` of `/socials`)
- Bovenaan de 4 stappen als tegels (zoals "Deze week" bij Facturatie): **Vacature** (aantal open / concept) · **Tekst** (aantal
  zonder goedgekeurde tekst) · **Website** (online op q4s.nl / klaar om online te zetten) · **Social** (gepost op LinkedIn / nog niet;
  Instagram + TikTok als grijze "binnenkort"-kanalen). Klik op een tegel = filter van de lijst eronder.
- Eronder één lijst in de nieuwe stijl (één rij per vacature) met een **voortgangsbalkje per stap** (4 bolletjes: ✓ / bezig / leeg),
  kolommen functie (+ discipline), opdrachtgever, stap-bolletjes, laatst bijgewerkt; rij-acties in vaste cellen: Tekst · Website ·
  LinkedIn · (Instagram/TikTok later). Snel-paneel per vacature met de 4 stappen verticaal en per stap de knop naar de juiste plek.
- Pure logica (stapstatus per vacature uit bestaande velden, bv. website-tekst/gepubliceerd/LinkedIn-post) in `src/lib/online-flow.ts`
  + test. Zoek in `prisma/schema.prisma` (`model Vacancy` e.a.) welke velden dit al bijhouden; verzin niets — ontbreekt een veld
  (bv. "gepost op LinkedIn"), leid het af uit bestaande data (posts-tabel?) of toon "onbekend" en meld het in het eindrapport.
### T3 Vacature-pagina's in de flow
- **Vacatures**-lijst (de huidige `/crm/vacatures` + `/vacatures`) in de nieuwe stijl, verplaatst naar Online. Behoud: AI-knop
  "zoek kandidaat" (die hoort bij recruitment — laat hem in de rij staan, het is nuttig), filters discipline/opdrachtgever, pipeline-tellers.
- **Vacature-detail** als dossier met tabbladen = de stappen: **Gegevens** · **Tekst** · **Website** · **Social**.
  - Tekst: alle bestaande manieren om tekst te maken samen (AI genereren, herschrijven, toon/lengte kiezen, handmatig) — hergebruik
    wat er is (LinkedIn-studio, website-tekst-generatie, `src/lib/linkedin-*`, AIDA-tests). Varianten per kanaal (website lang,
    LinkedIn kort, later Instagram/TikTok) naast elkaar, met kopiëren. Genereren mag als het geen DB-schrijf is; opslaan = `NogNiet`.
  - Website: preview zoals op q4s.nl + status; "Online zetten" = `NogNiet`.
  - Social: LinkedIn-post (tekst + afbeelding via bestaande LinkedIn-afbeelding) met kopiëren/openen; Instagram + TikTok als grijze
    kaarten "binnenkort".

## Eindrapport
Per taak: commit-hash, menu voor/na, routes + redirects, welke bestaande functies waar terugkomen, welke velden de stapstatus voeden
(en wat "onbekend" is), wat `NogNiet` is, tests-aantal.
