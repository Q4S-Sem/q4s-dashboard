# v2 backlog — één voor één, korte runs, na elke stap tonen

Werkwijze (eigenaar, 2026-12-09): geen lange wachtrijen. Eén onderdeel tegelijk; na elk onderdeel: gate, browser-check,
schermafbeelding naar de eigenaar, push. Kleine dingen direct zelf. Plannen staan klaar in `docs/superpowers/plans/`.

| # | Onderwerp | Plan | Status |
|---|-----------|------|--------|
| 0 | Facturatie: inkoop/verkoop/bonnetjes, afwijkingen, afspraken per persoon | 2026-12-09-facturatie-ronde3.md | klaar (58214cb, 986ae27, 96a9ef9) |
| 1 | Zijpaneel overal vergrootbaar (+ open als pagina) | 2026-12-09-paneel-vergroten.md | klaar (00b8716) |
| 2 | Inkoopfactuur ↔ timesheets koppelen | 2026-12-09-inkoop-timesheet-koppeling.md | klaar (a6b21c3, 315bb10, 848254f, abac89b) |
| 3 | Contracten: mappen, verval 30 d + melding, nieuw/blanco strakker | 2026-12-09-contracten-mappen.md | klaar (3cbf9b1, 021a0a9, 766b561) |
| 4 | Hub "Online": vacatures → tekst → website → social | 2026-12-09-online-hub.md | klaar (b42dde4, 621b219, 96ae4d0, 951dcd4, 8e3bb7e) |
| 5 | Agenda: één pagina (menu al opgeschoond 875c08b), telefoonfeed, Outlook @q4s.nl, belangrijke lagen, te-doen | 2026-12-09-agenda-koppeling.md | klaar (f1fb7f1, f463cd1, 43fe826, 3cb921e, e78e778) — Outlook→dashboard wacht op `Calendars.Read` in Entra |
| 6 | CV opmaak (eigenaar 2026-12-13): één pagina, upload → korter Q4S-CV met profieltekst + Gjil/info@ → mappen → live bewerken → PDF | 2026-12-09-cv-layout.md (+aanvulling) | klaar (c98b60d, e3e848e, 01d6c31, 7d7a9ef, 3100ff4, 91767c0, 30be944, 976b52c, 2b806dd, 7ef4c1e) — editor + "Goedkeuren & PDF" in de browser; **uploaden werkt nu in proefmodus** (eigenaar akkoord 2026-12-13: alleen POST /api/cv-opmaak/uitlezen is uitgezonderd van de alleen-lezen-blokkade; leest in het geheugen uit, schrijft niets in DB/R2/verbruikslog, resultaat in sessionStorage → /cv-opmaak/nieuw). Opslaan, goedkeuren-status en een CV uit een bestaand dossier opmaken blijven NogNiet tot livegang |
| 7 | Recruitment-flow: Overzicht, Beoordelen (EU-filter vooraf), Talentpool + AI-match, Pipeline → Geplaatst → Contract | 2026-12-10-recruitment-flow.md | T1+T2 klaar (0c6fa41, a2a6496), T3+T4 volgen |
| — | Ronde 3 overige hubs (CRM, Analytics, Data, Audits, Instellingen) | nog te schrijven | later |

Open vraag aan eigenaar: buiten-EU-kandidaten tonen op /kandidaten/beschikbaar? (nu verborgen, voetregel meldt aantal)
