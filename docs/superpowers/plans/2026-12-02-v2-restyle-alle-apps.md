# Plan: v2 restyle of ALL apps (Databricks look)

Visual source of truth: `mockups/v2-structuur.html` (open it, read its CSS + the `ICONS` object).
Inspiration notes: `docs/design/inspiratie-databricks-domino.md`.

## Hard constraints
- Work ONLY in this worktree (`C:/Hermes Agent/q4s-dashboard-v2`, branch `v2`). Never touch the live repo.
- Do NOT touch `src/proxy.ts`, `package.json`, `vercel.json`, `prisma/`, server actions, `src/lib/**`
  business logic, `.env*`. This is a pure presentation change: no data, route, permission or behaviour change.
- No new dependencies (lucide-react stays for small UI icons; illustrated icons are inline SVG).
- Keep every existing manual action/button reachable (owner rule: automation never removes the manual path).
- `prefers-reduced-motion` turns all animation off. Phone-first: nothing may overflow at 375px.

## Batch 1 (this run) — foundation; restyles every page at once
1. **Tokens** `src/app/globals.css` `@theme`:
   - `brand-*` scale → Databricks orange: 50 #fff4f2, 100 #ffe4de, 200 #ffc9be, 300 #ffa797,
     400 #ff806b, 500 #ff6b53, 600 #ff5f46 (primary), 700 #e2412a (hover), 800 #b8321f.
   - Add `--color-accent-light: #ffbcae` (light icon tone) and canvas `#f5f5f6`.
   - Keep `ink-*` (neutral text/lines) and status colours; status must stay visually distinct from accent
     (green #12976a, amber #a16207, red #c0262d).
   - Radii: cards 8px, buttons/inputs 6px. Remove big shadows/gradients.
2. **Shell** `src/components/app-shell.tsx`: grey canvas, sidebar on canvas (section labels uppercase 11px,
   active item = brand-50 bg + brand-700 text + brand-600 icon), content in a floating white panel
   (border ink-200, radius 10, 10px margin; full-bleed on <900px). Keep WerkplekKiezer, badges, notifications,
   mobile drawer, breadcrumb, all behaviour. Add one primary "+ Nieuw" button under the kiezer with a menu
   linking EXISTING create routes (find them: kandidaten/nieuw, plaatsingen new, facturatie upload, cv inlezen,
   klanten new — only routes that exist; omit otherwise).
3. **UI kit** `src/components/ui/*` (button, card, badge, table, page-header, stat-card, hub-card, empty-state,
   filter-tegels, field/select/inputs focus ring): match mockup (primary button = brand-600, focus ring brand-200,
   underline tabs with brand-600 bar, tables with ink-50 header row and uppercase 11.5px headers, tabular nums).
   Change the components, not the pages.
4. **Illustrated icons** new `src/components/ui/app-icon.tsx`: `<AppIcon name size animate />` rendering inline
   SVG (viewBox 48) two-tone: solid `brand-600`, light `#ffbcae`, white details. Port the mockup ICONS
   (rapport, agenda, vacature, social, cv, audit, cloud, team, archief, gear, search, send, coins, user, phone,
   cert, tray, building) + draw 4 new ones in the same geometric style: `receipt` (Facturatie),
   `contract` (doc + signature, Contracten), `clipboard` (Evaluaties), `database` (Data).
   Hub mapping: Analytics→rapport, Facturatie→receipt, Gegevens→building, Contracten→contract,
   Evaluaties→clipboard, Agenda→agenda, Recruitment→team, Socials→social, CV's→cv, Data→database,
   Audits→audit, Instellingen→gear. Add an `illustration` field to `NavHub` in nav.ts (only that field).
   Animations exactly like the mockup (keyframes in globals.css, classes bar/pl/lf/wr/dr/up/sp/fl/sh/sw/dp/wb with
   transform-box fill-box ONLY on animated parts). Loop when inside `.icons-play` container, else on hover.
5. **Start page** `src/app/(app)/page.tsx` = "Alle apps" launcher like the mockup: 96px white rounded tiles with
   AppIcon (52px, animating), label + subtitle, existing action-count badge (brand-50/brand-700), staggered
   pop-in, pause/play button (aria-label), respects permissions exactly as now (`accessibleHubs`).
   Also use the AppIcon (40px) in each hub's WerkplekKiezer entry and in `hub-card`.
6. **Tests**: run the full suite. If a test encodes the OLD monochrome rule (e.g. "no orange"/"black primary"),
   update it to the new v2 rule and say so in the summary; never weaken unrelated assertions.
   Add `tests/app-icon.test.ts`: every hub in HUBS has an `illustration` that exists in the icon map.

## Verify (must pass)
`npx tsc --noEmit && node --import tsx --test tests/*.test.ts && git diff --check`
Do NOT commit, push or run `npm run build`. End with the list of changed files and any test you changed + why.

## Batch 2+ (later, per app, after owner review)
Per app: rework its landing/list pages into the new patterns (tabs with icons, Aanpassen-drawer, metric strip),
starting with Facturatie → Deze week, then Recruitment (beoordelen-kaarten), then the rest.
