"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText, Landmark, Link2, Receipt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Eigenschap, Initiaal, LIJST_ICOON, Pil } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import { Vergelijking } from "@/components/ui/vergelijking";
import type { ComparisonRow } from "@/lib/facturatie-checks";
import {
  INKOOP_WEERGAVEN,
  betaalVolgorde,
  inInkoopWeergave,
  inkoopBucket,
  inkoopFactuurKant,
  inkoopLijstStatus,
  vervalLabel,
  type InkoopLijstRij,
  type InkoopWeergave,
  type VerkoopLijstRij,
} from "@/lib/facturatie-lijsten";
import type { Koppeling } from "@/lib/factuur-koppel";
import { ketenSluit, timesheetSamenvatting, timesheetVergelijking, wekenTekst } from "@/lib/inkoop-timesheet";
import { cn, formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { MargeBlok, Oordeel } from "../PaneelDelen";
import { TimesheetsBlok } from "../TimesheetsBlok";

// ---------------------------------------------------------------------------
// INKOOP (/facturatie/inkoop): de facturen die de freelancers ons sturen. Opent op
// wat er nog moet gebeuren, met wat het eerst betaald moet worden bovenaan.
//
// Hier staat alleen hoe het eruitziet; de weergaven, de koppeling en de controle
// komen uit lib/facturatie-lijsten, lib/factuur-koppel en lib/inkoop-timesheet.
// ---------------------------------------------------------------------------

/** Eén regel zoals de pagina hem aanlevert: de factuur + wat erbij hoort. */
export type InkoopRegel = InkoopLijstRij & {
  koppel: Koppeling<VerkoopLijstRij>;
  /** De voorcontrole factuur ↔ timesheet ↔ afspraak (inkoopVergelijking). */
  controle: ComparisonRow[];
  /** Het document zelf; null = er hangt geen bestand aan (of Testmodus). */
  docHref: string | null;
  /** De weekpagina met de volle controle; null = geen plaatsing of Testmodus. */
  weekHref: string | null;
  /** De detailpagina van deze inkoopfactuur; null = Testmodus. */
  detailHref: string | null;
  /** De verkoopfactuur van de tegenhanger; null = die is er niet of Testmodus. */
  verkoopHref: string | null;
};

const TOON: Record<string, string> = { groen: "text-emerald-700", amber: "text-amber-700", rood: "text-red-700", grijs: "text-ink-400" };

/** Is de timesheet er, en hoeveel uur staat erop? */
function TimesheetCel({ r }: { r: InkoopRegel }) {
  const k = r.timesheets;
  const stand = timesheetSamenvatting(k);
  const urenFout = stand.toon === "groen" && timesheetVergelijking(k, { urenFactuur: r.urenFactuur }).some((x) => !x.ok);
  const sluit = ketenSluit({ timesheets: k, urenFactuur: r.urenFactuur, heeftVerkoop: r.koppel.tegen !== null, urenVerkoop: r.koppel.tegen?.uren ?? null });
  const tekst = k.ontbreekt.length > 0
    ? k.nodig === 1 ? "ontbreekt" : `${k.ontbreekt.length} van ${k.nodig} ontbreekt`
    : stand.toon === "groen" ? `${formatHours(k.uren ?? 0)} uur` : stand.tekst;
  return (
    <span className="flex flex-col leading-tight" title={stand.detail}>
      <span className={cn("inline-flex items-center gap-1.5 font-medium", urenFout ? TOON.rood : TOON[stand.toon])}>
        {tekst}
        {sluit && <Link2 className="h-3.5 w-3.5 text-emerald-600" aria-label="Inkoop, timesheets en verkoop sluiten op elkaar" />}
      </span>
      {urenFout && <span className="text-[12px] text-red-700">factuur {formatHours(r.urenFactuur!)} uur</span>}
    </span>
  );
}

export function InkoopTable({
  rijen,
  nu,
  echt,
  begin,
  acties,
  balk,
}: {
  rijen: InkoopRegel[];
  /** "Nu" als ISO-tekst van de server: zo rekent de browser met dezelfde dag. */
  nu: string;
  echt: boolean;
  begin?: string;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  const now = React.useMemo(() => new Date(nu), [nu]);

  const kolommen: Kolom<InkoopRegel>[] = [
    {
      k: "naam",
      label: "Persoon",
      oplopend: true,
      waarde: (r) => r.naam,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.naam} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.naam}</div>
            <div className="truncate text-[12px] text-ink-500">{r.klantNaam ?? "geen klant gekoppeld"}</div>
          </div>
        </div>
      ),
    },
    {
      k: "nummer",
      label: "Factuur",
      oplopend: true,
      waarde: (r) => r.nummer,
      cel: (r) => (
        <span className="flex flex-col leading-tight">
          <span className="font-medium text-ink-900">{r.nummer ?? "zonder nummer"}</span>
          <span className="text-[12px] text-ink-500">{r.periodeLabel}</span>
        </span>
      ),
    },
    { k: "timesheets", label: "Timesheet", waarde: (r) => r.timesheets.uren, cel: (r) => <TimesheetCel r={r} /> },
    {
      k: "exclBtw",
      label: "Zonder btw",
      rechts: true,
      waarde: (r) => r.exclBtw,
      cel: (r) => (
        <span className="flex flex-col leading-tight">
          <span className="font-semibold text-ink-900">{formatCurrency(r.exclBtw)}</span>
          <span className="text-[12px] text-ink-500">{r.btwOnbekend ? "btw onbekend" : `${formatCurrency(r.bedrag)} met btw`}</span>
        </span>
      ),
    },
    {
      k: "marge",
      label: "Marge",
      klasse: "hidden xl:table-cell",
      rechts: true,
      waarde: (r) => r.koppel.marge,
      cel: (r) =>
        r.koppel.marge === null ? (
          <span className="text-[12.5px] text-ink-400">{r.koppel.tegen ? "verzamelfactuur" : "nog geen verkoop"}</span>
        ) : (
          <span className={cn("font-semibold", r.koppel.marge < 0 ? "text-red-700" : "text-emerald-700")}>{formatCurrency(r.koppel.marge)}</span>
        ),
    },
    {
      k: "vervalt",
      label: "Betalen vóór",
      klasse: "hidden md:table-cell",
      oplopend: true,
      waarde: betaalVolgorde,
      cel: (r) => {
        if (inkoopBucket(r) === "betaald") return <Leeg />;
        const v = vervalLabel(r.vervalt, false, now);
        return (
          <span className="flex flex-col leading-tight">
            <span className="text-ink-900 tabular-nums">{r.vervalt ? formatDate(r.vervalt) : "onbekend"}</span>
            {r.vervalt && <span className={cn("text-[12px]", v.toon === "rood" ? "font-semibold text-red-700" : v.toon === "oranje" ? "text-amber-700" : "text-ink-500")}>{v.tekst}</span>}
          </span>
        );
      },
    },
    {
      k: "status",
      label: "Stand",
      cel: (r) => {
        const st = inkoopLijstStatus(r, now);
        return <Pil toon={st.toon}>{st.label}</Pil>;
      },
    },
    {
      k: "acties",
      label: "",
      rechts: true,
      cel: (r) => (
        // Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets.
        <span className="inline-grid grid-cols-2 gap-0.5" onClick={(e) => e.stopPropagation()}>
          {r.docHref ? (
            <a href={r.docHref} target="_blank" rel="noreferrer" title="Zijn factuur bekijken" className={LIJST_ICOON}><FileText /></a>
          ) : (
            <span />
          )}
          {r.detailHref ? <Link href={r.detailHref} title="Openen" className={LIJST_ICOON}><ArrowRight /></Link> : <span />}
        </span>
      ),
    },
  ];

  return (
    <Lijst<InkoopRegel, InkoopWeergave>
      titel="Inkoop"
      uitleg="Facturen van freelancers die wij moeten betalen."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={INKOOP_WEERGAVEN}
      begin={begin}
      bedragVan={(r) => r.exclBtw}
      inWeergave={inInkoopWeergave}
      zoekPlaatshouder="Zoek persoon, klant of nummer…"
      zoekVelden={(r) => [r.naam, r.klantNaam, r.nummer, r.periodeLabel, r.koppel.tegen?.nummer]}
      standaardSort={{ k: "vervalt", op: true }}
      dossierHref={(r) => r.detailHref}
      leegTekst={(w) => (w === "open" ? "Niets te doen: alle facturen zijn betaald." : "Geen facturen in deze weergave.")}
      voet={echt ? "bedragen op de tegels zijn zonder btw" : "Testmodus: de knoppen doen niets"}
      paneel={(r) => paneelInhoud(r, now)}
    />
  );
}

