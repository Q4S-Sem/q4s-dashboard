"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText, Hash, Landmark, Link2, Receipt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import { Vergelijking } from "@/components/ui/vergelijking";
import type { ComparisonRow } from "@/lib/facturatie-checks";
import {
  INKOOP_WEERGAVEN,
  inInkoopWeergave,
  inkoopFactuurKant,
  inkoopLijstStatus,
  type InkoopLijstRij,
  type InkoopWeergave,
  type VerkoopLijstRij,
} from "@/lib/facturatie-lijsten";
import type { Koppeling } from "@/lib/factuur-koppel";
import { ketenSluit, timesheetSamenvatting } from "@/lib/inkoop-timesheet";
import { cn, formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { TimesheetsBlok } from "../TimesheetsBlok";

// ---------------------------------------------------------------------------
// INKOOP (/facturatie/inkoop) — de facturen die de freelancers ons sturen, met
// in elke rij de TEGENHANGER: onze verkoopfactuur voor dezelfde persoon en
// periode, plus de marge daartussen.
//
// De lijst-schil (zoeken, weergaven, sorteren, snel-paneel) komt uit
// `components/ui/lijst-shell`; de weergaven en de statuspil uit
// `lib/facturatie-lijsten`; de koppeling en de voorcontrole uit
// `lib/factuur-koppel`. Hier staat alleen hoe het eruitziet.
// ---------------------------------------------------------------------------

/** Eén regel zoals de pagina hem aanlevert: de factuur + wat erbij hoort. */
export type InkoopRegel = InkoopLijstRij & {
  koppel: Koppeling<VerkoopLijstRij>;
  /** De voorcontrole factuur ↔ urenstaat ↔ contract (inkoopVergelijking). */
  controle: ComparisonRow[];
  /** Het document zelf; null = er hangt geen bestand aan (of Testmodus). */
  docHref: string | null;
  /** De weekpagina met de volle controle; null = geen plaatsing of Testmodus. */
  weekHref: string | null;
  /** De bestaande detailpagina van deze inkoopfactuur; null = Testmodus. */
  detailHref: string | null;
  /** De verkoopfactuur van de tegenhanger; null = die is er niet of Testmodus. */
  verkoopHref: string | null;
};

const geld = (n: number) => <span className="tabular-nums">{formatCurrency(n)}</span>;

/** De tonen van de kolom Timesheets — dezelfde kleuren als de statuspil. */
const TOON: Record<string, string> = {
  groen: "text-emerald-700",
  amber: "text-amber-700",
  rood: "text-red-700",
  grijs: "text-ink-300",
};

/**
 * De cel Timesheets: compact "4/4 ✓ 160 u" / "3/4 · 1 ontbreekt" / "niet
 * gekoppeld", met de weken per stuk in de hover-tekst en — als inkoop,
 * urenstaten en verkoop alle drie dezelfde uren hebben — het ketting-icoon.
 */
function TimesheetCel({ r }: { r: InkoopRegel }) {
  const stand = timesheetSamenvatting(r.timesheets);
  const sluit = ketenSluit({
    timesheets: r.timesheets,
    urenFactuur: r.urenFactuur,
    heeftVerkoop: r.koppel.tegen !== null,
    urenVerkoop: r.koppel.tegen?.uren ?? null,
  });
  return (
    <span className="flex items-center gap-1.5" title={stand.detail}>
      <span className={cn("font-semibold tabular-nums", TOON[stand.toon])}>{stand.tekst}</span>
      {sluit && (
        <span title="Inkoop, timesheets en verkoop sluiten op elkaar" aria-label="Inkoop, timesheets en verkoop sluiten op elkaar">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        </span>
      )}
    </span>
  );
}

/** De marge-cel: groen als er wat overblijft, rood bij verlies, grijs zonder paar. */
function MargeCel({ k }: { k: Koppeling<VerkoopLijstRij> }) {
  if (!k.tegen) return <Leeg>nog geen verkoop</Leeg>;
  if (k.marge === null) return <Leeg>verzamelfactuur</Leeg>;
  return (
    <span className={cn("font-semibold tabular-nums", k.marge > 0 ? "text-emerald-700" : "text-red-700")}>
      {formatCurrency(k.marge)}
    </span>
  );
}

export function InkoopTable({
  rijen,
  nu,
  echt,
  acties,
  balk,
}: {
  rijen: InkoopRegel[];
  /** "Nu" als ISO-tekst van de server. */
  nu: string;
  echt: boolean;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  // `nu` komt als ISO-tekst van de server: zo rekenen de weergaven met dezelfde
  // "nu" als de statuspil die de server al berekende (geen hydratie-verschil).
  const now = React.useMemo(() => new Date(nu), [nu]);

  const kolommen: Kolom<InkoopRegel>[] = [
    {
      k: "naam",
      label: "Persoon · klant",
      oplopend: true,
      waarde: (r) => r.naam,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.naam} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.naam}</div>
            <div className="truncate text-[12px] font-medium text-ink-400">{r.klantNaam ?? "geen klant gekoppeld"}</div>
          </div>
        </div>
      ),
    },
    {
      k: "nummer",
      label: "Factuurnummer",
      klasse: "hidden lg:table-cell",
      oplopend: true,
      waarde: (r) => r.nummer,
      cel: (r) => r.nummer ?? <Leeg>geen nummer</Leeg>,
    },
    {
      k: "periode",
      label: "Periode",
      klasse: "hidden md:table-cell",
      oplopend: true,
      waarde: (r) => r.periodeLabel,
      cel: (r) => <span className="text-ink-700">{r.periodeLabel}</span>,
    },
    {
      k: "timesheets",
      label: "Timesheets",
      klasse: "hidden md:table-cell",
      waarde: (r) => r.timesheets.uren,
      cel: (r) => <TimesheetCel r={r} />,
    },
    {
      k: "exclBtw",
      label: "Inkoop excl.",
      rechts: true,
      waarde: (r) => r.exclBtw,
      cel: (r) => <span className="font-medium text-ink-900">{geld(r.exclBtw)}</span>,
    },
    {
      k: "verkoop",
      label: "Verkoop",
      klasse: "hidden md:table-cell",
      waarde: (r) => r.koppel.tegen?.exclBtw ?? null,
      cel: (r) =>
        r.koppel.tegen ? (
          <span className="flex flex-col leading-tight">
            <span className="font-medium text-ink-900">{r.koppel.tegen.nummer}</span>
            <span className="text-[12px] text-ink-400 tabular-nums">{formatCurrency(r.koppel.tegen.exclBtw)}</span>
          </span>
        ) : (
          <Leeg>nog geen verkoop</Leeg>
        ),
    },
    { k: "marge", label: "Marge", rechts: true, waarde: (r) => r.koppel.marge, cel: (r) => <MargeCel k={r.koppel} /> },
    {
      k: "status",
      label: "Status",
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
            <a href={r.docHref} target="_blank" rel="noreferrer" title="Factuur openen" className={ICOON}>
              <FileText />
            </a>
          ) : (
            <span />
          )}
          {r.detailHref ? (
            <Link href={r.detailHref} title="Inkoopfactuur openen" className={ICOON}>
              <ArrowRight />
            </Link>
          ) : (
            <span />
          )}
        </span>
      ),
    },
  ];

  return (
    <Lijst<InkoopRegel, InkoopWeergave>
      titel="Inkoop"
      uitleg="De facturen die de freelancers ons sturen, met de timesheets van die weken en onze verkoopfactuur ertegenover. Klik op een rij voor de controle."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={INKOOP_WEERGAVEN}
      inWeergave={(r, w) => inInkoopWeergave(r, w, now)}
      zoekPlaatshouder="Zoek persoon, klant of nummer…"
      zoekVelden={(r) => [
        r.naam,
        r.klantNaam,
        r.nummer,
        r.periodeLabel,
        r.koppel.tegen?.nummer,
        timesheetSamenvatting(r.timesheets).tekst,
      ]}
      standaardSort={{ k: "exclBtw", op: false }}
      dossierHref={(r) => r.detailHref}
      leegTekst="Geen inkoopfacturen in deze weergave"
      voet={echt ? "dubbelklik op een rij opent de inkoopfactuur" : "Testmodus: de knoppen doen niets"}
      paneel={(r) => paneelInhoud(r, now)}
    />
  );
}

