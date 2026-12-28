"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText, Receipt, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Eigenschap, Initiaal, LIJST_ICOON, Pil } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import { Vergelijking } from "@/components/ui/vergelijking";
import {
  VERKOOP_WEERGAVEN,
  inVerkoopWeergave,
  verkoopLijstStatus,
  vervalLabel,
  type InkoopLijstRij,
  type VerkoopLijstRij,
  type VerkoopWeergave,
} from "@/lib/facturatie-lijsten";
import type { Koppeling } from "@/lib/factuur-koppel";
import { timesheetVergelijking, wekenTekst } from "@/lib/inkoop-timesheet";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { MargeBlok, Oordeel } from "../PaneelDelen";
import { TimesheetsBlok } from "../TimesheetsBlok";

// ---------------------------------------------------------------------------
// VERKOOP (/facturatie/verkoop): het spiegelbeeld van Inkoop, onze facturen aan de
// klant. Opent op wat nog verstuurd of nagebeld moet worden.
// ---------------------------------------------------------------------------

export type VerkoopRegel = VerkoopLijstRij & {
  koppel: Koppeling<InkoopLijstRij>;
  /** De factuurpagina; null = Testmodus. */
  detailHref: string | null;
  /** De PDF van deze factuur; null = Testmodus. */
  pdfHref: string | null;
  /** De inkoopfactuur van de tegenhanger; null = die is er niet of Testmodus. */
  inkoopHref: string | null;
};

export function VerkoopTable({
  rijen,
  nu,
  echt,
  begin,
  acties,
  balk,
}: {
  rijen: VerkoopRegel[];
  nu: string;
  echt: boolean;
  begin?: string;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  const now = React.useMemo(() => new Date(nu), [nu]);

  const kolommen: Kolom<VerkoopRegel>[] = [
    {
      k: "klant",
      label: "Klant",
      oplopend: true,
      waarde: (r) => r.klantNaam,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.klantNaam} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.klantNaam}</div>
            <div className="truncate text-[12px] text-ink-500">{r.persoonNaam ?? "geen persoon op de regels"}</div>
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
          <span className="font-medium text-ink-900">{r.nummer}</span>
          <span className="text-[12px] text-ink-500">{r.periodeLabel}</span>
        </span>
      ),
    },
    {
      k: "exclBtw",
      label: "Zonder btw",
      rechts: true,
      waarde: (r) => r.exclBtw,
      cel: (r) => (
        <span className="flex flex-col leading-tight">
          <span className="font-semibold text-ink-900">{formatCurrency(r.exclBtw)}</span>
          <span className="text-[12px] text-ink-500">{formatCurrency(r.bedrag)} met btw</span>
        </span>
      ),
    },
    {
      k: "inkoop",
      label: "Zijn factuur",
      klasse: "hidden lg:table-cell",
      rechts: true,
      waarde: (r) => r.koppel.tegen?.exclBtw ?? null,
      cel: (r) =>
        r.koppel.tegen ? (
          <span className="flex flex-col leading-tight">
            <span className="text-ink-900">{formatCurrency(r.koppel.tegen.exclBtw)}</span>
            <span className="text-[12px] text-ink-500">{r.koppel.tegen.nummer ?? "zonder nummer"}</span>
          </span>
        ) : (
          <span className="text-[12.5px] text-ink-400">nog niet binnen</span>
        ),
    },
    {
      k: "marge",
      label: "Marge",
      klasse: "hidden md:table-cell",
      rechts: true,
      waarde: (r) => r.koppel.marge,
      cel: (r) =>
        r.koppel.marge === null ? (
          r.koppel.tegen ? <span className="text-[12.5px] text-ink-400">verzamelfactuur</span> : <Leeg />
        ) : (
          <span className={cn("font-semibold", r.koppel.marge < 0 ? "text-red-700" : "text-emerald-700")}>{formatCurrency(r.koppel.marge)}</span>
        ),
    },
    {
      k: "vervalt",
      label: "Klant betaalt vóór",
      klasse: "hidden md:table-cell",
      oplopend: true,
      waarde: (r) => new Date(r.dueDate).getTime(),
      cel: (r) => {
        const v = vervalLabel(r.dueDate, false, now);
        return (
          <span className="flex flex-col leading-tight">
            <span className="text-ink-900 tabular-nums">{formatDate(r.dueDate)}</span>
            {r.status === "SENT" && <span className={cn("text-[12px]", v.toon === "rood" ? "font-semibold text-red-700" : "text-ink-500")}>{v.tekst}</span>}
          </span>
        );
      },
    },
    {
      k: "status",
      label: "Stand",
      cel: (r) => {
        const st = verkoopLijstStatus(r, now);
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
          {r.pdfHref ? <a href={r.pdfHref} target="_blank" rel="noreferrer" title="Factuur als PDF" className={LIJST_ICOON}><FileText /></a> : <span />}
          {r.detailHref ? <Link href={r.detailHref} title="Openen" className={LIJST_ICOON}><ArrowRight /></Link> : <span />}
        </span>
      ),
    },
  ];

  return (
    <Lijst<VerkoopRegel, VerkoopWeergave>
      titel="Verkoop"
      uitleg="Onze facturen aan de klant."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={VERKOOP_WEERGAVEN}
      begin={begin}
      bedragVan={(r) => r.exclBtw}
      inWeergave={(r, w) => inVerkoopWeergave(r, w, now)}
      zoekPlaatshouder="Zoek klant, persoon of nummer…"
      zoekVelden={(r) => [r.klantNaam, r.persoonNaam, r.nummer, r.periodeLabel, r.koppel.tegen?.nummer]}
      standaardSort={{ k: "vervalt", op: true }}
      dossierHref={(r) => r.detailHref}
      leegTekst={(w) =>
        rijen.length === 0 ? (
          <span className="flex flex-col items-center gap-3">
            <span>
              Nog geen facturen. Ze komen hier vanzelf zodra je in de Weekverwerker
              <br />
              alle weken van een periode hebt goedgekeurd.
            </span>
            <Link href="/facturatie" className={buttonVariants({ variant: "outline", size: "sm" })}>Naar de Weekverwerker <ArrowRight /></Link>
          </span>
        ) : w === "open" ? "Niets te doen: alles is verstuurd en niets is te laat." : "Geen facturen in deze weergave."
      }
      voet={echt ? "bedragen op de tegels zijn zonder btw" : "Testmodus: de knoppen doen niets"}
      paneel={(r) => paneelInhoud(r, now)}
    />
  );
}

