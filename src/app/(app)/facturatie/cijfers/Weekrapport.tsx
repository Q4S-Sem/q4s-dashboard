import Link from "next/link";
import { testInkoop, testVerkoop, testBonnetjes } from "@/lib/facturatie-testdata";
import { formatCurrency } from "@/lib/utils";
import { weekcijfers } from "@/lib/weekcijfers";
import { echteBonnetjes } from "../bon-data";
import { echteInkoopRijen, echteVerkoopRijen } from "../koppel-data";
import { weekNaam } from "../Werkweek";

import { bronHref } from "../TestBron";
import { weekSlotVanKey } from "@/lib/wizard-weeknav";

export async function Weekrapport({ echt, week }: { echt: boolean; week?: string }) {
  const now = new Date();
  const [inkoop, verkoop, bonnen] = echt
    ? await Promise.all([echteInkoopRijen(), echteVerkoopRijen(), echteBonnetjes()])
    : [testInkoop(now), testVerkoop(now), testBonnetjes(now)] as const;
  const weken = weekcijfers(inkoop, verkoop, bonnen);
  const beperkt = [inkoop, verkoop, bonnen].some(lijst => lijst.length >= 400);
  const selectie = week && (week === "onbekend" || weekSlotVanKey(week)?.key === week) ? week : null;
  const keys = selectie ? [selectie].filter(k => weken.has(k)) : [...weken.keys()].sort().reverse();
  return <section className="space-y-3 text-sm">
    {selectie && <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">{weekNaam(selectie)}</h2>
      <Link className="underline" href={bronHref("/facturatie/cijfers", echt, {tab:"weken"})}>Alle weken</Link>
    </div>}
    <p>Verzonden omzet − goedgekeurde inkoop − goedgekeurde bonnen, na aftrek van verrekenbare btw. Vóór overige bedrijfskosten. Klik op een bedrag voor de documenten.</p>
    {beperkt && <p role="alert">Onvolledig: maximaal 400 documenten per lijst. Geen weeksaldo beschikbaar.</p>}
    {weken.has("onbekend") && <p className="font-medium text-amber-800">Er zijn documenten zonder week. Controleer die vóór je de cijfers gebruikt.</p>}
    <div className="overflow-x-auto rounded-lg border border-ink-200">
      <table className="w-full whitespace-nowrap text-right text-[13px] tabular-nums [&_th]:p-3 [&_td]:p-3">
        <thead className="bg-ink-50"><tr><th className="text-left">Werkweek</th><th>Verkoop</th><th>Inkoop</th><th>Bonnetjes</th><th>Voorlopig saldo</th><th>Controle</th></tr></thead>
        <tbody>{keys.map(key => {
          const w = weken.get(key)!;
          return <tr key={key} className="border-t border-ink-200">
            <th scope="row" className="text-left">{key === "onbekend" ? weekNaam(key) :
              <Link className="underline underline-offset-4" href={bronHref("/facturatie", echt, {week:key})}>{weekNaam(key)}</Link>}</th>
            {(["verkoop","inkoop","bonnetjes"] as const).map(pad => <td key={pad}>
              <Link className="underline decoration-ink-300 underline-offset-4" href={`/facturatie/${pad}?week=${key}${echt ? "&bron=echt" : ""}`}>
                {formatCurrency(w[pad])}
              </Link>
            </td>)}
            <td className="font-semibold">{beperkt || w.saldo == null ? "—" : formatCurrency(w.saldo)}</td>
            <td className={w.open ? "text-amber-800" : "text-ink-500"}>{w.open ? <details open={!!selectie}>
              <summary className="cursor-pointer">{w.open} te controleren</summary>
              {w.acties.map((actie,i) => <Link key={i} href={bronHref(`/facturatie/${actie.pad}`, echt, {week:key})}
                className="mt-2 block whitespace-normal border-t border-ink-100 pt-2 text-left text-xs hover:underline">
                <strong className="capitalize">{actie.pad}</strong> · {actie.document}<br/>{actie.reden} →
              </Link>)}
            </details> : "Selectie verwerkt"}</td>
          </tr>;
        })}</tbody>
      </table>
      {!keys.length && <p className="p-4">Geen documenten gevonden.</p>}
    </div>
    <p className="text-xs text-ink-600">Concepten, afwijkende verdelingen en ontbrekende btw tellen niet mee. Eén factuur kan meerdere weken raken. Klik op de week om ook ontbrekende dossiers te controleren. Het saldo is geen nettowinst.</p>
  </section>;
}
