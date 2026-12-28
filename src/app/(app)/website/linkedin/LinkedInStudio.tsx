"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { Archive, Check, CheckCircle2, Copy, Download, ExternalLink, Loader2, MessageSquare, RotateCcw, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/field";
import { buttonVariants, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { kopieer, KopieerKnop } from "@/components/ui/kopieer-knop";
import { cn } from "@/lib/utils";
import { ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";
import { cardToParams, KAART_STIJLEN, type LinkedInCardData } from "@/lib/linkedin-card";
import { fotosVoor } from "@/lib/linkedin-foto";
import {
  buildLinkedinPost,
  disciplineLabelOf,
  eersteReactie,
  hookOpties,
  LINKEDIN_MAX,
  postLength,
  vacatureUrl,
  type PostInput,
} from "@/lib/linkedin-template";
import { markeerGepost, zetTerug } from "./actions";
import { kaartInHetEngels } from "@/lib/linkedin-card-en";

// ---------------------------------------------------------------------------
// LinkedIn-studio: links de vacature, midden de tekst, rechts de afbeelding, en
// bovenaan één knoppenbalk die je van links naar rechts afloopt.
// Alleen online vacatures. "Klaar" zet de vacature in het archief (geen dubbele post).
// ---------------------------------------------------------------------------

export type StudioVacature = {
  id: string;
  title: string;
  discipline: string;
  location: string;
  employmentType: string;
  salary: string;
  responsibilities: string;
  requirements: string;
  summary: string;
  slug: string;
  status: string;
  card: LinkedInCardData;
  /** Wanneer op "Gepost" gedrukt is (ISO), anders null. */
  gepostOp: string | null;
};

type Contact = { companyName: string; contactName: string; contactEmail: string; contactPhone: string };

/** Nummer van een stap; wordt een vinkje zodra de stap gedaan is. */
function Stap({ nr, klaar }: { nr: number; klaar: boolean }) {
  return (
    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold", klaar ? "bg-emerald-600 text-white" : "bg-ink-900/10")}>
      {klaar ? <Check className="h-3 w-3" aria-label="gedaan" /> : nr}
    </span>
  );
}

/** Namen bij de drie openingszinnen van hookOpties. */
const OPENING = ["Kort", "Vraag", "Het werk"];

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function LinkedInStudio({
  vacatures,
  contact,
  ogBase,
  preselectId,
}: {
  vacatures: StudioVacature[];
  contact: Contact;
  ogBase: string;
  preselectId?: string;
}) {
  // ---- 1. Vacature ----
  const [zoek, setZoek] = useState("");
  const [gekozenId, setGekozenId] = useState(
    vacatures.some((v) => v.id === preselectId) ? preselectId! : "",
  );
  const lijst = useMemo(() => {
    const woorden = fold(zoek.trim()).split(/\s+/).filter(Boolean);
    return vacatures.filter((v) => {
      if (v.gepostOp) return false;
      const hooi = fold(`${v.title} ${v.location} ${disciplineLabelOf(v.discipline)}`);
      return woorden.every((w) => hooi.includes(w));
    });
  }, [vacatures, zoek]);
  const archief = vacatures.filter((x) => x.gepostOp);
  // Niets gekozen (of net gepost): de eerste vacature die nog moet, zodat er altijd werk klaarstaat.
  const open = vacatures.filter((x) => !x.gepostOp);
  const v = open.find((x) => x.id === gekozenId) ?? open[0] ?? null;
  const [opslaan, startOpslaan] = useTransition();

  // ---- 2. Tekst ----
  const input: PostInput | null = useMemo(
    () =>
      v && {
        title: v.title,
        discipline: disciplineLabelOf(v.discipline),
        location: v.location,
        employmentType: v.employmentType,
        salary: v.salary,
        responsibilities: v.responsibilities.split("\n"),
        requirements: v.requirements.split("\n"),
        profile: "",
        offer: [],
        summary: v.summary,
        applyUrl: vacatureUrl(v.slug),
        ...contact,
      },
    [v, contact],
  );
  const hooks = useMemo(() => (input ? hookOpties(input) : []), [input]);
  const [hookNr, setHookNr] = useState(0);
  const [linksInReactie, setLinksInReactie] = useState(true);
  const gegenereerd = useMemo(
    () => (input ? buildLinkedinPost(input, { hook: hooks[hookNr], linksInReactie }) : ""),
    [input, hooks, hookNr, linksInReactie],
  );
  // Eigen aanpassingen gelden tot je een andere vacature/opening/linkkeuze kiest.
  const [bewerkt, setBewerkt] = useState<{ basis: string; tekst: string } | null>(null);
  const post = bewerkt?.basis === gegenereerd ? bewerkt.tekst : gegenereerd;
  const reactie = input ? eersteReactie(input) : "";

  // ---- 3. Afbeelding ----
  const [kaartEdits, setKaartEdits] = useState<{ id: string; card: LinkedInCardData } | null>(null);
  const kaart = v ? (kaartEdits?.id === v.id ? kaartEdits.card : v.card) : null;
  // Afbeelding altijd in het Engels: bij het kiezen van een vacature één keer vertalen.
  // Zolang de vertaalde kaart er nog niet is, staat de afbeelding op "bezig".
  const vertalen = Boolean(v && kaartEdits?.id !== v.id);
  useEffect(() => {
    if (!v || kaartEdits?.id === v.id) return;
    let weg = false;
    kaartInHetEngels(v.card).then((card) => !weg && setKaartEdits({ id: v.id, card }));
    return () => {
      weg = true;
    };
  }, [v, kaartEdits?.id]);
  const setKaart = (patch: Partial<LinkedInCardData>) => v && kaart && setKaartEdits({ id: v.id, card: { ...kaart, ...patch } });
  const beeldUrl = kaart ? `${ogBase}?${cardToParams({ ...kaart, points: kaart.points.filter((p) => p.trim()).slice(0, 3) })}` : "";
  const [bezig, setBezig] = useState(false);
  const [kopieFout, setKopieFout] = useState(false);

  // ---- 4. Plaatsen: wat is al gedaan (per vacature) ----
  const [gedaan, setGedaan] = useState<Record<string, true>>({});
  const vink = (stap: string) => v && setGedaan((g) => ({ ...g, [`${v.id}:${stap}`]: true }));
  const is = (stap: string) => Boolean(v && gedaan[`${v.id}:${stap}`]);

  async function download() {
    if (!kaart) return;
    setBezig(true);
    try {
      const blob = await (await fetch(beeldUrl, { cache: "force-cache" })).blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `q4s-linkedin-${(v?.slug || "vacature").slice(0, 60)}.png`;
      a.click();
      URL.revokeObjectURL(url);
      vink("beeld");
    } finally {
      setBezig(false);
    }
  }

  const tekens = postLength(post);
  const fotos = v ? fotosVoor(v.discipline, v.title) : [];

  if (!v || !input || !kaart) {
    return (
      <div className="space-y-4">
        <Card className="flex min-h-[260px] flex-col items-center justify-center gap-2 p-8 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          <p className="text-sm font-medium text-ink-900">{vacatures.length ? "Alle online vacatures zijn gepost." : "Er staan nog geen vacatures online."}</p>
        </Card>
        <Archief lijst={archief} bezig={opslaan} terug={(id) => startOpslaan(() => zetTerug(id))} />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Vacatures */}
      <div className="space-y-3 lg:sticky lg:top-4">
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-3">
            <div className="relative">
              <Search className={ZOEK_ICOON} />
              <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={`Zoek in ${open.length} vacatures…`} className={ZOEK_INPUT} aria-label="Zoek vacature" />
            </div>
          </div>
          <ul className="max-h-56 divide-y divide-ink-100 overflow-y-auto lg:max-h-[calc(100dvh-20rem)]">
            {lijst.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  aria-current={x.id === v.id}
                  onClick={() => {
                    setGekozenId(x.id);
                    setHookNr(0);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 border-l-[3px] px-3 py-2 text-left transition-colors",
                    x.id === v.id ? "border-brand-500 bg-ink-50" : "border-transparent hover:bg-ink-50",
                  )}
                >
                  <Image src={`/linkedin/foto/${x.card.fotoNaam}.jpg`} alt="" width={36} height={45} className="h-[45px] w-9 shrink-0 rounded-sm object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-900">{x.title}</span>
                    <span className="block truncate text-xs text-ink-500">{x.location || "Geen plaats"}</span>
                  </span>
                </button>
              </li>
            ))}
            {lijst.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-500">Geen vacature gevonden.</li>}
          </ul>
        </Card>
        <Archief lijst={archief} bezig={opslaan} terug={(id) => startOpslaan(() => zetTerug(id))} />
      </div>

      <div className="min-w-0 space-y-4">
        {/* De hele klus in één balk */}
        <Card className="sticky top-2 z-20 flex flex-wrap items-center gap-2 p-3">
          <button
            type="button"
            onClick={async () => {
              if (await kopieer(post)) vink("post");
              else setKopieFout(true);
            }}
            className={buttonVariants({ variant: is("post") ? "outline" : "primary" })}
          >
            <Stap nr={1} klaar={is("post")} /> <Copy className="h-4 w-4" /> Kopieer tekst
          </button>
          <button type="button" onClick={download} disabled={bezig || vertalen} className={buttonVariants({ variant: is("beeld") ? "outline" : "primary" })}>
            <Stap nr={2} klaar={is("beeld")} /> {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download afbeelding
          </button>
          <a href="https://www.linkedin.com/company/q4s/" target="_blank" rel="noopener noreferrer" onClick={() => vink("geplaatst")} className={buttonVariants({ variant: "outline" })}>
            <Stap nr={3} klaar={is("geplaatst")} /> <ExternalLink className="h-4 w-4" /> Open LinkedIn
          </a>
          {linksInReactie && (
            <button type="button" onClick={async () => ((await kopieer(reactie)) ? vink("reactie") : setKopieFout(true))} className={buttonVariants({ variant: "outline" })}>
              <Stap nr={4} klaar={is("reactie")} /> <MessageSquare className="h-4 w-4" /> Kopieer reactie
            </button>
          )}
          <button
            type="button"
            disabled={opslaan}
            onClick={() =>
              startOpslaan(async () => {
                await markeerGepost(v.id, post);
                setGekozenId("");
                setHookNr(0);
              })
            }
            className={buttonVariants({ variant: "success", className: "sm:ml-auto" })}
          >
            {opslaan ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Klaar, gepost
          </button>
          {kopieFout && (
            <p role="alert" className="w-full text-sm text-red-700">
              Je browser blokkeert kopiëren. Selecteer de tekst hieronder zelf en druk op Ctrl+C.
            </p>
          )}
        </Card>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Tekst */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Tekst</h2>
              <div className={SEGMENT_GROEP} role="group" aria-label="Openingszin">
                {hooks.map((h, i) => (
                  <button key={h} type="button" title={h} aria-pressed={hookNr === i} onClick={() => setHookNr(i)} className={segmentVariants(hookNr === i)}>
                    {OPENING[i]}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-700" title="LinkedIn toont posts met een link in de tekst minder vaak.">
                <input type="checkbox" checked={linksInReactie} onChange={(e) => setLinksInReactie(e.target.checked)} className="h-4 w-4 accent-ink-900" />
                Link in de eerste reactie
              </label>
            </div>
            <Textarea
              value={post}
              onChange={(e) => setBewerkt({ basis: gegenereerd, tekst: e.target.value })}
              rows={20}
              spellCheck={false}
              aria-label="LinkedIn-post, bewerkbaar"
              className="resize-none [field-sizing:content] rounded-none border-0 px-4 py-4 text-[14px] leading-relaxed shadow-none focus-visible:ring-0"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/60 px-4 py-2 text-xs text-ink-500">
              <span>Klik in de tekst om iets aan te passen. Vet blijft vet op LinkedIn.</span>
              <span className={tekens > LINKEDIN_MAX ? "font-medium text-red-600" : undefined}>
                {tekens.toLocaleString("nl-NL")} van {LINKEDIN_MAX.toLocaleString("nl-NL")} tekens
              </span>
            </div>
            {linksInReactie && reactie && (
              <div className="border-t border-ink-100 px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink-900">Eerste reactie</h3>
                  <KopieerKnop text={reactie} label="Kopieer" variant="outline" onDone={() => vink("reactie")} />
                </div>
                <p className="whitespace-pre-wrap text-[13px] text-ink-700 [overflow-wrap:anywhere]">{reactie}</p>
              </div>
            )}
          </Card>

          {/* Afbeelding */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Afbeelding</h2>
              <div className={SEGMENT_GROEP} role="group" aria-label="Stijl van de afbeelding">
                {KAART_STIJLEN.map((s, i) => (
                  <button key={s} type="button" disabled={vertalen} aria-pressed={kaart.stijl === i} onClick={() => setKaart({ stijl: i })} className={segmentVariants(kaart.stijl === i, "px-2")}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            {vertalen ? (
              <div className="flex aspect-[4/5] w-full items-center justify-center gap-2 bg-ink-50 text-sm text-ink-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Afbeelding maken…
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={beeldUrl} alt={`LinkedIn-afbeelding ${kaart.title}`} className="block aspect-[4/5] w-full bg-ink-50" />
            )}
            <div className="border-t border-ink-100 p-3">
              <p className="mb-2 text-xs text-ink-500">Kies een andere foto bij deze functie</p>
              <div className="flex flex-wrap gap-2">
                {fotos.map((f, i) => (
                  <button
                    key={f}
                    type="button"
                    disabled={vertalen}
                    aria-label={`Foto ${i + 1}`}
                    aria-pressed={kaart.fotoNaam === f}
                    onClick={() => setKaart({ fotoNaam: f })}
                    className={cn("overflow-hidden rounded-sm ring-offset-2", kaart.fotoNaam === f ? "ring-2 ring-brand-500" : "opacity-80 hover:opacity-100")}
                  >
                    <Image src={`/linkedin/foto/${f}.jpg`} alt="" width={48} height={60} className="h-[60px] w-12 object-cover" />
                  </button>
                ))}
              </div>
            </div>
            <details className="border-t border-ink-100">
              <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50">Tekst op de afbeelding aanpassen</summary>
              <div className="space-y-2 px-4 pb-4">
                <Input value={kaart.title} disabled={vertalen} onChange={(e) => setKaart({ title: e.target.value })} aria-label="Functietitel" className="h-8" />
                <Input value={kaart.location} disabled={vertalen} onChange={(e) => setKaart({ location: e.target.value })} aria-label="Plaats" placeholder="Plaats" className="h-8" />
                {kaart.stijl === 2 &&
                  [0, 1, 2].map((i) => (
                    <Input
                      key={i}
                      value={kaart.points[i] ?? ""}
                      disabled={vertalen}
                      onChange={(e) => {
                        const p = [...kaart.points];
                        p[i] = e.target.value;
                        setKaart({ points: p });
                      }}
                      placeholder={`Taak ${i + 1}`}
                      aria-label={`Taak ${i + 1}`}
                      className="h-8"
                    />
                  ))}
                <Input value={kaart.cta} disabled={vertalen} onChange={(e) => setKaart({ cta: e.target.value })} aria-label="Actieregel" className="h-8" />
              </div>
            </details>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Archief({ lijst, bezig, terug }: { lijst: StudioVacature[]; bezig: boolean; terug: (id: string) => void }) {
  if (!lijst.length) return null;
  return (
    <Card className="overflow-hidden">
      <details>
        <summary className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm text-ink-600 hover:text-ink-900">
          <Archive className="h-4 w-4" /> Al gepost <span className="ml-auto text-xs text-ink-500">{lijst.length}</span>
        </summary>
        <ul className="max-h-60 divide-y divide-ink-100 overflow-y-auto border-t border-ink-100">
          {lijst.map((x) => (
            <li key={x.id} className="flex items-center gap-2 px-3 py-2 text-xs text-ink-500">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink-900">{x.title}</span>
                {new Date(x.gepostOp!).toLocaleDateString("nl-NL")}
              </span>
              <button type="button" title="Terug naar de lijst" aria-label={`${x.title} terugzetten`} disabled={bezig} onClick={() => terug(x.id)} className="rounded p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900">
                <RotateCcw className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}
