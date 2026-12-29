import Link from "next/link";
import { Upload } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SEGMENT_GROEP, buttonVariants, segmentVariants } from "@/components/ui/button";
import { resolveWeek, verwerkDag } from "@/lib/facturatie-week";
import { inWeekFilter, leesWeekFilter } from "@/lib/week-filter";
import { CEL, TOON, isOpen, standaardWeken, type CelStatus } from "@/lib/weekmatrix";
import { cn } from "@/lib/utils";
import { bronHref } from "./TestBron";
import { UploadPaneel } from "./UploadPaneel";
import { Werkweek, weekNaam } from "./Werkweek";
import { weekMatrix, type MatrixRij } from "./weken-data";

const KLEUR: Record<CelStatus, string> = {
  klaar: "bg-emerald-50 text-emerald-700",
  factureren: "bg-ink-900 text-white",
  nakijken: "bg-brand-100 text-brand-800",
  timesheet: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-300",
  factuur: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-300",
  mist: "bg-white text-red-700 ring-1 ring-inset ring-red-200",
  vrij: "bg-ink-100 text-ink-500",
  loopt: "text-ink-400",
  nvt: "",
};

/** De volgende stap van een persoon: zijn oudste open week. */
function volgende(r: MatrixRij, kolommen: string[]) {
  const w = kolommen.find((k) => isOpen(r.cellen[k]));
  if (!w) return null;
  const nr = `wk ${Number(w.slice(-2))}`;
  const dossier = `/facturatie/${r.placementId}/${w}`;
  switch (r.cellen[w]) {
    case "factureren": return { label: "Factureren", href: `/facturatie/verkoop/personen/${r.consultantId}` };
    case "nakijken": return { label: `Nakijken ${nr}`, href: dossier };
    default: return { label: `Aanvullen ${nr}`, href: dossier };
  }
}

