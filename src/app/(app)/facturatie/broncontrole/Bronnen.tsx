"use client";

import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { vergelijk, type Brondata } from "@/lib/factuur-broncontrole";
import { formatCurrency } from "@/lib/utils";
import { matchtZoek } from "@/components/ui/tabel-zoek";

const bedrag = (v: number | null) => v === null ? "" : formatCurrency(v / 100);

export default function Bronnen({ data: { register, pdfs } }: { data: Brondata }) {
  const [zoek, setZoek] = useState("");
  const [verkoop, setVerkoop] = useState(true);
  const [afwijking, setAfwijking] = useState(false);
  const kop = verkoop ? ["Verkoopnr.", "Controle", "Klant in register", "Naam / leverancier", "Pdf excl.", "Uurprijzen¹", "Bronbestand"] :
    ["Rij", "Naam / leverancier", "Klant", "Inkoopnr.", "Inkoop excl.", "Ontvangen", "Verkoopnr.", "Verkoop excl.", "Verzonden", "Mogelijke inkoopbron"];
  const rijen = verkoop ? pdfs.map(p => {
    const regels = register.filter(r => p.nummer && r.verkoop === p.nummer);
    const unieke = (veld: "klant" | "naam") => [...new Set(regels.map(r => r[veld]).filter(Boolean))].join(", ");
    return [p.nummer, vergelijk(p, pdfs, register), unieke("klant"), unieke("naam"), bedrag(p.netto), p.prijzen.map(bedrag).join(" / "), `${p.kwartaal} / ${p.bestand}`];
  }) : register.map(r => [String(r.rij), r.naam, r.klant, r.inkoop, bedrag(r.kost), r.ontvangen, r.verkoop, bedrag(r.omzet), r.verzonden, r.kandidaten.join(" / ")]);
  const zichtbaar = rijen.filter(r => (!verkoop || !afwijking || r[1] !== "Bedrag klopt") && matchtZoek(zoek, ...r));
  return <section className="space-y-3" data-broncontrole="2026">
    <div className="flex flex-wrap items-center gap-3">
      {[true, false].map(v => <button key={String(v)} aria-pressed={v === verkoop} onClick={() => setVerkoop(v)} className={buttonVariants({ variant: v === verkoop ? "primary" : "outline" })}>{v ? `Verkoop-pdf’s (${pdfs.length})` : `Register (${register.length})`}</button>)}
      <input type="search" value={zoek} onChange={e => setZoek(e.target.value)} aria-label="Zoek in bronregels" placeholder="Naam, klant of nummer" className="rounded-lg border px-3 py-2 text-sm" />
      {verkoop && <label className="text-sm"><input type="checkbox" checked={afwijking} onChange={e => setAfwijking(e.target.checked)} /> Alleen te controleren</label>}
      <span aria-live="polite">{zichtbaar.length} resultaten</span>
    </div>
    <p className="text-sm text-ink-600">{verkoop ? "Bedrag klopt = één pdf met hetzelfde subtotaal als de registerregels samen. ¹ Ook toeslagen mogelijk. Geen bewijs van betaling of actueel tarief." : "Inkoopbron op basis van nummer en bedrag. Controleer leverancier en werkweek. Een leverancier is niet altijd de werknemer."}</p>
    <div className="max-h-[65vh] overflow-auto rounded-lg border">
      <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-white"><tr>{kop.map(k => <th scope="col" className="whitespace-nowrap p-3" key={k}>{k}</th>)}</tr></thead>
        <tbody>{zichtbaar.map(r => <tr key={verkoop ? r[6] : r[0]} className="border-t hover:bg-ink-50">{r.map((v,i) => <td key={kop[i]} className="max-w-sm break-words p-3 align-top">{v || "—"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </section>;
}
