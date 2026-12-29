"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil } from "@/components/ui/lijst";
import { Leeg, Lijst, type Kolom } from "@/components/ui/lijst-shell";
import { AFSPRAAK_WEERGAVEN, afspraakMarge, inAfspraakWeergave, type AfspraakPersoon, type AfspraakWeergave } from "@/lib/afspraken-overzicht";
import { cn, formatCurrency } from "@/lib/utils";
import { Schakelaar } from "./Schakelaar";

export type AfspraakRegel = AfspraakPersoon & { href: string };

const eenheid = (r: AfspraakPersoon) => (r.rateUnit === "DAY" ? "/dag" : "/u");
const bedrag = (n: number) => (n > 0 ? formatCurrency(n) : <Leeg />);

const kolommen = (echt: boolean, vandaag: string): Kolom<AfspraakRegel>[] => [
  {
    k: "naam",
    label: "Persoon en klant",
    oplopend: true,
    waarde: (r) => r.naam,
    cel: (r) => (
      <div className="flex items-center gap-2.5">
        <Initiaal naam={r.naam} />
        <div className="min-w-0">
          <div className="truncate font-semibold text-ink-900">{r.naam}</div>
          <div className="truncate text-[12px] font-medium text-ink-500">{r.klantNaam ?? "geen klant gekoppeld"}</div>
        </div>
      </div>
    ),
  },
  {
    k: "aan",
    label: "In facturatie",
    waarde: (r) => (r.aan ? 1 : 0),
    cel: (r) => <Schakelaar id={r.id} naam={r.naam} startDate={r.startDate} endDate={r.endDate} vandaag={vandaag} echt={echt} />,
  },
  { k: "inkoop", label: "Wij betalen", rechts: true, waarde: (r) => r.costRate, cel: (r) => (r.soort === "eigen" ? <span className="text-ink-500">in dienst</span> : bedrag(r.costRate)) },
  { k: "verkoop", label: "Klant betaalt", rechts: true, waarde: (r) => r.chargeRate, cel: (r) => bedrag(r.chargeRate) },
  {
    k: "marge",
    label: "Marge",
    rechts: true,
    waarde: (r) => afspraakMarge(r),
    cel: (r) => {
      if (r.soort === "eigen" || !(r.costRate > 0) || !(r.chargeRate > 0)) return <Leeg />;
      const m = afspraakMarge(r);
      return (
        <span className={cn("font-semibold", m < 0 ? "text-red-700" : "text-ink-900")}>
          {formatCurrency(m)}
          <span className="font-normal text-ink-500">{eenheid(r)}</span>
        </span>
      );
    },
  },
  { k: "extra", label: "Ook afgesproken", klasse: "hidden xl:table-cell", oplopend: true, waarde: (r) => r.extra, cel: (r) => <span className="text-ink-700">{r.extra || <Leeg />}</span> },
  { k: "termijn", label: "Wij betalen na", klasse: "hidden lg:table-cell", rechts: true, waarde: (r) => r.betaaltermijn, cel: (r) => (r.betaaltermijn === null ? <Leeg /> : `${r.betaaltermijn} dagen`) },
  { k: "ritme", label: "Factuur aan klant", klasse: "hidden lg:table-cell", oplopend: true, waarde: (r) => r.ritme, cel: (r) => <span className="text-ink-700">{r.ritme || <Leeg />}</span> },
  {
    k: "stand",
    label: "Stand",
    waarde: (r) => r.blokkeert.length * 100 + r.letOp.length,
    cel: (r) => {
      const mist = r.blokkeert.length > 0 ? r.blokkeert : r.letOp;
      if (mist.length === 0) return <Pil toon="groen">Compleet</Pil>;
      return (
        <span title={mist.join(", ")}>
          <Pil toon={r.blokkeert.length > 0 ? "rood" : "amber"}>{mist.length === 1 ? mist[0] : `${mist[0]} en nog ${mist.length - 1}`}</Pil>
        </span>
      );
    },
  },
  {
    k: "acties",
    label: "",
    rechts: true,
    cel: (r) => (
      <Link href={r.href} onClick={(e) => e.stopPropagation()} className={buttonVariants({ variant: "outline", size: "sm", className: "w-24 justify-center" })} aria-label={`Afspraken van ${r.naam} openen`}>
        {r.blokkeert.length > 0 ? "Invullen" : "Openen"} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    ),
  },
];

export function AfsprakenTable({ rijen, echt, vandaag, acties, balk }: { rijen: AfspraakRegel[]; echt: boolean; vandaag: string; acties: React.ReactNode; balk: React.ReactNode }) {
  return (
    <Lijst<AfspraakRegel, AfspraakWeergave>
      titel="Afspraken"
      uitleg="Tarieven en gegevens per persoon. Hier rekent de hele facturatie mee; rood moet eerst opgelost worden."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen(echt, vandaag)}
      weergaven={AFSPRAAK_WEERGAVEN}
      inWeergave={inAfspraakWeergave}
      zoekPlaatshouder="Zoek persoon, klant of functie…"
      zoekVelden={(r) => [r.naam, r.klantNaam, r.functie]}
      standaardSort={{ k: "stand", op: false }}
      dossierHref={(r) => r.href}
      leegTekst="Geen personen in deze weergave"
    />
  );
}
