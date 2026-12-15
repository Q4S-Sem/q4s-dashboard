"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Megaphone, MessageSquare, PencilLine, Save, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { KopieerKnop } from "@/components/ui/kopieer-knop";
import { Actie, Melding } from "@/app/(app)/facturatie/TestBron";
import { saveLinkedinPost } from "@/app/(app)/vacatures/actions";
import { cn } from "@/lib/utils";
import { TEKST_SECTIES } from "@/lib/online-flow";
import {
  LINKEDIN_MAX,
  buildLinkedinPost,
  eersteReactie,
  hookOpties,
  postLength,
} from "@/lib/linkedin-template";
import {
  KANALEN,
  missendeSecties,
  postInput,
  websiteSecties,
  websiteTekst,
  type VacatureTekst,
} from "@/lib/vacature-teksten";

// ---------------------------------------------------------------------------
// Tabblad 2 van 4 — TEKST: alle manieren om een goede tekst te hebben, naast
// elkaar per kanaal.
//
//  Website  — de lange tekst zoals hij op q4s.nl staat. Uitschrijven (met of
//             zonder AI) doe je op de bestaande tekstpagina; hier lees je hem
//             na en kopieer je hem.
//  LinkedIn — de korte post in het vaste Q4S-format (AIDA) uit
//             src/lib/linkedin-template.ts. Kies de openingszin, pas aan en
//             kopieer; de eerste reactie met de links staat eronder.
//  Instagram / TikTok — in beeld, nog niet te gebruiken.
//
// Genereren gebeurt in de browser uit de vacature zelf; pas "Opslaan" legt de
// post bij de vacature vast (`saveLinkedinPost`), zodat de studio en het tabblad
// Social met dezelfde tekst werken.
// ---------------------------------------------------------------------------

const KAART = "flex flex-col overflow-hidden";
const KOP = "flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-3";
const TITEL = "flex items-center gap-2 text-[14px] font-bold text-ink-900";

