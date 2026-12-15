import Link from "next/link";
import type { WeekRow, LosseUpload } from "@/lib/facturatie-week";
import { weekcontrole } from "@/lib/weekcontrole";
import { formatCurrency } from "@/lib/utils";
import { bronHref } from "./TestBron";

export function Weekcontrole({ rows, week, echt, los, bonnen }: {
  rows: WeekRow[]; week: string; echt: boolean; los: LosseUpload[]; bonnen: number;
}) {
  const { open, afgerond, teFactureren, uren } = weekcontrole(rows);
  return <section className="rounded-lg border border-ink-200 bg-white text-sm">
    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div>
        <h2 className="font-semibold">Weekcontrole · {rows.length ? `${afgerond} van ${rows.length} dossiers verwerkt` : "geen dossiers gevonden"}</h2>
        <p className="mt-1 text-xs text-ink-600">Van goedgekeurde uren tot verzonden factuur. Betalingen staan apart.</p>
      </div>
      <div className="tabular-nums">
        <p className="text-xs text-ink-600">Nog te factureren · {uren} uur · raming excl. btw</p>
        <strong className="text-xl">{formatCurrency(teFactureren)}</strong>
      </div>
      <Link className="rounded-md border border-ink-200 px-3 py-2 font-medium hover:bg-ink-50" href={bronHref("/facturatie/cijfers", echt, {tab:"weken",week})}>Bekijk weekcijfers →</Link>
    </div>
    {open.length > 0 && <details className="group border-t border-ink-100">
      <summary className="cursor-pointer px-4 py-3 font-medium text-amber-900 hover:bg-amber-50">
        {open.length} {open.length === 1 ? "dossier vraagt" : "dossiers vragen"} aandacht · bekijk acties
      </summary>
      <ul className="divide-y divide-ink-100">
        {open.map(({r,actie,bedrag}) => <li key={r.key} className="grid items-center gap-2 px-4 py-3 md:grid-cols-[1fr_2fr_7rem_8rem]">
          <div><strong className="font-medium">{r.naam}</strong><p className="text-xs text-ink-600">{r.klantNaam || "Geen opdrachtgever"}</p></div>
          <div>{actie}{r.verkoopFactuurNummer && <p className="text-xs text-ink-600">Verkoop · {r.verkoopFactuurNummer}</p>}</div>
          <span className="tabular-nums md:text-right">{bedrag ? formatCurrency(bedrag) : r.uren != null ? `${r.uren} uur` : "—"}</span>
          {echt && r.href ? <Link className="font-medium underline underline-offset-4 md:text-right" href={r.href}>Open dossier</Link> :
            <span className="text-xs text-ink-500 md:text-right">{echt ? "Geen plaatsing" : "Testdossier"}</span>}
        </li>)}
      </ul>
    </details>}
    {!!los.length && <details className="border-t border-ink-100">
      <summary className="cursor-pointer px-4 py-3 font-medium text-amber-900">Niet gekoppeld: {los.length} · inclusief documenten zonder week</summary>
      {los.map(u => <a key={u.src} href={u.src} target="_blank" rel="noopener noreferrer" className="block border-t border-ink-100 px-4 py-3 [overflow-wrap:anywhere]">
        <span className="underline">{u.originalName}</span><p className="text-xs text-ink-600">{u.reden}</p>
      </a>)}
    </details>}
    {bonnen > 0 && <Link className="block border-t border-ink-100 px-4 py-3 font-medium text-amber-900" href={bronHref("/facturatie/bonnetjes", echt, {week})}>
      Nog door te belasten: {bonnen} {bonnen === 1 ? "bon" : "bonnen"} →
    </Link>}
  </section>;
}
