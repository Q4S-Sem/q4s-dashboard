"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  Eye,
  Globe,
  Kanban,
  MapPin,
  PencilLine,
  Plus,
  Sparkles,
  Users,
  Users2,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Eigenschap, Initiaal, Pil, LIJST_ICOON as ICOON } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import { sinds } from "@/lib/lijst";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { cn, formatDate } from "@/lib/utils";
import { TEKST_SECTIES } from "@/lib/online-flow";
import {
  GEEN_FILTER,
  VACATURE_WEERGAVEN,
  fase,
  filterOpties,
  inPipeline,
  inVacatureWeergave,
  pasFilterToe,
  teLaat,
  zoekVelden,
  type VacatureFilter,
  type VacatureRij,
  type VacatureWeergave,
} from "@/lib/vacatures-lijst";

// ---------------------------------------------------------------------------
// DE VACATURELIJST (Online → Vacatures) in de nieuwe stijl. Eén regel per
// vacature met wat je ervan moet weten: de functie, de opdrachtgever, waar de
// werving staat (openstaand met startdatum, of de kandidaat + pipelinefase) en
// hoe ver hij op de website is.
//
// Behouden uit de twee oude lijsten: de AI-knop "zoek kandidaat" (hoort bij de
// werving, blijft in de rij staan), de filters vakgebied/opdrachtgever en de
// tellers per fase — die zitten nu in de weergaven-schakelaar.
//
// Rekenen en beslissen doet de pure laag (src/lib/vacatures-lijst.ts).
// ---------------------------------------------------------------------------

const FASE_PIL: Record<"concept" | "gereed" | "online", { toon: "groen" | "amber" | "grijs"; label: string }> = {
  concept: { toon: "grijs", label: "Concept" },
  gereed: { toon: "amber", label: "Gereed" },
  online: { toon: "groen", label: "Online" },
};

const vakgebied = (d: string | null) => (d ? labelFor(DISCIPLINES, d) : null);

/** Het dossier van deze vacature: de deal, of anders de website-vacature. */
const dossierHref = (r: VacatureRij) => `/online/vacatures/${r.id}`;

/** Zoek met AI een kandidaat — alleen bij een vacature uit de werving. */
const matchHref = (r: VacatureRij) =>
  r.dealId && !inPipeline(r) ? `/online/vacatures/${r.dealId}/match` : null;

/** De website-tekst uitwerken; dat kan pas als er een website-vacature is. */
const tekstHref = (r: VacatureRij) => (r.vacatureId ? `/vacatures/${r.vacatureId}` : null);

const sollicitatiesHref = (r: VacatureRij) =>
  r.vacatureId ? `/website/vacatures/${r.vacatureId}/sollicitaties` : null;