/** Facturatie › Weekverwerker: iedereen × elke week, tot een week verwerkt of "niet gewerkt" is. */
export async function Weekverwerker({ sp, nu }: { sp: Record<string, string | undefined>; nu: Date }) {
  const { weken, rijen } = await weekMatrix(nu);
  const filter = leesWeekFilter({ week: sp.van, tot: sp.tot, klant: sp.klant, persoon: sp.persoon });
  const toon = TOON.find((t) => t.id === sp.toon) ?? TOON[0];
  const kolommen = filter.week ? weken.filter((w) => w >= filter.week! && w <= filter.tot!) : standaardWeken(weken, rijen);

  const filterRijen = rijen.map((r) => ({ klant: r.klant, persoon: r.persoon, weken: weken.filter((w) => r.cellen[w] !== "nvt") }));
  // Alleen mensen die in de getoonde weken een plaatsing hadden.
  const basis = rijen.filter((r) => inWeekFilter({ ...r, weken }, { klant: filter.klant, persoon: filter.persoon }) && kolommen.some((w) => r.cellen[w] !== "nvt"));
  const tel = (t: (typeof TOON)[number]) =>
    t.id === "alles"
      ? basis.length
      : basis.reduce((s, r) => s + kolommen.filter((w) => (t.cellen as readonly CelStatus[]).includes(r.cellen[w])).length, 0);
  const zichtbaar = toon.id === "alles" ? basis : basis.filter((r) => kolommen.some((w) => (toon.cellen as readonly CelStatus[]).includes(r.cellen[w])));
  const klanten = [...new Set(zichtbaar.map((r) => r.klant))].sort((a, b) => (a ?? "").localeCompare(b ?? "", "nl"));

  const url = (extra: Record<string, string | undefined>) =>
    bronHref("/facturatie", false, { bron: sp.bron, van: filter.week, tot: filter.tot !== filter.week ? filter.tot : undefined, klant: filter.klant, persoon: filter.persoon, toon: toon.id === "alles" ? undefined : toon.id, ...extra });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Weekverwerker"
        description="Elke persoon, elke week. Een week blijft open tot hij verwerkt is of op “niet gewerkt” staat."
        actions={
          <Link href={url({ upload: sp.upload === "1" ? undefined : "1" })} scroll={false} className={buttonVariants({ size: "sm" })}>
            <Upload className="h-3.5 w-3.5" /> Uploaden
          </Link>
        }
      />
      {sp.upload === "1" && <UploadPaneel week={resolveWeek(null, verwerkDag(nu)).key} />}

      <div className="overflow-hidden rounded-lg border border-ink-200 bg-white">
        <Werkweek basis="/facturatie" weekParam="van" filter={filter} extra={{ bron: sp.bron, toon: toon.id === "alles" ? undefined : toon.id }} rijen={filterRijen} nu={nu} />
        <div className="border-b border-ink-200 px-4 py-2.5">
          <div className={cn(SEGMENT_GROEP, "flex-wrap")}>
            {TOON.map((t) => (
              <Link key={t.id} href={url({ toon: t.id === "alles" ? undefined : t.id })} scroll={false} aria-current={t.id === toon.id ? "true" : undefined} className={segmentVariants(t.id === toon.id)}>
                {t.label} <span className="tabular-nums opacity-60">{tel(t)}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr className="text-[12px] text-ink-500">
                <th className="sticky left-0 z-[1] border-b border-ink-200 bg-white px-4 py-2 text-left font-semibold">Persoon</th>
                {kolommen.map((w) => (
                  <th key={w} className="border-b border-ink-200 px-1 py-2 text-center font-semibold whitespace-nowrap">
                    <Link href={bronHref("/facturatie", false, { bron: sp.bron, week: w })} title={`${weekNaam(w)} openen`} className="rounded px-1 hover:text-ink-900 hover:underline">
                      wk {Number(w.slice(-2))}
                    </Link>
                  </th>
                ))}
                <th className="border-b border-ink-200 px-4 py-2 text-right font-semibold whitespace-nowrap">Volgende stap</th>
              </tr>
            </thead>
            {klanten.map((k) => (
              <tbody key={k ?? "-"}>
                <tr>
                  <th colSpan={kolommen.length + 2} scope="rowgroup" className="border-b border-ink-100 bg-ink-50 px-4 py-1.5 text-left text-[12px] font-semibold text-ink-500">
                    <span className="sticky left-4">{k ?? "Nog geen klant gekoppeld"}</span>
                  </th>
                </tr>
                {zichtbaar.filter((r) => r.klant === k).map((r) => {
                  const stap = volgende(r, kolommen);
                  return (
                    <tr key={r.placementId}>
                      <th scope="row" className="sticky left-0 z-[1] border-b border-ink-100 bg-white max-w-36 px-4 py-1.5 text-left font-semibold text-ink-900 sm:max-w-none sm:whitespace-nowrap">
                        {r.persoon}
                        {r.uit && <span className="block text-[12px] font-medium text-ink-500">uit · {r.uit}</span>}
                        {r.onvolledig && (
                          <Link href={`/facturatie/afspraken/${r.placementId}`} className="block text-[12px] font-medium text-red-700 hover:underline">afspraak invullen</Link>
                        )}
                      </th>
                      {kolommen.map((w) => {
                        const c = r.cellen[w];
                        const tekst = `${r.persoon}, week ${Number(w.slice(-2))}: ${CEL[c].uitleg}`;
                        return (
                          <td key={w} className="border-b border-ink-100 px-1 py-1.5 text-center">
                            {c !== "nvt" && (
                              <Link href={`/facturatie/${r.placementId}/${w}`} title={tekst} aria-label={tekst} className={cn("grid h-8 min-w-20 place-items-center rounded-md px-1.5 text-[11.5px] font-semibold whitespace-nowrap hover:ring-2 hover:ring-ink-900 hover:ring-inset", KLEUR[c])}>
                                {CEL[c].kort}
                              </Link>
                            )}
                          </td>
                        );
                      })}
                      <td className="border-b border-ink-100 px-4 py-1.5 text-right">
                        {stap ? (
                          <Link href={stap.href} className={buttonVariants({ variant: "outline", size: "sm", className: "w-36 justify-center" })}>{stap.label}</Link>
                        ) : (
                          <span className="text-ink-400">bij</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          {zichtbaar.length === 0 && <p className="px-4 py-10 text-center text-ink-500">Niets gevonden met deze filters.</p>}
        </div>
      </div>
    </div>
  );
}
