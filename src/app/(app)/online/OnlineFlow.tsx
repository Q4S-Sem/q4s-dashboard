"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  MapPin,
  Megaphone,
  PencilLine,
  Plus,
  Users,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Eigenschap, Initiaal, LIJST_ICOON as ICOON } from "@/components/ui/lijst";
import { Lijst, Leeg, type Kolom } from "@/components/ui/lijst-shell";
import { sinds } from "@/lib/lijst";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { cn, formatDate } from "@/lib/utils";
import {
  BINNENKORT,
  STAPPEN,
  TEKST_SECTIES,
  WEERGAVEN,
  inWeergave,
  klaarAantal,
  standen,
  stapTellers,
  wachtStap,
  zoekVelden,
  type OnlineRij,
  type Stand,
  type Stap,
  type Weergave,
} from "@/lib/online-flow";

// ---------------------------------------------------------------------------
// HET OVERZICHT VAN DE WERKPLEK ONLINE: bovenaan de vier stappen als tegels
// (vacature → tekst → website → social), eronder één regel per vacature met
// vier bolletjes die laten zien hoe ver hij is. Klik op een tegel = alleen de
// vacatures die bij die stap wachten; nog eens klikken = weer alles.
//
// Rekenen en beslissen doet de pure laag (src/lib/online-flow.ts); hier staat
// alleen hoe het eruitziet en waar elke knop naartoe gaat.
// ---------------------------------------------------------------------------

const STAP_TEKST: Record<Stap, { label: string; doet: string }> = {
  vacature: { label: "Vacature", doet: "gegevens compleet maken" },
  tekst: { label: "Tekst", doet: "tekst schrijven" },
  website: { label: "Website", doet: "online zetten op q4s.nl" },
  social: { label: "Social", doet: "post maken" },
};

const BOLLETJE: Record<Stand, string> = {
  klaar: "bg-emerald-500",
  bezig: "bg-amber-400",
  leeg: "bg-ink-200",
};

const STAND_TEKST: Record<Stand, string> = { klaar: "klaar", bezig: "bezig", leeg: "nog niets" };

/** Waar je voor deze vacature de gegevens vindt (de deal of de vacature zelf). */
function gegevensHref(r: OnlineRij): string | null {
  if (r.dealId) return `/online/vacatures/${r.dealId}`;
  return r.vacatureId ? `/vacatures/${r.vacatureId}` : null;
}

/** De website-tekst uitwerken; zonder website-vacature kan dat alleen via de
 *  map Concept op Website (daar wordt de vacature als concept aangemaakt). */
function tekstHref(r: OnlineRij): string | null {
  return r.vacatureId ? `/vacatures/${r.vacatureId}` : null;
}

/** De juiste map op Website, of de pagina op q4s.nl als hij online staat. */
function websiteHref(r: OnlineRij): string {
  if (r.websiteStatus === "PUBLISHED" && r.slug) return `/vacature/${r.slug}`;
  if (!r.websiteStatus || r.websiteStatus === "CONCEPT") return "/website?tab=concept";
  return "/website?tab=gereed";
}

/** De LinkedIn-studio kent alleen vacatures die online staan. */
function linkedinHref(r: OnlineRij): string | null {
  return r.websiteStatus === "PUBLISHED" && r.vacatureId ? `/website/linkedin?vac=${r.vacatureId}` : null;
}

const vakgebied = (d: string | null) => (d ? labelFor(DISCIPLINES, d) : null);