function paneelInhoud(r: InkoopRegel, nu: Date): PaneelInhoud {
  const st = inkoopLijstStatus(r, nu);
  // Kilometers staan alleen in de vergelijking met de timesheet; de rest in de voorcontrole.
  const rijen = [
    ...r.controle,
    ...timesheetVergelijking(r.timesheets, inkoopFactuurKant(r)).filter((x) => !r.controle.some((c) => c.key === x.key)),
  ];
  const fout = rijen.filter((x) => !x.ok).map((x) => x.label.toLowerCase());
  const mist = r.timesheets.ontbreekt;
  return {
    titel: r.naam,
    sub: [r.klantNaam, `factuur ${r.nummer ?? "zonder nummer"}`, r.periodeLabel].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {r.detailHref && (
          <Link href={r.detailHref} className={buttonVariants({ size: "sm" })}>Factuur openen <ArrowRight /></Link>
        )}
        {r.weekHref && <Link href={r.weekHref} className={buttonVariants({ variant: "outline", size: "sm" })}>Naar de week</Link>}
        {r.docHref && (
          <a href={r.docHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}><FileText /> PDF</a>
        )}
        {r.verkoopHref && <Link href={r.verkoopHref} className={buttonVariants({ variant: "outline", size: "sm" })}><Receipt /> Onze factuur</Link>}
      </>
    ),
    body: (
      <>
        {fout.length > 0 ? (
          <Oordeel toon="rood">
            Klopt niet: {fout.join(", ")}.{mist.length > 0 && ` Ook ontbreekt de timesheet van ${wekenTekst(mist)}.`}
          </Oordeel>
        ) : mist.length > 0 ? (
          <Oordeel toon="oranje">De timesheet van {wekenTekst(mist)} ontbreekt, dus de uren zijn nog niet te controleren.</Oordeel>
        ) : r.timesheets.nodig === 0 ? (
          <Oordeel toon="oranje">Deze factuur hangt nog niet aan een week, dus de uren zijn nog niet te controleren.</Oordeel>
        ) : (
          <Oordeel toon="groen">De factuur klopt met de timesheets en de afspraken.</Oordeel>
        )}
        <MargeBlok
          inkoop={{ nummer: r.nummer, bedrag: r.exclBtw }}
          verkoop={r.koppel.tegen && { nummer: r.koppel.tegen.nummer, bedrag: r.koppel.tegen.exclBtw }}
          marge={r.koppel.marge}
        />
        <div>
          <p className={RAILKOP}>Controle</p>
          <Vergelijking rijen={rijen} />
        </div>
        <TimesheetsBlok koppeling={r.timesheets} factuur={inkoopFactuurKant(r)} aanpasbaar />
        <div>
          <p className={RAILKOP}>Betalen</p>
          <Eigenschap icoon={<Receipt />} label="Bedrag met btw">{formatCurrency(r.bedrag)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Factuurdatum">{r.datum ? formatDate(r.datum) : null}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Betalen vóór">{r.vervalt ? formatDate(r.vervalt) : null}</Eigenschap>
          <Eigenschap icoon={<Landmark />} label="IBAN">{r.ibanDossier ?? r.ibanFactuur}</Eigenschap>
          <Eigenschap icoon={<FileText />} label="Stand"><Pil toon={st.toon}>{st.label}</Pil></Eigenschap>
        </div>
      </>
    ),
  };
}