export function VacaturesLijst({ rijen }: { rijen: VacatureRij[] }) {
  const [filter, setFilter] = React.useState<VacatureFilter>(GEEN_FILTER);
  // De keuzelijsten vullen we uit ÁLLE rijen, zodat een keuze niet verdwijnt
  // zodra je hem gebruikt.
  const opties = React.useMemo(() => filterOpties(rijen, (d) => labelFor(DISCIPLINES, d)), [rijen]);
  const zichtbaar = React.useMemo(() => pasFilterToe(rijen, filter), [rijen, filter]);

  const kolommen: Kolom<VacatureRij>[] = [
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
          {(r.plaats || r.bron) && (
            <span className="truncate text-[12px] text-ink-400">
              {[r.plaats, r.bron && `via ${r.bron}`].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      ),
    },
    {
      k: "werving",
      label: "Werving",
      klasse: "hidden md:table-cell",
      // Eerst de pipeline (kandidaat gekoppeld), daarna op startdatum.
      waarde: (r) => (inPipeline(r) ? `0${r.kandidaat}` : `1${r.start ?? "9"}`),
      cel: (r) =>
        inPipeline(r) ? (
          <span className="flex max-w-[220px] flex-col">
            <span className="flex items-center gap-1.5 truncate font-medium text-ink-900">
              <Users2 className="h-3.5 w-3.5 shrink-0 text-ink-400" /> {r.kandidaat}
            </span>
            {r.fase && <span className="truncate text-[12px] text-ink-400">{r.fase}</span>}
          </span>
        ) : r.start ? (
          <span
            className={cn("flex items-center gap-1.5 tabular-nums", teLaat(r) ? "font-semibold text-red-600" : "text-ink-700")}
            title={teLaat(r) ? "De verwachte startdatum is verstreken" : "Verwachte startdatum"}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-ink-400" /> {formatDate(r.start)}
          </span>
        ) : (
          <Leeg>openstaand</Leeg>
        ),
    },
    {
      k: "website",
      label: "Website",
      waarde: (r) => fase(r),
      cel: (r) => {
        const f = FASE_PIL[fase(r)];
        return (
          <span className="flex items-center gap-2">
            <Pil toon={f.toon}>{f.label}</Pil>
            <span className="text-[12px] text-ink-400 tabular-nums">
              {fase(r) === "online" ? `${r.bekeken}× bekeken` : `${r.tekstGevuld}/${TEKST_SECTIES} secties`}
            </span>
          </span>
        );
      },
    },
    {
      k: "bijgewerkt",
      label: "Laatst bijgewerkt",
      klasse: "hidden xl:table-cell",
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
      // Vaste plekken: ontbreekt een actie, dan blijft dat vakje leeg en schuift
      // de rest niet op.
      cel: (r) => (
        <span className="inline-grid grid-cols-3 gap-0.5" onClick={(e) => e.stopPropagation()}>
          {inPipeline(r) ? (
            <Link href="/crm" title="Naar de pipeline" aria-label="Naar de pipeline" className={ICOON}>
              <Kanban />
            </Link>
          ) : (
            <Actie href={matchHref(r)} titel="Zoek kandidaat met AI">
              <Sparkles />
            </Actie>
          )}
          <Actie href={tekstHref(r)} titel="Tekst uitwerken">
            <PencilLine />
          </Actie>
          <Actie href={sollicitatiesHref(r)} titel="Sollicitaties op deze vacature">
            <Users />
          </Actie>
        </span>
      ),
    },
  ];

  return (
    <Lijst<VacatureRij, VacatureWeergave>
      titel="Vacatures"
      uitleg="Alle vacatures van de werkplek Online: wat openstaat, wat in de pipeline zit en hoe ver ze op de website zijn."
      acties={
        <Link href="/online/vacatures/nieuw" className={buttonVariants({ size: "sm" })}>
          <Plus className="h-4 w-4" /> Nieuwe vacature
        </Link>
      }
      filters={
        <>
          <Select
            aria-label="Vakgebied"
            className="w-44"
            onValueChange={(vak) => setFilter((f) => ({ ...f, vak }))}
          >
            <option value="">Alle vakgebieden</option>
            {opties.vakken.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Opdrachtgever"
            className="w-48"
            onValueChange={(klant) => setFilter((f) => ({ ...f, klant }))}
          >
            <option value="">Alle opdrachtgevers</option>
            {opties.klanten.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </>
      }
      rijen={zichtbaar}
      kolommen={kolommen}
      weergaven={VACATURE_WEERGAVEN}
      inWeergave={inVacatureWeergave}
      zoekPlaatshouder="Zoek op functie, opdrachtgever, plaats, kandidaat…"
      zoekVelden={zoekVelden}
      standaardSort={{ k: "bijgewerkt", op: false }}
      dossierHref={dossierHref}
      paneel={paneelVan}
      leegTekst="Geen vacatures in deze weergave"
      voet="dubbelklik op een rij opent het dossier"
    />
  );
}

/** Eén icoonknop in de actiecel; zonder href blijft het vakje leeg. */
function Actie({ href, titel, children }: { href: string | null; titel: string; children: React.ReactNode }) {
  if (!href) return <span />;
  return (
    <Link href={href} title={titel} aria-label={titel} className={ICOON}>
      {children}
    </Link>
  );
}

/** Het snel-paneel: waar de vacature staat, zonder door te klikken. */
function paneelVan(r: VacatureRij): PaneelInhoud {
  const f = FASE_PIL[fase(r)];
  return {
    titel: r.functie,
    sub: [r.opdrachtgever, r.plaats].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.functie} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        <Link href={dossierHref(r)} className={buttonVariants({ size: "sm" })}>
          Open vacature <ArrowRight className="h-4 w-4" />
        </Link>
        {matchHref(r) && (
          <Link href={matchHref(r)!} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Sparkles className="h-4 w-4" /> Zoek kandidaat
          </Link>
        )}
        {sollicitatiesHref(r) && (
          <Link href={sollicitatiesHref(r)!} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Users className="h-4 w-4" /> Sollicitaties {r.sollicitaties > 0 && r.sollicitaties}
          </Link>
        )}
      </>
    ),
    body: (
      <>
        <div>
          <p className={RAILKOP}>Vacature</p>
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
          <Eigenschap icoon={<Briefcase />} label="Binnengekomen via">
            {r.bron}
          </Eigenschap>
        </div>

        <div>
          <p className={RAILKOP}>Werving</p>
          <Eigenschap icoon={<Users2 />} label="Kandidaat">
            {r.kandidaat}
          </Eigenschap>
          <Eigenschap icoon={<Kanban />} label="Fase">
            {inPipeline(r) ? r.fase : "Nog geen kandidaat"}
          </Eigenschap>
          <Eigenschap icoon={<CalendarClock />} label="Verwachte start">
            {r.start ? (
              <span className={teLaat(r) ? "text-red-600" : undefined}>{formatDate(r.start)}</span>
            ) : null}
          </Eigenschap>
        </div>

        <div>
          <p className={RAILKOP}>Online</p>
          <Eigenschap icoon={<Globe />} label="Website">
            <Pil toon={f.toon}>{f.label}</Pil>
          </Eigenschap>
          <Eigenschap icoon={<PencilLine />} label="Tekst">
            {`${r.tekstGevuld} van de ${TEKST_SECTIES} secties`}
          </Eigenschap>
          <Eigenschap icoon={<Eye />} label="Bekeken">
            {r.bekeken > 0 ? r.bekeken : null}
          </Eigenschap>
          <Eigenschap icoon={<Users />} label="Sollicitaties">
            {r.sollicitaties > 0 ? r.sollicitaties : null}
          </Eigenschap>
        </div>
      </>
    ),
  };
}