export function OnlineFlow({ rijen }: { rijen: OnlineRij[] }) {
  const kolommen: Kolom<OnlineRij>[] = [
    {
      k: "functie",
      label: "Functie",
      oplopend: true,
      waarde: (r) => r.functie,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.functie} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-ink-900">{r.functie}</span>
              {r.posities > 1 && (
                <span className="shrink-0 rounded bg-ink-100 px-1.5 text-[9.5px] font-bold tracking-wide text-ink-500 uppercase">
                  {r.posities}×
                </span>
              )}
            </div>
            <div className="truncate text-[12px] font-medium text-ink-400">
              {vakgebied(r.discipline) ?? "vakgebied onbekend"}
            </div>
          </div>
        </div>
      ),
    },
    {
      k: "opdrachtgever",
      label: "Opdrachtgever",
      oplopend: true,
      waarde: (r) => r.opdrachtgever ?? "",
      cel: (r) => (
        <span className="flex max-w-[260px] flex-col">
          <span className="truncate text-ink-700">{r.opdrachtgever ?? <Leeg />}</span>
          {r.plaats && <span className="truncate text-[12px] text-ink-400">{r.plaats}</span>}
        </span>
      ),
    },
    {
      k: "stappen",
      label: "Vacature · Tekst · Website · Social",
      waarde: (r) => klaarAantal(r),
      cel: (r) => <Stapjes r={r} />,
    },
    {
      k: "bijgewerkt",
      label: "Laatst bijgewerkt",
      waarde: (r) => r.bijgewerkt,
      cel: (r) => (
        <span className="text-ink-500" title={formatDate(r.bijgewerkt)}>
          {sinds(r.bijgewerkt)}
        </span>
      ),
    },
    {
      k: "acties",
      label: "Acties",
      rechts: true,
      // Vaste plekken: ontbreekt een stap-knop, dan blijft dat vakje leeg en
      // schuift de rest niet op.
      cel: (r) => (
        <span className="inline-grid grid-cols-3 gap-0.5" onClick={(e) => e.stopPropagation()}>
          <Actie href={tekstHref(r)} titel="Tekst uitwerken">
            <PencilLine />
          </Actie>
          <Actie href={websiteHref(r)} titel={r.websiteStatus === "PUBLISHED" ? "Bekijk op q4s.nl" : "Naar Website"}>
            <Globe />
          </Actie>
          <Actie href={linkedinHref(r)} titel="Post maken in de LinkedIn-studio">
            <Megaphone />
          </Actie>
        </span>
      ),
    },
  ];

  return (
    <Lijst<OnlineRij, Weergave>
      titel="Online"
      uitleg="Van vacature naar tekst, naar de website en naar social. Klik op een stap om te zien wat daar wacht."
      acties={
        <Link href="/online/vacatures/nieuw" className={buttonVariants({ size: "sm" })}>
          <Plus className="h-4 w-4" /> Nieuwe vacature
        </Link>
      }
      tegels={({ weergave, kies }) => (
        <Stappenbalk rijen={rijen} actief={weergave} kies={kies} />
      )}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={WEERGAVEN}
      inWeergave={inWeergave}
      zoekPlaatshouder="Zoek op functie, opdrachtgever, plaats…"
      zoekVelden={zoekVelden}
      standaardSort={{ k: "bijgewerkt", op: false }}
      dossierHref={gegevensHref}
      paneel={paneelVan}
      leegTekst="Geen vacatures in deze stap"
      voet="dubbelklik op een rij opent de vacature"
    />
  );
}

/** Eén icoonknop in de actiecel; zonder href blijft het vakje leeg. */
function Actie({ href, titel, children }: { href: string | null; titel: string; children: React.ReactNode }) {
  if (!href) return <span />;
  const extern = href.startsWith("/vacature/");
  return (
    <Link
      href={href}
      title={titel}
      aria-label={titel}
      target={extern ? "_blank" : undefined}
      className={ICOON}
    >
      {children}
    </Link>
  );
}

/** De vier bolletjes van de flow: ✓ groen, bezig amber, nog niets grijs. */
function Stapjes({ r }: { r: OnlineRij }) {
  const st = standen(r);
  return (
    <span className="flex items-center gap-1.5">
      {STAPPEN.map((s) => (
        <span key={s} aria-hidden title={`${STAP_TEKST[s].label}: ${STAND_TEKST[st[s]]}`} className="flex items-center">
          <span className={cn("h-2.5 w-2.5 rounded-full", BOLLETJE[st[s]])} />
        </span>
      ))}
      <span className="sr-only">{STAPPEN.map((s) => `${STAP_TEKST[s].label}: ${STAND_TEKST[st[s]]}`).join(", ")}</span>
      <span className="ml-1 text-[12px] text-ink-400 tabular-nums">{klaarAantal(r)}/4</span>
    </span>
  );
}

