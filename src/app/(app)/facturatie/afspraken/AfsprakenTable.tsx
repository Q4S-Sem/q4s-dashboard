"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarCheck, Clock, Coins, Handshake } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { Leeg, Lijst, PaneelActies, PaneelBody, PaneelKop, RAILKOP, type Kolom } from "@/components/ui/lijst-shell";
import {
  AFSPRAAK_WEERGAVEN,
  afspraakMarge,
  inAfspraakWeergave,
  SOORT_LABEL,
  type AfspraakPersoon,
  type AfspraakWeergave,
} from "@/lib/afspraken-overzicht";
import { cn, formatCurrency } from "@/lib/utils";

// ---------------------------------------------------------------------------
// AFSPRAKEN · PERSONEN (/facturatie/afspraken) — eerst wie, dan de afspraken.
// Per persoon het tarief, de betaaltermijn, het inleverritme en het signaal
// "afspraak onvolledig". Klik = het dossier met álle afspraken.
// ---------------------------------------------------------------------------

export type AfspraakRegel = AfspraakPersoon & {
  /** Het afsprakendossier; in Testmodus met `?bron=` eraan. */
  href: string;
};

const eenheid = (r: AfspraakPersoon) => (r.rateUnit === "DAY" ? "/dag" : "/u");

export function AfsprakenTable({
  rijen,
  echt,
  acties,
  balk,
}: {
  rijen: AfspraakRegel[];
  echt: boolean;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  const kolommen: Kolom<AfspraakRegel>[] = [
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
      k: "functie",
      label: "Functie",
      klasse: "hidden xl:table-cell",
      oplopend: true,
      waarde: (r) => r.functie,
      cel: (r) => <span className="text-ink-700">{r.functie}</span>,
    },
    {
      k: "soort",
      label: "Soort",
      oplopend: true,
      waarde: (r) => SOORT_LABEL[r.soort],
      cel: (r) => <span className="text-ink-700">{SOORT_LABEL[r.soort]}</span>,
    },
    {
      k: "tarief",
      label: "Inkoop → verkoop",
      rechts: true,
      waarde: (r) => r.chargeRate,
      cel: (r) => (
        <span className="tabular-nums">
          {r.costRate > 0 ? formatCurrency(r.costRate) : <Leeg />} <span className="text-ink-300">→</span>{" "}
          {r.chargeRate > 0 ? <span className="font-medium text-ink-900">{formatCurrency(r.chargeRate)}</span> : <Leeg />}
        </span>
      ),
    },
    {
      k: "marge",
      label: "Marge",
      rechts: true,
      waarde: (r) => afspraakMarge(r),
      cel: (r) => {
        if (!(r.costRate > 0) || !(r.chargeRate > 0)) return <Leeg />;
        const m = afspraakMarge(r);
        return (
          <span className={cn("font-semibold tabular-nums", m > 0 ? "text-emerald-700" : "text-red-700")}>
            {formatCurrency(m)}
            <span className="font-normal text-ink-400">{eenheid(r)}</span>
          </span>
        );
      },
    },
    {
      k: "betaaltermijn",
      label: "Betaaltermijn",
      klasse: "hidden lg:table-cell",
      rechts: true,
      waarde: (r) => r.betaaltermijn,
      cel: (r) => (r.betaaltermijn ? <span className="tabular-nums text-ink-700">{r.betaaltermijn} dagen</span> : <Leeg />),
    },
    {
      k: "ritme",
      label: "Inleveren",
      klasse: "hidden md:table-cell",
      oplopend: true,
      waarde: (r) => r.inleverritme,
      cel: (r) => <span className="text-ink-700">{r.inleverritme}</span>,
    },
    {
      k: "signaal",
      label: "Afspraak",
      cel: (r) =>
        r.ontbreekt.length === 0 ? (
          <Pil toon="groen">Compleet</Pil>
        ) : (
          <Pil toon="rood">{r.ontbreekt.length === 1 ? `${r.ontbreekt[0]} mist` : `${r.ontbreekt.length} dingen missen`}</Pil>
        ),
    },
    {
      k: "acties",
      label: "",
      rechts: true,
      cel: (r) => (
        // Vaste cel: altijd precies één actie, dus altijd op dezelfde plek.
        <span onClick={(e) => e.stopPropagation()}>
          <Link href={r.href} title="Afspraken openen" className={ICOON}>
            <ArrowRight />
          </Link>
        </span>
      ),
    },
  ];

  return (
    <Lijst<AfspraakRegel, AfspraakWeergave>
      titel="Afspraken"
      uitleg="Per persoon alles wat er met hem is afgesproken. Klik op een rij voor het snel-paneel, dubbelklik voor alle afspraken."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={AFSPRAAK_WEERGAVEN}
      inWeergave={inAfspraakWeergave}
      zoekPlaatshouder="Zoek persoon, klant of functie…"
      zoekVelden={(r) => [r.naam, r.klantNaam, r.functie, SOORT_LABEL[r.soort]]}
      standaardSort={{ k: "naam", op: true }}
      dossierHref={(r) => r.href}
      leegTekst="Geen personen in deze weergave"
      voet={echt ? "dubbelklik op een rij opent alle afspraken" : "Testmodus: voorbeeldafspraken"}
      paneel={(r) => <Paneel r={r} />}
    />
  );
}

