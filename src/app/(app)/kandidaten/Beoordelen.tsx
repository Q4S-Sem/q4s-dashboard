"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight, Briefcase, CircleSlash, Copy, FileText, Kanban, Loader2, Mail, Search,
  Sparkles, ThumbsUp, Plus, Users, Globe, AlertTriangle,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { Eigenschap, Pil, Weergaven } from "@/components/ui/lijst";
import { PhoneButton } from "@/components/ui/phone-button";
import { KopieerKnop } from "@/components/ui/kopieer-knop";
import { DocumentViewer } from "@/components/document-viewer";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { setCandidateRating } from "./actions";
import { cn } from "@/lib/utils";
import { sinds } from "@/lib/lijst";
import {
  MAPPEN, afwijsBericht, binnenkomstLabel, dubbelMelding, kerngegevens, mapVanRij,
  voorzet, wachttijd, zoekTekst,
  type BeoordeelMap, type BeoordeelRij, type BeoordeelSpoor, type Dubbel, type VoorzetBron,
} from "@/lib/beoordelen";

// ---------------------------------------------------------------------------
// BEOORDELEN — het scherm waar de recruiter cv's wegwerkt.
//
// Twee kolommen: links de wachtrij (oudste eerst, met de wachttijd in
// werkdagen), rechts het cv inline met de kerngegevens erboven en drie knoppen
// op een vaste plek: goed → talentpool · twijfel · niet geschikt.
//
// Sneltoetsen: 1/2/3 oordelen, J/K (of ↓/↑) volgende/vorige, "/" zoeken. Een
// oordeel zet de rating met `setCandidateRating` en springt meteen door naar de
// volgende: wegwerken is één beweging, niet klikken-en-terugzoeken.
//
// Rekenen en beslissen doet de pure laag (src/lib/beoordelen.ts): mapindeling,
// volgorde, wachttijd, de voorzet uit de matchregels en het concept-bericht.
// ---------------------------------------------------------------------------

/** De drie oordelen, in deze volgorde en op deze toets. */
const OORDELEN = [
  { waarde: "GOED", toets: "1", kort: "Goed", knop: "Goed → talentpool", icoon: <ThumbsUp className="h-4 w-4" /> },
  { waarde: "REDELIJK", toets: "2", kort: "Twijfel", knop: "Twijfel", icoon: <AlertTriangle className="h-4 w-4" /> },
  { waarde: "NIET_MEER", toets: "3", kort: "Niet geschikt", knop: "Niet geschikt", icoon: <CircleSlash className="h-4 w-4" /> },
] as const;

const SPOREN: { id: BeoordeelSpoor; label: string; href: string }[] = [
  { id: "PROJECT", label: "Projecten", href: "/kandidaten" },
  { id: "VAST", label: "Vast", href: "/kandidaten?spoor=VAST" },
  { id: "ALLES", label: "Alles", href: "/kandidaten?spoor=ALLES" },
];

const KOPJE = "mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