const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

/** Inkoop links, verkoop rechts — dezelfde week, naast elkaar. */
function Kant({
  titel,
  nummer,
  uren,
  tarief,
  bedrag,
  periode,
  sterk,
}: {
  titel: string;
  nummer: string | null;
  uren: number | null;
  tarief: number | null;
  bedrag: number | null;
  periode: string | null;
  sterk?: boolean;
}) {
  return (
    <div className={cn("min-w-0 px-3.5 py-3", sterk && "border-l border-ink-200")}>
      <div className="text-[12px] font-semibold text-ink-500">{titel}</div>
      <div className="mt-0.5 truncate text-[13px] font-semibold text-ink-900">{nummer ?? <Leeg>nog geen factuur</Leeg>}</div>
      <dl className="mt-2 space-y-1 text-[12.5px]">
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Uren</dt>
          <dd className="tabular-nums text-ink-900">{uren === null ? <Leeg /> : formatHours(uren)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Tarief</dt>
          <dd className="tabular-nums text-ink-900">{tarief === null ? <Leeg /> : formatCurrency(tarief)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Excl. btw</dt>
          <dd className="font-semibold tabular-nums text-ink-900">{bedrag === null ? <Leeg /> : formatCurrency(bedrag)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-500">Periode</dt>
          <dd className="truncate text-ink-700">{periode ?? <Leeg />}</dd>
        </div>
      </dl>
    </div>
  );
}

function paneelInhoud(r: InkoopRegel, nu: Date): PaneelInhoud {
  const st = inkoopLijstStatus(r, nu);
  const fout = r.controle.filter((c) => !c.ok).length;
  return {
    titel: r.naam,
    sub: [r.klantNaam, r.periodeLabel].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {r.docHref ? (
          <a href={r.docHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> Factuur
          </a>
        ) : (
          <span aria-disabled="true" title="Er hangt geen bestand aan deze factuur" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>
            <FileText className="h-4 w-4" /> Factuur
          </span>
        )}
        {r.verkoopHref ? (
          <Link href={r.verkoopHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Receipt className="h-4 w-4" /> Verkoop
          </Link>
        ) : (
          <span aria-disabled="true" title="Er is nog geen verkoopfactuur voor deze periode" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>
            <Receipt className="h-4 w-4" /> Verkoop
          </span>
        )}
        {r.weekHref && (
          <Link href={r.weekHref} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            Open de week <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </>
    ),
    body: (
      <>
        {/* De kern van dit paneel: in breed formaat over de volle breedte, zodat
            beide facturen naast elkaar echt te lezen zijn. */}
        <div className="@3xl:col-span-2">
          <p className={RAILKOP}>Inkoop tegenover verkoop</p>
          <div className="grid grid-cols-2 rounded-[10px] border border-ink-200">
            <Kant titel="Zijn factuur" nummer={r.nummer} uren={r.urenFactuur} tarief={r.tariefFactuur} bedrag={r.exclBtw} periode={r.periodeLabel} />
            <Kant
              titel="Onze factuur"
              nummer={r.koppel.tegen?.nummer ?? null}
              uren={r.koppel.tegen?.uren ?? null}
              tarief={r.koppel.tegen?.tarief ?? null}
              bedrag={r.koppel.tegen?.exclBtw ?? null}
              periode={r.koppel.tegen?.periodeLabel ?? null}
              sterk
            />
          </div>
          <p className="mt-2 flex items-center justify-between rounded-[10px] bg-ink-50 px-3.5 py-2 text-[13px]">
            <span className="font-semibold text-ink-700">Marge deze periode</span>
            <span className="font-bold tabular-nums">
              {r.koppel.marge === null ? (
                <Leeg>{r.koppel.tegen ? "verzamelfactuur — niet per week te splitsen" : "nog geen verkoopfactuur"}</Leeg>
              ) : (
                <span className={r.koppel.marge > 0 ? "text-emerald-700" : "text-red-700"}>{formatCurrency(r.koppel.marge)}</span>
              )}
            </span>
          </p>
        </div>

        {/* De urenstaten van de weken die deze factuur beslaat — de verbinding
            factuur ↔ timesheet, met het totaal tegenover de factuur. */}
        <TimesheetsBlok koppeling={r.timesheets} factuur={inkoopFactuurKant(r)} aanpasbaar />

        <div>
          <p className={RAILKOP}>
            Contract-check{" "}
            <span className={cn("font-bold", fout > 0 ? "text-red-600" : "text-emerald-600")}>
              {fout === 0 ? "alles klopt" : `${fout} ${fout === 1 ? "afwijking" : "afwijkingen"}`}
            </span>
          </p>
          <Vergelijking rijen={r.controle} />
          <p className="mt-1.5 text-[12px] text-ink-400">
            Dit is de snelle check op wat in de lijst bekend is. De volledige controle staat op de weekpagina.
          </p>
        </div>

        <div>
          <p className={RAILKOP}>Factuur</p>
          <Eigenschap icoon={<Hash />} label="Nummer">{r.nummer}</Eigenschap>
          <Eigenschap icoon={<Receipt />} label="Incl. btw">{formatCurrency(r.bedrag)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Factuurdatum">{r.datum ? formatDate(r.datum) : null}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Vervalt">{r.vervalt ? formatDate(r.vervalt) : null}</Eigenschap>
          <Eigenschap icoon={<Landmark />} label="IBAN">{r.ibanFactuur}</Eigenschap>
          <Eigenschap icoon={<FileText />} label="Status">
            <Pil toon={st.toon}>{st.label}</Pil>
          </Eigenschap>
        </div>
      </>
    ),
  };
}