const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function Paneel({ r }: { r: AfspraakRegel }) {
  const m = afspraakMarge(r);
  return (
    <>
      <PaneelKop
        vierkant={<Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />}
        titel={r.naam}
        sub={[r.functie, r.klantNaam].filter(Boolean).join(" · ")}
      />
      <PaneelActies>
        <Link href={r.href} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Alle afspraken <ArrowRight className="h-4 w-4" />
        </Link>
      </PaneelActies>
      <PaneelBody>
        {r.ontbreekt.length > 0 && (
          <p className="flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Deze afspraak is nog niet rond: <strong className="font-semibold">{r.ontbreekt.join(", ")}</strong> ontbreekt nog.
            </span>
          </p>
        )}
        <div>
          <p className={RAILKOP}>Het geld</p>
          <div className="grid grid-cols-3 rounded-[10px] border border-ink-200">
            {[
              ["Inkoop", r.costRate > 0 ? formatCurrency(r.costRate) : "—"],
              ["Verkoop", r.chargeRate > 0 ? formatCurrency(r.chargeRate) : "—"],
              ["Marge", r.costRate > 0 && r.chargeRate > 0 ? formatCurrency(m) : "—"],
            ].map(([l, v], i) => (
              <div key={l} className={cn("min-w-0 px-3.5 py-3", i > 0 && "border-l border-ink-200")}>
                <div className="text-[12px] font-semibold text-ink-500">{l}</div>
                <div className={cn("mt-1 truncate text-[17px] font-bold tracking-[-0.02em] tabular-nums", v === "—" ? "text-ink-300" : "text-ink-900")}>
                  {v}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-ink-400">Bedragen {r.rateUnit === "DAY" ? "per dag" : "per uur"}, exclusief btw.</p>
        </div>
        <div>
          <p className={RAILKOP}>Kern van de afspraak</p>
          <Eigenschap icoon={<Handshake />} label="Soort">{SOORT_LABEL[r.soort]}</Eigenschap>
          <Eigenschap icoon={<Coins />} label="Eenheid">{r.rateUnit === "DAY" ? "Dagtarief" : "Uurtarief"}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Betaaltermijn">{r.betaaltermijn ? `${r.betaaltermijn} dagen` : null}</Eigenschap>
          <Eigenschap icoon={<CalendarCheck />} label="Inleveren">{r.inleverritme}</Eigenschap>
        </div>
      </PaneelBody>
    </>
  );
}