export function Beoordelen({
  rijen,
  dubbel,
  vacatures,
  nu: nuIso,
  spoor,
  beginMap,
  beginZoek,
}: {
  rijen: BeoordeelRij[];
  /** Per kandidaat-id de bestaande kandidaat die erop lijkt (als die er is). */
  dubbel: Record<string, Dubbel>;
  vacatures: VoorzetBron[];
  /** Peildatum van de server, zodat server en client dezelfde wachttijd tonen. */
  nu: string;
  spoor: BeoordeelSpoor;
  beginMap: BeoordeelMap;
  beginZoek: string;
}) {
  const nu = React.useMemo(() => new Date(nuIso), [nuIso]);
  const [map, setMap] = React.useState<BeoordeelMap>(beginMap);
  const [q, setQ] = React.useState(beginZoek);
  const [actiefId, setActiefId] = React.useState<string | null>(null);
  /** Welk oordeel er op dit moment wordt weggeschreven (knoppen even op slot). */
  const [bezigMet, setBezigMet] = React.useState<string | null>(null);
  const [fout, setFout] = React.useState<string | null>(null);
  const [, startTransition] = React.useTransition();
  const zoekRef = React.useRef<HTMLInputElement>(null);

  const term = q.trim().toLowerCase();
  const inMap = React.useMemo(() => new Map(rijen.map((r) => [r.id, mapVanRij(r)])), [rijen]);
  const zichtbaar = React.useMemo(
    () => rijen.filter((r) => inMap.get(r.id) === map && (!term || zoekTekst(r).includes(term))),
    [rijen, inMap, map, term],
  );

  // De gekozen rij, of anders bovenaan beginnen — zo valt de selectie nooit weg
  // als je van map wisselt of zoekt.
  const actief = zichtbaar.find((r) => r.id === actiefId) ?? zichtbaar[0] ?? null;
  const index = actief ? zichtbaar.findIndex((r) => r.id === actief.id) : -1;

  const ga = React.useCallback(
    (stap: number) => {
      if (zichtbaar.length === 0) return;
      const volgende = Math.min(zichtbaar.length - 1, Math.max(0, index + stap));
      setActiefId(zichtbaar[volgende].id);
      setFout(null);
    },
    [index, zichtbaar],
  );

  /**
   * Het oordeel wegschrijven en doorgaan. De volgende kandidaat wordt vóór het
   * opslaan gekozen: alle drie de oordelen halen deze kandidaat uit de map (ook
   * "twijfel", die verhuist naar het mapje Twijfel), dus daarna is er geen "hier
   * stond ik" meer en zou de selectie terugvallen naar bovenaan de lijst.
   */
  const oordeel = React.useCallback(
    (waarde: string) => {
      if (!actief || bezigMet) return;
      const volgende = zichtbaar[index + 1] ?? zichtbaar[index - 1] ?? null;
      const fd = new FormData();
      fd.set("id", actief.id);
      fd.set("rating", waarde);
      setBezigMet(waarde);
      setFout(null);
      startTransition(async () => {
        try {
          await setCandidateRating(fd);
          setActiefId(volgende?.id ?? null);
        } catch {
          setFout(
            "Het oordeel is niet opgeslagen. Ververs de pagina en probeer het nog een keer — er is niets gewijzigd.",
          );
        } finally {
          setBezigMet(null);
        }
      });
    },
    [actief, bezigMet, index, zichtbaar],
  );

  // Sneltoetsen: 1/2/3 oordelen, J/K (of ↓/↑) door de rij, "/" naar zoeken.
  React.useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      const k = e.key.toLowerCase();
      if (k === "/") {
        e.preventDefault();
        zoekRef.current?.focus();
      } else if (k === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        ga(1);
      } else if (k === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        ga(-1);
      } else {
        const gekozen = OORDELEN.find((o) => o.toets === e.key);
        if (gekozen) oordeel(gekozen.waarde);
      }
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, [ga, oordeel]);

  // De gekozen rij in beeld houden als je met het toetsenbord loopt.
  React.useEffect(() => {
    if (actief) document.getElementById(`rij-${actief.id}`)?.scrollIntoView({ block: "nearest" });
  }, [actief]);

  const tabs = MAPPEN.map((m) => ({ ...m, aantal: rijen.filter((r) => inMap.get(r.id) === m.id).length }));

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Beoordelen <span className="font-semibold text-ink-300">{zichtbaar.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Alle cv&rsquo;s uit de website, uit cv@q4s.nl en handmatig — al gefilterd op EU. Lees het cv rechts en kies:
            goed gaat naar de talentpool.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <nav aria-label="Spoor" className={SEGMENT_GROEP}>
            {SPOREN.map((s) => (
              <Link key={s.id} href={s.href} scroll={false} className={segmentVariants(s.id === spoor)}>
                {s.label}
              </Link>
            ))}
          </nav>
          <Link href="/kandidaten/alle" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Users className="h-4 w-4" /> Talentpool
          </Link>
          <Link
            href={`/kandidaten/nieuw${spoor === "VAST" ? "?spoor=VAST" : ""}`}
            className={buttonVariants({ size: "sm" })}
          >
            <Plus className="h-4 w-4" /> Kandidaat
          </Link>
        </div>
      </div>

      {/* Werkbalk: de mappen + zoeken */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven opties={tabs} actief={map} onKies={setMap} />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, functie, plaats…"
            aria-label="Zoek in de wachtrij"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        <span className="text-[12.5px] text-ink-400">
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px]">J</kbd>
          {" / "}
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px]">K</kbd> volgende · vorige
        </span>
      </div>

      {/* Twee kolommen: de wachtrij en het cv */}
      <div className="grid min-h-[60vh] grid-cols-1 lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
        <div className="border-ink-100 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto lg:border-r">
          {zichtbaar.length === 0 ? (
            <p className="px-6 py-10 text-[13.5px] text-ink-500">
              {map === "wachtrij"
                ? "De wachtrij is leeg — alles is beoordeeld."
                : map === "twijfel"
                  ? "Niemand als twijfel geparkeerd."
                  : "Niemand buiten de EU/EER in de wachtrij."}
              {term && ` Geen treffer voor “${q}”.`}
            </p>
          ) : (
            <ul>
              {zichtbaar.map((r) => (
                <Rij
                  key={r.id}
                  r={r}
                  nu={nu}
                  dubbel={dubbel[r.id]}
                  actief={actief?.id === r.id}
                  kies={() => {
                    setActiefId(r.id);
                    setFout(null);
                  }}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0">
          {actief ? (
            <Dossier
              r={actief}
              nu={nu}
              dubbel={dubbel[actief.id]}
              vacatures={vacatures}
              oordeel={oordeel}
              bezigMet={bezigMet}
              fout={fout}
              positie={`${index + 1} van ${zichtbaar.length}`}
            />
          ) : (
            <p className="px-6 py-10 text-[13.5px] text-ink-400">Kies links een kandidaat om zijn cv te lezen.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Eén regel in de wachtrij: wie, hoe lang hij wacht en wat eraan opvalt. */
function Rij({
  r,
  nu,
  dubbel,
  actief,
  kies,
}: {
  r: BeoordeelRij;
  nu: Date;
  dubbel?: Dubbel;
  actief: boolean;
  kies: () => void;
}) {
  const w = wachttijd(r, nu);
  return (
    <li id={`rij-${r.id}`}>
      <button
        type="button"
        onClick={kies}
        aria-current={actief ? "true" : undefined}
        className={cn(
          "flex w-full items-start gap-2.5 border-b border-l-2 border-b-ink-100 px-5 py-2.5 text-left transition-colors",
          actief ? "border-l-brand-600 bg-brand-50" : "border-l-transparent hover:bg-ink-50",
        )}
      >
        <Avatar name={r.naam} src={r.foto} size="sm" plain />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13.5px] font-semibold text-ink-900">{r.naam}</span>
            {r.cv && <FileText aria-label="cv aanwezig" className="h-3.5 w-3.5 shrink-0 text-ink-300" />}
          </span>
          <span className="block truncate text-[12px] text-ink-500">
            {[r.headline ?? (r.discipline ? labelFor(DISCIPLINES, r.discipline) : null), r.locatie]
              .filter(Boolean)
              .join(" · ") || "geen functie bekend"}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1">
            {r.herkomst === "BUITEN_EU" && <Vlag toon="rood">buiten EU</Vlag>}
            {r.herkomst === "ONBEKEND" && <Vlag toon="grijs">herkomst onbekend</Vlag>}
            {dubbel && <Vlag toon="amber">mogelijk dubbel</Vlag>}
            {r.inPipeline && <Vlag toon="violet">in pipeline</Vlag>}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <Pil toon={w.toon}>{w.label}</Pil>
        </span>
      </button>
    </li>
  );
}

const VLAG: Record<string, string> = {
  rood: "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-700",
  violet: "bg-violet-50 text-violet-700",
  grijs: "bg-ink-100 text-ink-500",
};

function Vlag({ toon, children }: { toon: keyof typeof VLAG; children: React.ReactNode }) {
  return (
    <span className={cn("rounded-full px-1.5 text-[9.5px] font-bold uppercase", VLAG[toon])}>{children}</span>
  );
}

/** Rechts: de kerngegevens, de drie knoppen, de meldingen en het cv zelf. */
function Dossier({
  r,
  nu,
  dubbel,
  vacatures,
  oordeel,
  bezigMet,
  fout,
  positie,
}: {
  r: BeoordeelRij;
  nu: Date;
  dubbel?: Dubbel;
  vacatures: VoorzetBron[];
  /** Oordeel vastleggen en doorgaan naar de volgende. */
  oordeel: (waarde: string) => void;
  /** Welk oordeel er nu wordt weggeschreven, of null. */
  bezigMet: string | null;
  fout: string | null;
  positie: string;
}) {
  const w = wachttijd(r, nu);
  const v = React.useMemo(() => voorzet(r, vacatures), [r, vacatures]);
  const concept = React.useMemo(() => afwijsBericht(r), [r]);

  return (
    <div className="divide-y divide-ink-100">
      {/* Wie het is */}
      <div className="flex flex-wrap items-start gap-3 px-6 py-4">
        <Avatar name={r.naam} src={r.foto} size="md" plain />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[17px] font-bold tracking-[-0.02em] text-ink-900">
            <span className="truncate">{r.naam}</span>
            <Pil toon={w.toon}>{w.label}</Pil>
          </h2>
          <p className="truncate text-[13px] text-ink-500">
            {[r.headline, r.discipline ? labelFor(DISCIPLINES, r.discipline) : null, r.locatie]
              .filter(Boolean)
              .join(" · ") || "—"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="mr-1 text-[12px] text-ink-400 tabular-nums">{positie}</span>
          <PhoneButton phone={r.telefoon} name={r.naam} />
          {r.email ? (
            <a href={`mailto:${r.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Mail className="h-4 w-4" /> Mailen
            </a>
          ) : (
            <span />
          )}
          <Link href={`/kandidaten/${r.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Dossier <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* De drie knoppen — vaste plek, vaste volgorde, altijd alle drie */}
      <div className="px-6 py-3.5">
        <div className="grid max-w-2xl grid-cols-3 gap-2">
          {OORDELEN.map((o) => (
            // Vaste cellen: alle drie de knoppen staan er altijd, in deze
            // volgorde en op dezelfde maat (`[&>*]:w-full` vult de cel).
            <div key={o.waarde} className="[&>*]:w-full">
              <button
                type="button"
                onClick={() => oordeel(o.waarde)}
                disabled={bezigMet !== null}
                title={`${o.kort} — en door naar de volgende (toets ${o.toets})`}
                className={buttonVariants({
                  variant: o.waarde === "GOED" ? "primary" : "outline",
                  size: "sm",
                })}
              >
                {bezigMet === o.waarde ? <Loader2 className="h-4 w-4 animate-spin" /> : o.icoon} {o.knop}
                <kbd className="ml-1 rounded border border-current/30 px-1 font-mono text-[10px] opacity-70">
                  {o.toets}
                </kbd>
              </button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-ink-500">
          {fout ? (
            <span className="font-semibold text-red-700">{fout}</span>
          ) : (
            <>
              Goed gaat naar de talentpool, twijfel blijft in de map Twijfel, niet geschikt verdwijnt uit de wachtrij.
              Niets wordt gewist en er gaat nooit automatisch een bericht uit.
            </>
          )}
        </p>
      </div>

      {/* Wat we al weten + de meldingen */}
      <div className="grid gap-5 px-6 py-4 lg:grid-cols-2">
        <div>
          <p className={KOPJE}>Kerngegevens</p>
          {kerngegevens(r).map((k) => (
            <Eigenschap key={k.label} icoon={<Briefcase />} label={k.label}>
              {k.waarde}
            </Eigenschap>
          ))}
          <Eigenschap icoon={<Globe />} label="Herkomst">
            {r.herkomst === "EU" ? "EU/EER" : r.herkomst === "BUITEN_EU" ? "buiten de EU/EER" : null}
          </Eigenschap>
          <Eigenschap icoon={<FileText />} label="Binnen">
            {sinds(r.binnen, nu)}
          </Eigenschap>
        </div>

        <div className="space-y-2.5">
          {r.herkomst === "BUITEN_EU" && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-800">
              Herkend als buiten de EU/EER (op land of telefoonnummer) en daarom apart gezet. Niets is gewist:
              terugzetten in de wachtrij kan zodra v2 mag schrijven.
            </p>
          )}
          {r.herkomst === "ONBEKEND" && (
            <p className="rounded-lg border border-ink-200 bg-ink-50 px-3.5 py-2.5 text-[13px] text-ink-600">
              Herkomst onbekend — geen land en geen landnummer bekend. Hij blijft gewoon in de wachtrij.
            </p>
          )}
          {dubbel && (
            <p className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {dubbelMelding(dubbel)}
              <Link href={`/kandidaten/${dubbel.id}`} className="font-semibold underline">
                Dat dossier openen
              </Link>
            </p>
          )}
          {r.inPipeline && (
            <p className="flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-[13px] text-violet-800">
              <Kanban className="h-4 w-4 shrink-0" /> Staat al op een open kaart in de pipeline.
            </p>
          )}

          <div>
            <p className={KOPJE}>Voorzet</p>
            <p className="flex items-start gap-2 text-[13px] text-ink-700">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
              <span>
                {v.regel}
                {v.vacatures.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {v.vacatures.map((x) => (
                      <Link
                        key={x.id}
                        href={`/vacatures/${x.id}`}
                        className="rounded-full bg-ink-100 px-2 py-0.5 text-[12px] font-semibold text-ink-700 hover:bg-ink-200"
                      >
                        {x.titel} {Math.round(x.score * 100)}%
                      </Link>
                    ))}
                  </span>
                )}
              </span>
            </p>
            <p className="mt-1.5 text-[12px] text-ink-400">
              Hulp bij het lezen op basis van vakgebied, trefwoorden en regio — geen oordeel. Jij beslist.
            </p>
          </div>

          <details className="rounded-lg border border-ink-200 bg-white">
            <summary className="flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-ink-700">
              <Copy className="h-4 w-4 text-ink-400" /> Concept-afwijsbericht
            </summary>
            <div className="space-y-2 border-t border-ink-100 px-3.5 py-3">
              <p className="text-[12px] text-ink-400">
                Onderwerp: {concept.onderwerp} — er wordt nooit automatisch iets verstuurd; kopiëren en zelf nalezen.
              </p>
              <pre className="max-h-48 overflow-y-auto rounded-md bg-ink-50 p-3 text-[12.5px] whitespace-pre-wrap text-ink-700">
                {concept.tekst}
              </pre>
              <KopieerKnop text={concept.tekst} label="Bericht kopiëren" variant="outline" />
            </div>
          </details>
        </div>
      </div>

      {/* Het cv zelf */}
      <div className="px-6 py-4">
        <p className={KOPJE}>{binnenkomstLabel(r)}</p>
        {r.cv ? (
          <DocumentViewer
            src={`/api/cv/${r.id}`}
            mimeType={r.cv.mime}
            originalName={r.cv.naam}
            titel="Cv"
            hoogte="h-[46vh] min-h-[340px]"
          />
        ) : (
          <div className="rounded-[10px] border border-dashed border-ink-200 px-4 py-8 text-center">
            <p className="text-[13.5px] font-semibold text-ink-700">Geen cv-bestand bij deze kandidaat</p>
            <p className="mt-1 text-[13px] text-ink-500">
              {r.ervaring
                ? "Beoordeel op de ervaring hieronder, of vraag het cv op."
                : "Vraag het cv op of vul het dossier aan; uploaden gaat via het dossier."}
            </p>
            {r.ervaring && (
              <p className="mx-auto mt-3 max-w-2xl rounded-md bg-ink-50 p-3 text-left text-[12.5px] whitespace-pre-wrap text-ink-700">
                {r.ervaring}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
