"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FolderOpen, FileJson, Eye, CheckCircle2, AlertTriangle, Loader2, ShieldCheck, FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Pil } from "@/components/ui/lijst";
import { Select } from "@/components/ui/select";
import { buttonVariants } from "@/components/ui/button";
import {
  maakPlan, importType, leesInventaris, dossierCategorie, REDEN_UITLEG, MAX_IMPORT_BESTAND_BYTES, MAX_IMPORT_BESTANDEN,
  type ImportBestand, type ImportDoel, type ImportRegel, type InventarisRegel,
} from "@/lib/contract-import";
import { importeerDossierBestand } from "../actions";

const SOORT_LABEL: Record<ImportDoel["soort"], string> = {
  consultant: "Werknemer",
  employee: "Medewerker",
  client: "Bedrijf",
};

function omvang(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const VAK = "rounded-[10px] border border-ink-200 bg-white p-4";

/** Wat er met één bestand gebeurde toen het echt werd weggeschreven. */
type Uitkomst = { stand: "ok" | "dubbel" | "fout"; tekst: string };

/**
 * De importwerkplek: kies een map, kijk de voorstellen na, vink aan wat mee mag
 * en bevestig. Alles vóór het bevestigen gebeurt in de browser — de inventaris
 * en de bestanden die je niet aanvinkt gaan nooit naar de server.
 */
export function ImportKiezer({
  doelen,
  alAanwezig,
}: {
  doelen: ImportDoel[];
  /** Dedupe-sleutels van wat al in de dossiers ligt (zie `dedupeSleutel`). */
  alAanwezig: string[];
}) {
  const mapRef = useRef<HTMLInputElement>(null);
  const invRef = useRef<HTMLInputElement>(null);
  // De echte File-objecten blijven hier: alleen wat je bevestigt wordt verstuurd.
  const files = useRef(new Map<string, File>());

  const [bestanden, setBestanden] = useState<ImportBestand[]>([]);
  const [tekort, setTekort] = useState(0);
  const [mapNaam, setMapNaam] = useState<string | null>(null);
  const [inventaris, setInventaris] = useState<InventarisRegel[] | null>(null);
  const [invNaam, setInvNaam] = useState<string | null>(null);
  const [invFout, setInvFout] = useState<string | null>(null);
  /** Handmatige keuzes per pad: een ander dossier en/of wel/niet meenemen. */
  const [keuze, setKeuze] = useState<Record<string, { doel?: string; aan?: boolean }>>({});
  /** Welke regel op dit moment een dossier kiest (één tegelijk: de keuzelijst
   *  kent álle dossiers, en die per regel openhouden maakt de pagina traag). */
  const [bewerkt, setBewerkt] = useState<string | null>(null);
  const [bevestigd, setBevestigd] = useState(false);
  const [bezig, setBezig] = useState<string | null>(null);
  const [uitkomst, setUitkomst] = useState<Record<string, Uitkomst>>({});

  // `webkitdirectory` staat niet in de React-typen; als attribuut zetten werkt in
  // Chrome, Edge en Safari (Firefox vraagt dan om een map via zijn eigen dialoog).
  useEffect(() => {
    mapRef.current?.setAttribute("webkitdirectory", "");
  }, []);

  const doelOp = useMemo(() => new Map(doelen.map((d) => [`${d.soort}:${d.id}`, d])), [doelen]);

  const plan = useMemo(
    () => maakPlan(bestanden, inventaris, doelen, alAanwezig),
    [bestanden, inventaris, doelen, alAanwezig],
  );

  /** Het plan plus de handmatige keuzes. De indeling blijft die van het plan,
   *  zodat regels niet onder je muis vandaan springen terwijl je nakijkt. */
  const regels: ImportRegel[] = useMemo(
    () =>
      plan.map((r) => {
        const k = keuze[r.path];
        const doel = k?.doel !== undefined ? (doelOp.get(k.doel) ?? null) : r.doel;
        const vast = r.reden === "leeg" || r.reden === "te-groot";
        return { ...r, doel, gekozen: !vast && doel !== null && (k?.aan ?? (r.gekozen && plan.length <= 50)) };
      }),
    [plan, keuze, doelOp],
  );

  const klaar = regels.filter((r) => r.reden === "gekozen");
  const nalopen = regels.filter((r) => r.reden !== "gekozen").sort((a, b) => Number(Boolean(b.doel)) - Number(Boolean(a.doel)));
  const teDoen = regels.filter((r) => r.gekozen && r.doel && !uitkomst[r.path]);
  const gedaan = Object.values(uitkomst);

  function kiesMap(lijst: FileList | null) {
    const gekozen = Array.from(lijst ?? []).filter((f) => importType(f.name) && !f.name.startsWith("~$"));
    files.current = new Map();
    const nieuw: ImportBestand[] = [];
    for (const f of gekozen) {
      const path = f.webkitRelativePath || f.name;
      if (files.current.has(path) || nieuw.length >= MAX_IMPORT_BESTANDEN) continue;
      files.current.set(path, f);
      nieuw.push({ path, naam: f.name, grootte: f.size });
    }
    setBestanden(nieuw);
    setTekort(Math.max(0, gekozen.length - nieuw.length));
    setMapNaam(nieuw[0]?.path.split("/")[0] ?? null);
    setKeuze({});
    setBewerkt(null);
    setUitkomst({});
    setBevestigd(false);
  }

  async function kiesInventaris(lijst: FileList | null) {
    const f = lijst?.[0];
    if (!f) return;
    setBevestigd(false);
    const gelezen = f.size <= 5_000_000 ? await f.text().then(leesInventaris).catch(() => null) : null;
    setInvNaam(f.name);
    setInventaris(gelezen ?? []);
    setInvFout(
      gelezen
        ? null
        : "Dit bestand heeft niet de verwachte vorm (een lijst met path, group, owner, kind, reason, sha256). Kies een geldige inventaris om verder te gaan.",
    );
    setKeuze({});
    setBewerkt(null);
    setBevestigd(false);
  }

  /** Een ander dossier kiezen: aanvinken blijft aan de beheerder, dus dit zet
   *  alleen het doel (en sluit de keuzelijst weer). */
  function zetDoel(path: string, doel: string) {
    setKeuze((p) => ({ ...p, [path]: { ...p[path], doel } }));
    setBewerkt(null);
    setBevestigd(false);
  }

  /** Elke wijziging zet de bevestiging terug: die hoort bij de lijst die je zag. */
  function zetAan(path: string, aan: boolean) {
    setKeuze((p) => ({ ...p, [path]: { ...p[path], aan } }));
    setBevestigd(false);
  }

  function bekijk(path: string) {
    const f = files.current.get(path);
    if (!f) return;
    const url = URL.createObjectURL(f.slice(0, f.size, importType(f.name) ?? "application/octet-stream"));
    window.open(url, "_blank", "noopener");
    // Even laten staan zodat het tabblad kan laden, daarna opruimen.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function verstuur() {
    for (const r of teDoen) {
      const f = files.current.get(r.path);
      if (!f || !r.doel) continue;
      setBezig(r.path);
      const fd = new FormData();
      fd.set("doel", `${r.doel.soort}:${r.doel.id}`);
      fd.set("file", f);
      let uit: Uitkomst;
      try {
        if (r.sha256) {
          const bytes = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
          const hash = Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
          if (hash !== r.sha256) {
            setUitkomst((p) => ({ ...p, [r.path]: { stand: "fout", tekst: "Inhoud gewijzigd sinds inventarisatie" } }));
            continue;
          }
        }
        const antwoord = await importeerDossierBestand(fd);
        uit =
          "error" in antwoord
            ? { stand: "fout", tekst: antwoord.error }
            : antwoord.dubbel
              ? { stand: "dubbel", tekst: "Lag er al — overgeslagen" }
              : { stand: "ok", tekst: `In het dossier van ${r.doel.naam}` };
      } catch {
        uit = { stand: "fout", tekst: "Versturen mislukt — probeer dit bestand opnieuw." };
      }
      setUitkomst((p) => ({ ...p, [r.path]: uit }));
    }
    setBezig(null);
    setBevestigd(false);
  }

  return (
    <div className="space-y-4">
      {/* Stap 1: de bron */}
      <fieldset disabled={bezig !== null} className={cn(VAK, "flex flex-wrap items-end gap-4")}>
        <div className="min-w-64 flex-1">
          <p className="mb-1.5 text-[12.5px] font-semibold text-ink-700">1 · Kies de map</p>
          <input
            ref={mapRef}
            type="file"
            multiple
            onChange={(e) => kiesMap(e.target.files)}
            className="sr-only"
            aria-label="Map met contracten kiezen"
          />
          <button type="button" onClick={() => mapRef.current?.click()} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FolderOpen className="h-4 w-4" /> Map kiezen
          </button>
          <p className="mt-1.5 text-[12px] text-ink-400">
            {mapNaam ? `${mapNaam} · ${bestanden.length} bestanden` : "De bovenliggende map of één submap — allebei goed."}
          </p>
        </div>
        <div className="min-w-64 flex-1">
          <p className="mb-1.5 text-[12.5px] font-semibold text-ink-700">2 · Inventaris (optioneel)</p>
          <input
            ref={invRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => kiesInventaris(e.target.files)}
            className="sr-only"
            aria-label="Inventaris-JSON kiezen"
          />
          <button type="button" onClick={() => invRef.current?.click()} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileJson className="h-4 w-4" /> JSON kiezen
          </button>
          <p className="mt-1.5 text-[12px] text-ink-400">
            {invNaam && inventaris
              ? `${invNaam} · ${inventaris.length} regels`
              : "Zonder inventaris koppelt de import op de mappenstructuur."}
          </p>
        </div>
      </fieldset>

      {invFout && (
        <p className="rounded-[10px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[13px] text-amber-900">
          {invFout}
        </p>
      )}

      {tekort > 0 && (
        <p className="rounded-[10px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[13px] text-amber-900">
          Deze map heeft meer dan {MAX_IMPORT_BESTANDEN} bestanden. Alleen de eerste {MAX_IMPORT_BESTANDEN} staan
          hieronder; de overige {tekort} doen níét mee. Kies een submap (bijvoorbeeld één map per persoon of
          per bedrijf) en herhaal het.
        </p>
      )}

      {bestanden.length > 0 && (
        <>
          <Lijst
            titel="Klaar om over te nemen"
            uitleg="Controleer het document en vink aan wat je wilt importeren. Bij meer dan 50 bestanden staat niets vooraf aangevinkt."
            regels={klaar}
            doelen={doelen}
            bezig={bezig}
            uitkomst={uitkomst}
            bewerkt={bewerkt}
            kiesBewerkt={setBewerkt}
            bekijk={bekijk}
            zetDoel={zetDoel}
            zetAan={zetAan}
          />
          <Lijst
            titel="Nalopen"
            uitleg="Niet eenduidig, archief, offerte, controle of al aanwezig — wijs zelf een dossier aan als het toch mee moet."
            regels={nalopen}
            doelen={doelen}
            bezig={bezig}
            uitkomst={uitkomst}
            bewerkt={bewerkt}
            kiesBewerkt={setBewerkt}
            bekijk={bekijk}
            zetDoel={zetDoel}
            zetAan={zetAan}
          />

          {/* Stap 3: bevestigen */}
          <div className={cn(VAK, "sticky bottom-3 flex flex-wrap items-center gap-3 shadow-sm")}>
            <label className="flex items-start gap-2 text-[13px] text-ink-700">
              <input
                type="checkbox"
                checked={bevestigd}
                onChange={(e) => setBevestigd(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/30"
              />
              <span>
                Ik heb de {teDoen.length} aangevinkte {teDoen.length === 1 ? "bestand" : "bestanden"} nagekeken en wil ze
                in deze dossiers zetten.
              </span>
            </label>
            <div className="ml-auto flex items-center gap-3">
              {gedaan.length > 0 && (
                <span className="text-[12.5px] text-ink-500">
                  {gedaan.filter((u) => u.stand === "ok").length} overgezet ·{" "}
                  {gedaan.filter((u) => u.stand === "dubbel").length} overgeslagen ·{" "}
                  {gedaan.filter((u) => u.stand === "fout").length} mislukt
                </span>
              )}
              <button
                type="button"
                disabled={Boolean(invFout) || !bevestigd || teDoen.length === 0 || bezig !== null}
                onClick={verstuur}
                className={buttonVariants({ size: "sm" })}
              >
                {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {bezig ? "Bezig…" : `Nu overzetten (${teDoen.length})`}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Eén lijst (klaar of nalopen) met per regel het voorstel en de knoppen. */
function Lijst({
  titel,
  uitleg,
  regels,
  doelen,
  bezig,
  uitkomst,
  bewerkt,
  kiesBewerkt,
  bekijk,
  zetDoel,
  zetAan,
}: {
  titel: string;
  uitleg: string;
  regels: ImportRegel[];
  doelen: ImportDoel[];
  bezig: string | null;
  uitkomst: Record<string, Uitkomst>;
  /** Het pad waarvan de dossierkeuze openstaat (één tegelijk). */
  bewerkt: string | null;
  kiesBewerkt: (path: string) => void;
  bekijk: (path: string) => void;
  zetDoel: (path: string, doel: string) => void;
  zetAan: (path: string, aan: boolean) => void;
}) {
  const [zoek, setZoek] = useState("");
  const [limiet, setLimiet] = useState(50);
  if (regels.length === 0) return null;
  const zichtbaar = regels.filter(r => `${r.path} ${r.doel?.naam ?? ""} ${REDEN_UITLEG[r.reden]}`.toLowerCase().includes(zoek.trim().toLowerCase()));
  return (
    <div className={VAK}>
      <p className="flex items-center gap-2 text-[14px] font-bold text-ink-900">
        {titel} <span className="font-semibold text-ink-400">{regels.length}</span>
      </p>
      <p className="mt-0.5 mb-2.5 text-[12.5px] text-ink-500">{uitleg}</p>
      {regels.length > 50 && <input type="search" aria-label={`Zoek in ${titel}`} placeholder="Zoek op naam, pad of reden" className="mb-2 w-full rounded-lg border border-ink-200 p-2 text-sm" value={zoek} onChange={e => setZoek(e.target.value)} />}
      <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
        {zichtbaar.slice(0, limiet).map((r) => {
          const uit = uitkomst[r.path];
          const vast = r.reden === "leeg" || r.reden === "te-groot";
          return (
            <li key={r.path} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-[13px]">
              <input
                type="checkbox"
                checked={r.gekozen}
                disabled={vast || !r.doel || Boolean(uit) || bezig !== null}
                onChange={(e) => zetAan(r.path, e.target.checked)}
                aria-label={`${r.naam} meenemen`}
                className="h-4 w-4 shrink-0 rounded border-ink-300 text-brand-600 focus:ring-brand-500/30 disabled:opacity-40"
              />
              <span className="min-w-[14rem] flex-1">
                <span className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                  <span className="truncate font-semibold text-ink-900">{r.naam}</span>
                  <span className="shrink-0 rounded bg-ink-100 px-1.5 text-[9.5px] font-bold tracking-wide text-ink-500 uppercase">
                    {dossierCategorie(r.naam)}
                  </span>
                </span>
                <span className="block truncate text-[11.5px] text-ink-400" title={r.path}>
                  {r.path} · {omvang(r.grootte)}
                  {r.groep && ` · ${r.groep}`}
                  {r.eigenaar && ` · ${r.eigenaar}`}
                </span>
              </span>
              <span className="w-[13rem] shrink-0">
                {vast ? (
                  <span className="text-[12px] text-ink-400">Niet over te zetten</span>
                ) : bewerkt === r.path ? (
                  <Select
                    aria-label={`Dossier voor ${r.naam}`}
                    defaultValue={r.doel ? `${r.doel.soort}:${r.doel.id}` : ""}
                    onValueChange={(v) => zetDoel(r.path, v)}
                  >
                    <option value="">— kies een dossier —</option>
                    {doelen.map((d) => (
                      <option key={`${d.soort}:${d.id}`} value={`${d.soort}:${d.id}`}>
                        {`${d.naam} (${SOORT_LABEL[d.soort]})`}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(uit) || bezig !== null}
                    onClick={() => kiesBewerkt(r.path)}
                    className="flex w-full items-center gap-1.5 truncate rounded-lg border border-ink-200 px-2.5 py-1.5 text-left text-[12.5px] hover:border-ink-400 disabled:opacity-50"
                  >
                    {r.doel ? (
                      <>
                        <span className="truncate font-semibold text-ink-900">{r.doel.naam}</span>
                        <span className="shrink-0 text-[11px] text-ink-400">{SOORT_LABEL[r.doel.soort]}</span>
                      </>
                    ) : (
                      <span className="text-ink-400">Kies een dossier…</span>
                    )}
                  </button>
                )}
              </span>
              <span className="w-[11rem] shrink-0">
                {uit ? (
                  <span
                    className={cn(
                      "flex items-center gap-1.5 text-[12px] font-semibold",
                      uit.stand === "ok" ? "text-emerald-700" : uit.stand === "dubbel" ? "text-ink-500" : "text-red-700",
                    )}
                  >
                    {uit.stand === "fout" ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate" title={uit.tekst}>
                      {uit.tekst}
                    </span>
                  </span>
                ) : (
                  <Pil toon={r.reden === "gekozen" ? "groen" : r.reden === "dubbel" ? "grijs" : "amber"}>
                    {REDEN_UITLEG[r.reden]}
                  </Pil>
                )}
              </span>
              <button
                type="button"
                onClick={() => bekijk(r.path)}
                title="Het bestand zelf openen"
                className="shrink-0 rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
              >
                <Eye className="h-4 w-4" />
                <span className="sr-only">Openen</span>
              </button>
            </li>
          );
        })}
      </ul>
      {zichtbaar.length > limiet && <button type="button" className="py-3 text-sm font-semibold" onClick={() => setLimiet(limiet + 50)}>Meer tonen ({limiet} van {zichtbaar.length})</button>}
      {regels.some((r) => r.reden === "te-groot") && (
        <p className="mt-2 text-[12px] text-ink-500">
          Bestanden boven {omvang(MAX_IMPORT_BESTAND_BYTES)} passen niet in één verzoek. Zet die met de hand
          in het dossier.
        </p>
      )}
    </div>
  );
}