export function Teksten({
  tekst,
  bedrijf,
  vacatureId,
  dossierId,
  gepubliceerd,
  klaargezet,
  bewaard,
  fout,
}: {
  /** Waarmee gewerkt wordt: de website-tekst, aangevuld met de vacature zelf. */
  tekst: VacatureTekst;
  bedrijf: string;
  vacatureId: string | null;
  /** De id waarmee dit dossier open staat — waar "Opslaan" naar terugkeert. */
  dossierId: string;
  /** Staat de vacature online? Dan kent de LinkedIn-studio hem ook. */
  gepubliceerd: boolean;
  /** De eerder klaargezette LinkedIn-tekst op de vacature, als die er is. */
  klaargezet: string | null;
  /** Net terug van "Opslaan" (?bewaard=1). */
  bewaard?: boolean;
  /** Ging het opslaan mis (?fout=…), dan staat hier wat er aan de hand is. */
  fout?: string | null;
}) {
  const secties = websiteSecties(tekst);
  const mist = missendeSecties(tekst);
  const heleTekst = websiteTekst(tekst);

  const input = React.useMemo(() => postInput(tekst, bedrijf), [tekst, bedrijf]);
  const hooks = React.useMemo(() => hookOpties(input), [input]);
  const [hookNr, setHookNr] = React.useState(0);
  const [linksInReactie, setLinksInReactie] = React.useState(true);
  const gegenereerd = React.useMemo(
    () => buildLinkedinPost(input, { hook: hooks[hookNr], linksInReactie }),
    [input, hooks, hookNr, linksInReactie],
  );
  // Eigen aanpassingen gelden tot je een andere opening of linkkeuze kiest.
  const [bewerkt, setBewerkt] = React.useState<{ basis: string; tekst: string } | null>(null);
  const post = bewerkt?.basis === gegenereerd ? bewerkt.tekst : gegenereerd;
  const reactie = eersteReactie(input);
  const tekens = postLength(post);

  const binnenkort = KANALEN.filter((k) => k.binnenkort);

  return (
    <div className="space-y-4">
      {fout ? (
        <Melding toon="rood">{fout}</Melding>
      ) : bewaard ? (
        <Melding toon="groen">
          De post staat nu bij de vacature — de LinkedIn-studio en het tabblad Social werken met deze tekst.
        </Melding>
      ) : null}
      <div className="grid items-start gap-4 2xl:grid-cols-2">
        {/* Website — de lange tekst */}
        <Card className={KAART}>
          <div className={KOP}>
            <h2 className={TITEL}>
              <PencilLine className="h-4 w-4 text-ink-400" /> Website
              <span className="font-medium text-ink-400">lange tekst op q4s.nl</span>
            </h2>
            <div className="ml-auto flex items-center gap-2">
              <KopieerKnop text={heleTekst} label="Kopieer tekst" variant="outline" />
              {vacatureId ? (
                <Link href={`/vacatures/${vacatureId}`} className={buttonVariants({ size: "sm" })}>
                  <Sparkles className="h-4 w-4" /> Uitschrijven
                </Link>
              ) : (
                // Geen schrijfblokkade maar een volgorde: zonder website-vacature is
                // er geen tekst om uit te schrijven. Zie het tabblad Website.
                <Actie
                  href={null}
                  title="De website-tekst ontstaat zodra de vacature als concept op de website staat (Website → Concept)."
                >
                  <Sparkles className="h-4 w-4" /> Uitschrijven
                </Actie>
              )}
            </div>
          </div>
          <div className="space-y-4 px-4 py-4">
            <p className="text-[12.5px] text-ink-500">
              {mist.length === 0
                ? `Alle ${TEKST_SECTIES} secties zijn gevuld — deze tekst kan op de website.`
                : `Nog nodig: ${mist.join(", ")}. Op "Uitschrijven" doe je dat zelf of laat je de AI het doen.`}
            </p>
            {secties.map((s) => (
              <section key={s.titel}>
                <h3 className="text-[11px] font-bold tracking-wider text-ink-900 uppercase">{s.titel}</h3>
                {s.regels.length === 0 ? (
                  <p className="mt-1.5 rounded-[10px] border border-dashed border-ink-200 px-3 py-3 text-center text-[12.5px] text-ink-400">
                    {s.nodig ? "Nog niets — dit hoort er wel op te staan." : "Niets ingevuld (mag leeg blijven)."}
                  </p>
                ) : s.regels.length === 1 ? (
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-700">{s.regels[0]}</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5">
                    {s.regels.map((r, i) => (
                      <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-700">
                        <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-brand-500" />
                        {r}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </Card>

        {/* LinkedIn — de korte post */}
        <Card className={KAART}>
          <div className={KOP}>
            <h2 className={TITEL}>
              <Megaphone className="h-4 w-4 text-ink-400" /> LinkedIn
              <span className="font-medium text-ink-400">korte post (AIDA)</span>
            </h2>
            <div className="ml-auto flex items-center gap-2">
              <KopieerKnop text={post} label="Kopieer post" />
              {vacatureId ? (
                // De post zoals hij nu in het veld staat, bij de vacature bewaren —
                // onderaan verschijnt hij daarna onder "Al klaargezet".
                <form action={saveLinkedinPost}>
                  <input type="hidden" name="id" value={vacatureId} />
                  <input type="hidden" name="post" value={post} />
                  <input type="hidden" name="terug" value={`/online/vacatures/${dossierId}/tekst`} />
                  <SubmitButton variant="outline" size="sm" pendingLabel="Bewaren…">
                    <Save className="h-4 w-4" /> Opslaan
                  </SubmitButton>
                </form>
              ) : (
                <Actie
                  href={null}
                  title="Bewaren kan zodra de vacature als website-vacature bestaat (Website → Concept) — de post hangt aan die vacature."
                >
                  <Save className="h-4 w-4" /> Opslaan
                </Actie>
              )}
            </div>
          </div>

          <div className="space-y-2 border-b border-ink-100 px-4 py-3">
            <p className="text-[11px] font-bold tracking-wider text-ink-400 uppercase">
              Openingszin — wat mensen zien vóór “meer weergeven”
            </p>
            <div className="grid gap-1.5">
              {hooks.map((h, i) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHookNr(i)}
                  aria-pressed={hookNr === i}
                  className={cn(
                    "flex items-start gap-2 rounded-md border px-3 py-2 text-left text-[13px]",
                    hookNr === i ? "border-ink-900 bg-ink-50 text-ink-900" : "border-ink-200 text-ink-600 hover:border-ink-400",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2",
                      hookNr === i ? "border-ink-900 bg-ink-900" : "border-ink-300",
                    )}
                  />
                  {h}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2 pt-1 text-[13px] text-ink-700">
              <input
                type="checkbox"
                checked={linksInReactie}
                onChange={(e) => setLinksInReactie(e.target.checked)}
                className="h-4 w-4 accent-ink-900"
              />
              Link in de eerste reactie
              <span className="text-[12px] text-ink-400">(meer bereik: posts met een link komen minder vaak in beeld)</span>
            </label>
          </div>

          <Textarea
            value={post}
            onChange={(e) => setBewerkt({ basis: gegenereerd, tekst: e.target.value })}
            rows={18}
            spellCheck={false}
            aria-label="LinkedIn-post — bewerkbaar"
            className="resize-none [field-sizing:content] rounded-none border-0 px-4 py-3 text-[14px] leading-relaxed shadow-none focus-visible:ring-0"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/60 px-4 py-2 text-[12px]">
            <span className={tekens > LINKEDIN_MAX ? "font-semibold text-red-600" : "text-ink-400"}>
              {tekens.toLocaleString("nl-NL")} / {LINKEDIN_MAX.toLocaleString("nl-NL")} tekens
            </span>
            <span className="text-ink-400">Aanpassen mag — de opmaak (vet) gaat mee bij kopiëren.</span>
          </div>

          {linksInReactie && reactie && (
            <div className="space-y-2 border-t border-ink-100 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquare className="h-4 w-4 text-ink-400" />
                <p className="text-[13px] font-semibold text-ink-900">Eerste reactie</p>
                <span className="text-[12px] text-ink-400">direct na het plaatsen</span>
                <span className="ml-auto">
                  <KopieerKnop text={reactie} label="Kopieer reactie" variant="outline" />
                </span>
              </div>
              <pre className="rounded-md bg-ink-50 px-3 py-2 font-sans text-[12.5px] whitespace-pre-wrap text-ink-700">
                {reactie}
              </pre>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-4 py-3">
            {gepubliceerd && vacatureId ? (
              <Link
                href={`/website/linkedin?vac=${vacatureId}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Verder in de LinkedIn-studio (met afbeelding) <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <p className="text-[12.5px] text-ink-500">
                De LinkedIn-studio (post + afbeelding in één) kent alleen vacatures die online staan op q4s.nl.
              </p>
            )}
          </div>

          {klaargezet && (
            <div className="space-y-1.5 border-t border-ink-100 bg-ink-50/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] font-semibold text-ink-900">Al klaargezet bij deze vacature</p>
                <span className="ml-auto">
                  <KopieerKnop text={klaargezet} label="Kopieer" variant="outline" />
                </span>
              </div>
              <pre className="max-h-40 overflow-y-auto rounded-md border border-ink-200 bg-white px-3 py-2 font-sans text-[12.5px] whitespace-pre-wrap text-ink-700">
                {klaargezet}
              </pre>
            </div>
          )}
        </Card>
      </div>

      {/* De kanalen die er later bij komen: wel in beeld, nog niet te doen. */}
      <div className="grid gap-4 sm:grid-cols-2">
        {binnenkort.map((k) => (
          <Card key={k.id} className="border-dashed bg-ink-50/40">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14px] font-bold text-ink-400">
                <Megaphone className="h-4 w-4" /> {k.label}
              </h2>
              <span className="rounded-full bg-ink-100 px-1.5 py-px text-[10.5px] font-semibold text-ink-400 uppercase">
                binnenkort
              </span>
              <span className="ml-auto text-[12.5px] text-ink-400">
                {k.wat}
                {k.max ? ` · max ${k.max.toLocaleString("nl-NL")} tekens` : ""}
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