function paneelInhoud(r: VerkoopRegel, nu: Date): PaneelInhoud {
  const st = verkoopLijstStatus(r, nu);
  // Alleen de uren: onze verkoopprijs hoort niet gelijk te zijn aan wat die week ons kost.
  const rijen = timesheetVergelijking(r.timesheets, { urenFactuur: r.uren });
  const fout = rijen.some((x) => !x.ok);
  const mist = r.timesheets.ontbreekt;
  return {
    titel: r.klantNaam,
    sub: [r.persoonNaam, `factuur ${r.nummer}`, r.periodeLabel].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.klantNaam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {r.detailHref && <Link href={r.detailHref} className={buttonVariants({ size: "sm" })}>Factuur openen <ArrowRight /></Link>}
        {r.pdfHref && <a href={r.pdfHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}><FileText /> PDF</a>}
        {r.inkoopHref && <Link href={r.inkoopHref} className={buttonVariants({ variant: "outline", size: "sm" })}><Wallet /> Zijn factuur</Link>}
      </>
    ),
    body: (
      <>
        {fout || (r.koppel.marge ?? 0) < 0 ? (
          <Oordeel toon="rood">{fout ? "De uren op deze factuur wijken af van de timesheets." : "Op deze factuur maken we verlies."}</Oordeel>
        ) : mist.length > 0 ? (
          <Oordeel toon="oranje">De timesheet van {wekenTekst(mist)} ontbreekt.</Oordeel>
        ) : r.timesheets.nodig > 0 ? (
          <Oordeel toon="groen">De uren kloppen met de timesheets.</Oordeel>
        ) : null}
        <MargeBlok
          inkoop={r.koppel.tegen && { nummer: r.koppel.tegen.nummer, bedrag: r.koppel.tegen.exclBtw }}
          verkoop={{ nummer: r.nummer, bedrag: r.exclBtw }}
          marge={r.koppel.marge}
        />
        {rijen.length > 0 && (
          <div>
            <p className={RAILKOP}>Controle</p>
            <Vergelijking rijen={rijen} />
          </div>
        )}
        <TimesheetsBlok koppeling={r.timesheets} factuur={{ urenFactuur: r.uren }} />
        <div>
          <p className={RAILKOP}>Factuur</p>
          <Eigenschap icoon={<Receipt />} label="Bedrag met btw">{formatCurrency(r.bedrag)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Factuurdatum">{formatDate(r.datum)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Klant betaalt vóór">{formatDate(r.dueDate)}</Eigenschap>
          <Eigenschap icoon={<FileText />} label="Stand"><Pil toon={st.toon}>{st.label}</Pil></Eigenschap>
        </div>
      </>
    ),
  };
}
