"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText, Hash, Receipt, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import {
  VERKOOP_WEERGAVEN,
  inVerkoopWeergave,
  verkoopLijstStatus,
  type InkoopLijstRij,
  type VerkoopLijstRij,
  type VerkoopWeergave,
} from "@/lib/facturatie-lijsten";
import type { Koppeling } from "@/lib/factuur-koppel";
import { cn, formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { TimesheetsBlok } from "../TimesheetsBlok";

// ---------------------------------------------------------------------------
// VERKOOP (/facturatie/verkoop) — het spiegelbeeld van Inkoop: onze facturen aan
// de klant, met in elke rij de inkoopfactuur van de freelancer ertegenover en de
// marge daartussen. Zelfde schil, zelfde koppeling, andere kant.
// ---------------------------------------------------------------------------

export type VerkoopRegel = VerkoopLijstRij & {
  koppel: Koppeling<InkoopLijstRij>;
  /** De bestaande factuurpagina; null = Testmodus. */
  detailHref: string | null;
  /** De PDF van deze factuur; null = Testmodus. */
  pdfHref: string | null;
  /** De inkoopfactuur van de tegenhanger; null = die is er niet of Testmodus. */
  inkoopHref: string | null;
};

/** De marge-cel: groen als er wat overblijft, rood bij verlies, grijs zonder paar. */
function MargeCel({ k }: { k: Koppeling<InkoopLijstRij> }) {
  if (!k.tegen) return <Leeg>nog geen inkoop</Leeg>;
  if (k.marge === null) return <Leeg>verzamelfactuur</Leeg>;
  return (
    <span className={cn("font-semibold tabular-nums", k.marge > 0 ? "text-emerald-700" : "text-red-700")}>
      {formatCurrency(k.marge)}
    </span>
  );
}

const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

export function VerkoopTable({
  rijen,
  nu,
  echt,
  acties,
  balk,
}: {
  rijen: VerkoopRegel[];
  nu: string;
  echt: boolean;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  const now = React.useMemo(() => new Date(nu), [nu]);

  const kolommen: Kolom<VerkoopRegel>[] = [
    {
      k: "klant",
      label: "Klant · persoon",
      oplopend: true,
      waarde: (r) => r.klantNaam,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.klantNaam} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.klantNaam}</div>
            <div className="truncate text-[12px] font-medium text-ink-400">{r.persoonNaam ?? "geen persoon op de regels"}</div>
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
      cel: (r) => <span className="font-medium text-ink-900">{r.nummer}</span>,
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
      k: "exclBtw",
      label: "Verkoop excl.",
      rechts: true,
      waarde: (r) => r.exclBtw,
      cel: (r) => <span className="font-medium text-ink-900 tabular-nums">{formatCurrency(r.exclBtw)}</span>,
    },
    {
      k: "inkoop",
      label: "Inkoop",
      klasse: "hidden md:table-cell",
      waarde: (r) => r.koppel.tegen?.exclBtw ?? null,
      cel: (r) =>
        r.koppel.tegen ? (
          <span className="flex flex-col leading-tight">
            <span className="font-medium text-ink-900">{r.koppel.tegen.nummer ?? r.koppel.tegen.naam}</span>
            <span className="text-[12px] text-ink-400 tabular-nums">{formatCurrency(r.koppel.tegen.exclBtw)}</span>
          </span>
        ) : (
          <Leeg>nog geen inkoop</Leeg>
        ),
    },
    { k: "marge", label: "Marge", rechts: true, waarde: (r) => r.koppel.marge, cel: (r) => <MargeCel k={r.koppel} /> },
    {
      k: "status",
      label: "Status",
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
          {r.pdfHref ? (
            <a href={r.pdfHref} target="_blank" rel="noreferrer" title="Factuur als PDF" className={ICOON}>
              <FileText />
            </a>
          ) : (
            <span />
          )}
          {r.detailHref ? (
            <Link href={r.detailHref} title="Factuur openen" className={ICOON}>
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
    <Lijst<VerkoopRegel, VerkoopWeergave>
      titel="Verkoop"
      uitleg="Onze facturen aan de klant, met de factuur van de freelancer ertegenover. Klik op een rij voor de marge."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={VERKOOP_WEERGAVEN}
      inWeergave={(r, w) => inVerkoopWeergave(r, w, now)}
      zoekPlaatshouder="Zoek klant, persoon of nummer…"
      zoekVelden={(r) => [r.klantNaam, r.persoonNaam, r.nummer, r.periodeLabel, r.koppel.tegen?.nummer]}
      standaardSort={{ k: "exclBtw", op: false }}
      dossierHref={(r) => r.detailHref}
      leegTekst="Geen verkoopfacturen in deze weergave"
      voet={echt ? "dubbelklik op een rij opent de factuur" : "Testmodus: de knoppen doen niets"}
      paneel={(r) => paneelInhoud(r, now)}
    />
  );
}

/** Inkoop links, verkoop rechts — dezelfde periode, naast elkaar. */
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

function paneelInhoud(r: VerkoopRegel, nu: Date): PaneelInhoud {
  const st = verkoopLijstStatus(r, nu);
  return {
    titel: r.klantNaam,
    sub: [r.persoonNaam, r.periodeLabel].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.klantNaam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {r.pdfHref ? (
          <a href={r.pdfHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> PDF
          </a>
        ) : (
          <span aria-disabled="true" title="In Testmodus is er geen PDF" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>
            <FileText className="h-4 w-4" /> PDF
          </span>
        )}
        {r.inkoopHref ? (
          <Link href={r.inkoopHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Wallet className="h-4 w-4" /> Inkoop
          </Link>
        ) : (
          <span aria-disabled="true" title="Er is nog geen inkoopfactuur voor deze periode" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>
            <Wallet className="h-4 w-4" /> Inkoop
          </span>
        )}
        {r.detailHref && (
          <Link href={r.detailHref} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            Open factuur <ArrowRight className="h-4 w-4" />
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
            <Kant
              titel="Zijn factuur"
              nummer={r.koppel.tegen?.nummer ?? null}
              uren={r.koppel.tegen?.urenFactuur ?? null}
              tarief={r.koppel.tegen?.tariefFactuur ?? null}
              bedrag={r.koppel.tegen?.exclBtw ?? null}
              periode={r.koppel.tegen?.periodeLabel ?? null}
            />
            <Kant titel="Onze factuur" nummer={r.nummer} uren={r.uren} tarief={r.tarief} bedrag={r.exclBtw} periode={r.periodeLabel} sterk />
          </div>
          <p className="mt-2 flex items-center justify-between rounded-[10px] bg-ink-50 px-3.5 py-2 text-[13px]">
            <span className="font-semibold text-ink-700">Marge deze periode</span>
            <span className="font-bold tabular-nums">
              {r.koppel.marge === null ? (
                <Leeg>{r.koppel.tegen ? "verzamelfactuur — niet per week te splitsen" : "nog geen inkoopfactuur"}</Leeg>
              ) : (
                <span className={r.koppel.marge > 0 ? "text-emerald-700" : "text-red-700"}>{formatCurrency(r.koppel.marge)}</span>
              )}
            </span>
          </p>
        </div>

        {/* Dezelfde urenstaten als bij de inkoopfactuur, nu van de weken die ONZE
            regels beslaan: zo is inkoop ↔ timesheets ↔ verkoop één keten. Het
            bedrag vergelijken we hier niet — onze verkoopprijs hoort niet gelijk
            te zijn aan wat die week ons kost. */}
        <TimesheetsBlok koppeling={r.timesheets} factuur={{ urenFactuur: r.uren }} />

        <div>
          <p className={RAILKOP}>Factuur</p>
          <Eigenschap icoon={<Hash />} label="Nummer">{r.nummer}</Eigenschap>
          <Eigenschap icoon={<Receipt />} label="Incl. btw">{formatCurrency(r.bedrag)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Factuurdatum">{formatDate(r.datum)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Vervalt">{formatDate(r.dueDate)}</Eigenschap>
          <Eigenschap icoon={<FileText />} label="Status">
            <Pil toon={st.toon}>{st.label}</Pil>
          </Eigenschap>
        </div>
      </>
    ),
  };
}