/** De stappenbalk: vier tegels, elk met wat daar wacht en wat al klaar is. */
function Stappenbalk({
  rijen,
  actief,
  kies,
}: {
  rijen: OnlineRij[];
  actief: Weergave;
  kies: (w: Weergave) => void;
}) {
  const t = stapTellers(rijen);
  const af = rijen.filter((r) => wachtStap(r) === null).length;
  const klaarTekst: Record<Stap, string> = {
    vacature: `${t.vacature.klaar} van ${rijen.length} compleet`,
    tekst: `${t.tekst.klaar} tekst klaar`,
    website: `${t.website.klaar} online op q4s.nl`,
    social: `${t.social.klaar} gepost op LinkedIn`,
  };

  return (
    <div>
      <nav
        aria-label="Stappen van de flow"
        className="grid grid-cols-2 overflow-hidden rounded-[10px] border border-ink-200 bg-white md:grid-cols-4"
      >
        {STAPPEN.map((s, i) => {
          const aan = actief === s;
          const wacht = t[s].wacht;
          return (
            <button
              key={s}
              type="button"
              onClick={() => kies(aan ? "alles" : s)}
              aria-pressed={aan}
              title={`Alleen de vacatures die wachten op ${STAP_TEKST[s].doet}`}
              className={cn(
                "relative flex flex-col gap-1 border-ink-100 px-4 py-3 text-left transition-colors [&:not(:last-child)]:border-r",
                aan ? "bg-brand-50 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-brand-600" : "hover:bg-ink-50",
              )}
            >
              <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-500">
                <span
                  className={cn(
                    "grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px]",
                    aan ? "bg-brand-600 text-white" : wacht === 0 ? "bg-emerald-600 text-white" : "bg-ink-100 text-ink-700",
                  )}
                >
                  {wacht === 0 && !aan ? "✓" : i + 1}
                </span>
                {STAP_TEKST[s].label}
              </span>
              <span className={cn("text-[22px] font-semibold tabular-nums", wacht > 0 ? "text-ink-900" : "text-ink-300")}>
                {wacht}
              </span>
              <span className="text-[12.5px] text-ink-500">
                {wacht === 1 ? "wacht hier" : "wachten hier"} · {klaarTekst[s]}
              </span>
              {/* Instagram en TikTok komen later: wel in beeld, nog niet te doen. */}
              {s === "social" && (
                <span className="mt-0.5 flex flex-wrap items-center gap-1">
                  {BINNENKORT.map((k) => (
                    <span
                      key={k.id}
                      className="rounded-full bg-ink-100 px-1.5 py-px text-[10.5px] font-semibold text-ink-400"
                    >
                      {k.label} binnenkort
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      {af > 0 && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-ink-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          {af} {af === 1 ? "vacature staat" : "vacatures staan"} helemaal online én zijn gepost
          {actief !== "klaar" && (
            <button type="button" onClick={() => kies("klaar")} className="font-semibold text-ink-700 underline hover:text-ink-900">
              bekijken
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** Het snel-paneel: de vier stappen verticaal, met per stap de knop ernaartoe. */
function paneelVan(r: OnlineRij) {
  const st = standen(r);
  const stap: { stap: Stap; stand: Stand; wat: string; href: string | null; knop: string }[] = [
    {
      stap: "vacature",
      stand: st.vacature,
      wat:
        st.vacature === "klaar"
          ? [vakgebied(r.discipline), r.opdrachtgever].filter(Boolean).join(" · ")
          // Alleen het vakgebied houdt deze stap tegen; de opdrachtgever telt
          // bewust niet mee (zie stapVacature in src/lib/online-flow.ts).
          : "Nog nodig: het vakgebied",
      href: gegevensHref(r),
      knop: "Gegevens",
    },
    {
      stap: "tekst",
      stand: st.tekst,
      wat:
        st.tekst === "klaar"
          ? "Alle drie de website-secties zijn gevuld"
          : r.vacatureId
            ? `${r.tekstGevuld} van de ${TEKST_SECTIES} secties gevuld (over de functie, werkzaamheden, eisen)`
            : "Nog geen website-vacature — die ontstaat bij Website → Concept",
      href: tekstHref(r) ?? "/website?tab=concept",
      knop: r.vacatureId ? "Tekst uitwerken" : "Naar Concept",
    },
    {
      stap: "website",
      stand: st.website,
      wat:
        st.website === "klaar"
          ? `Online op q4s.nl · ${r.bekeken} keer bekeken`
          : st.website === "bezig"
            ? "Tekst staat klaar, nog niet online"
            : "Nog niet uitgewerkt voor de website",
      href: websiteHref(r),
      knop: st.website === "klaar" ? "Bekijk op q4s.nl" : "Naar Website",
    },
    {
      stap: "social",
      stand: st.social,
      wat:
        st.social === "klaar"
          ? "Gepost op LinkedIn"
          : st.social === "bezig"
            ? "Tekst of concept staat klaar, nog niet gepost"
            : r.websiteStatus === "PUBLISHED"
              ? "Nog geen post"
              : "Kan zodra de vacature online staat",
      href: linkedinHref(r),
      knop: "LinkedIn-studio",
    },
  ];

  return {
    titel: r.functie,
    sub: [r.opdrachtgever, r.plaats].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.functie} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {gegevensHref(r) && (
          <Link href={gegevensHref(r)!} className={buttonVariants({ size: "sm" })}>
            Open vacature <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {r.vacatureId && (
          <Link
            href={`/website/vacatures/${r.vacatureId}/sollicitaties`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Users className="h-4 w-4" /> Sollicitaties {r.sollicitaties > 0 && r.sollicitaties}
          </Link>
        )}
      </>
    ),
    body: (
      <>
        {/* De flow van boven naar beneden: per stap waar hij staat en de knop. */}
        <ol className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200 @3xl:col-span-2">
          {stap.map((s, i) => (
            <li key={s.stap} className="flex items-start gap-3 px-3.5 py-3">
              <span
                className={cn(
                  "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white",
                  s.stand === "klaar" ? "bg-emerald-600" : s.stand === "bezig" ? "bg-amber-500" : "bg-ink-300",
                )}
              >
                {s.stand === "klaar" ? "✓" : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-ink-900">
                  {STAP_TEKST[s.stap].label}
                  <span className="ml-1.5 font-medium text-ink-400">{STAND_TEKST[s.stand]}</span>
                </span>
                <span className="block text-[12.5px] text-ink-500">{s.wat}</span>
              </span>
              {s.href ? (
                <Link
                  href={s.href}
                  target={s.href.startsWith("/vacature/") ? "_blank" : undefined}
                  className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
                >
                  {s.knop}
                  {s.href.startsWith("/vacature/") ? (
                    <ExternalLink className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5" />
                  )}
                </Link>
              ) : (
                // Vaste plek: kan deze stap nog niet, dan geen knop.
                <span className="shrink-0" />
              )}
            </li>
          ))}
        </ol>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Vacature</p>
          <Eigenschap icoon={<Briefcase />} label="Opdrachtgever">
            {r.opdrachtgever}
          </Eigenschap>
          <Eigenschap icoon={<MapPin />} label="Standplaats">
            {r.plaats}
          </Eigenschap>
          <Eigenschap icoon={<PencilLine />} label="Vakgebied">
            {vakgebied(r.discipline)}
          </Eigenschap>
          <Eigenschap icoon={<Users />} label="Posities">
            {r.posities > 1 ? r.posities : null}
          </Eigenschap>
          <Eigenschap icoon={<Eye />} label="Bekeken">
            {r.bekeken > 0 ? r.bekeken : null}
          </Eigenschap>
          <Eigenschap icoon={<Users />} label="Sollicitaties">
            {r.sollicitaties > 0 ? r.sollicitaties : null}
          </Eigenschap>
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Kanalen</p>
          <Eigenschap icoon={<Megaphone />} label="LinkedIn">
            {st.social === "klaar" ? "gepost" : st.social === "bezig" ? "tekst klaar" : null}
          </Eigenschap>
          {BINNENKORT.map((k) => (
            <Eigenschap key={k.id} icoon={<Megaphone />} label={k.label}>
              {null}
            </Eigenschap>
          ))}
          <p className="mt-1.5 text-[12px] text-ink-400">Instagram en TikTok komen er later bij.</p>
        </div>
      </>
    ),
  };
}
