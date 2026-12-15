"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RECRUITER_BONUS_PCTS } from "@/lib/domain";
import { ChevronDown, ChevronRight, Search, Plus, Pencil, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatCurrency } from "@/lib/utils";
import { zoekPlaatsingen, tariefCent, raming, type RecruiterRij } from "@/lib/recruiter-uren";

const stappen = {goedgekeurd:"Goedgekeurd",verzonden:"Klant gefactureerd",betaald:"Klant betaald"};
type Stap = keyof typeof stappen;
const getal = new Intl.NumberFormat("nl-NL",{maximumFractionDigits:2});
const uur = (n:number) => `${getal.format(n)} u`;
const bedrag = (n:number|null) => n == null ? "—" : formatCurrency(n/100);

const perUur = new Intl.NumberFormat("nl-NL", {style:"currency", currency:"EUR", maximumFractionDigits:4});
function uurprijs(cent:number|null, pct:number|null) {
  return cent == null || pct == null ? "—" : `${perUur.format(cent * pct / 10000)} / uur`;
}

export function VrijePlaatsingen({recruiterId,naam,opties}:{recruiterId:string;naam:string;opties:Pick<RecruiterRij,"id"|"naam"|"klant"|"functie"|"start">[]}) {
  const [id,kies] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [zoek,filter] = useState("");
  const selectie = opties.find(o=>o.id===id);
  const resultaten = selectie ? [selectie] : zoekPlaatsingen(opties,zoek);
  function toonLijst() {
    kies("");
    requestAnimationFrame(()=>input.current?.focus());
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={()=>{dialog.current?.showModal();input.current?.focus();}}
      className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-ink-800">
      <Plus size={16}/> Plaatsing koppelen
    </button>
    <dialog ref={dialog} onClose={()=>{kies("");filter("");}} aria-labelledby="koppelen-titel"
      className="m-auto max-h-[90dvh] w-[min(38rem,94vw)] rounded-2xl bg-white text-sm text-ink-900 shadow-xl backdrop:bg-black/35 open:flex open:flex-col">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div className="min-w-0"><h2 id="koppelen-titel" className="text-lg font-semibold">Plaatsing koppelen</h2>
          <p className="mt-1 break-words text-ink-600">Recruiter: {naam}</p></div>
        <button type="button" aria-label="Sluiten" className="rounded-xl p-2 hover:bg-ink-100" onClick={()=>dialog.current?.close()}><X size={18}/></button>
      </div>
      {!selectie && opties.length>0 && <div className="px-5">
        <label className="flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-3 py-3 focus-within:border-brand-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-100">
          <Search size={17} className="shrink-0 text-ink-500"/>
          <input ref={input} type="search" value={zoek} onChange={ev=>filter(ev.target.value)} autoComplete="off"
            className="min-w-0 flex-1 bg-transparent outline-none" aria-label="Zoek vrije plaatsing" placeholder="Naam, klant, functie of startdatum"/>
        </label>
        <p role="status" className="py-3 text-xs font-medium text-ink-600">{zoek.trim() ? `${resultaten.length} van ${opties.length}` : opties.length} {opties.length===1 ? "vrije plaatsing" : "vrije plaatsingen"}</p>
      </div>}
      <div className="max-h-[50dvh] shrink-0 overflow-y-auto overscroll-contain border-t border-ink-100 px-2 py-1 sm:px-3">
        {resultaten.map(o=><button type="button" key={o.id} onClick={()=>{
          if (selectie) return toonLijst();
          kies(o.id);
          requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>("[aria-pressed]")?.focus());
        }} className="group flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500">
          <Avatar name={o.naam} size="md"/>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3"><strong className="font-semibold">{o.naam}</strong><span className="text-xs tabular-nums text-ink-500">{o.start}</span></span>
            <span className="mt-1 block text-xs leading-relaxed text-ink-600">{o.klant} · {o.functie}</span>
          </span>
          {selectie ? <span className="text-xs font-medium underline">Wijzig</span> : <ChevronRight className="shrink-0 text-ink-400 group-hover:text-ink-900" size={16}/>}
        </button>)}
        {!resultaten.length && <div className="p-6 text-center text-ink-600">{opties.length ? <>Geen plaatsing gevonden.<button type="button" className="mx-auto mt-2 block font-medium text-ink-900 underline" onClick={()=>{filter("");toonLijst();}}>Zoekopdracht wissen</button></> : "Geen vrije plaatsingen in deze periode."}</div>}
      </div>
      {selectie && <div className="border-t border-ink-100 p-5"><Aandeel key={id} rij={{id,aandeel:null}} recruiterId={recruiterId} koppelen onSaved={()=>dialog.current?.close()}/></div>}
    </dialog>
  </>;
}
function Aandeel({rij,recruiterId,tarief="",koppelen=false,onSaved,annuleren}: {
  rij:Pick<RecruiterRij,"id"|"aandeel"> & {naam?:string};
  recruiterId:string; tarief?:string; koppelen?:boolean; onSaved:(waarde:string)=>void; annuleren?:()=>void;
}) {
  const [waarde,wijzig] = useState(tarief);
  const cent=tariefCent(waarde);
  const ongeldig=!!waarde && cent==null;
  const router = useRouter();
  const [keuze, kies] = useState(rij.aandeel);
  const [melding, meld] = useState("");
  const [bezig, start] = useTransition();
  function opslaan() {
    if (ongeldig || bezig) return;
    if (keuze===rij.aandeel) return onSaved(waarde);
    start(async () => {
      meld("");
      try {
        const res = await fetch("/api/recruiter-aandeel", {
          method:"POST", headers:{"Content-Type":"application/json"}, redirect:"error",
          body:JSON.stringify({id:rij.id, recruiterId, koppelen, vorig:rij.aandeel, aandeel:keuze}),
        });
        if (res.status !== 204) {
          meld(res.status === 409 ? "Plaatsing gewijzigd. Ververs eerst de pagina." : "Niet opgeslagen. Controleer je toegang.");
          return;
        }
        onSaved(waarde);
        router.refresh();
        meld("Aandeel opgeslagen.");
      } catch { meld("Geen bevestiging ontvangen. Ververs en controleer het aandeel."); }
    });
  }
  return <fieldset disabled={bezig} className="min-w-0 text-xs">
    <legend className="sr-only">{koppelen ? "Aandeel" : "Vergoeding bewerken"}</legend>
    {!koppelen && (
          <div className="min-w-0 space-y-2" data-no-persist>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1.5 font-semibold">Uurbedrag bij 100%
                <span className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-brand-200">€
                  <input aria-label={`Uurbedrag bij 100% voor ${rij.naam}`} inputMode="decimal" autoComplete="off" placeholder="0,00" value={waarde} aria-invalid={!!waarde && cent==null} onChange={ev=>wijzig(ev.target.value)} className="w-20 outline-none"/>
                </span>
              </label>
              <div className={SEGMENT_GROEP} role="group" aria-label="Veelgebruikte uurbedragen">{["1,00","1,50","2,00","2,50"].map(v=><button type="button" key={v} onClick={()=>wijzig(v)} aria-pressed={cent===tariefCent(v)} className={segmentVariants(cent===tariefCent(v))}>€ {v}</button>)}</div>
            </div>
            {waarde && cent==null ? <p role="alert" className="text-red-700">Niet bewaard. Gebruik maximaal vijf cijfers en twee decimalen, bijvoorbeeld 1,75.</p> : <p className="text-ink-600">Alleen in deze browser bewaard, voor alle periodes.</p>}
          </div>
    )}
    <p className="mb-2 font-semibold">Aandeel</p>
    <div className="flex flex-wrap items-center gap-3">
      <div className={SEGMENT_GROEP} role="group" aria-label="Aandeel">
        {RECRUITER_BONUS_PCTS.map(p => <button key={p} type="button" aria-pressed={keuze===p}
          className={segmentVariants(keuze===p)}
          onClick={()=>{kies(p);meld("");}}>{p}%</button>)}
      </div>
      {!koppelen && <strong className="text-sm">{uurprijs(cent,keuze)}</strong>}
      {annuleren && <button type="button" className={buttonVariants({variant:"outline"})} onClick={annuleren}>Annuleren</button>}
      <button type="button" disabled={ongeldig || (keuze===rij.aandeel && waarde===tarief)} onClick={opslaan}
        className={buttonVariants()}>{bezig ? "Opslaan…" : koppelen ? "Koppelen en opslaan" : "Opslaan"}</button>
      <span role="status">{melding}</span>
    </div>
    <p className="mt-2 text-ink-600">Het percentage geldt ook voor eerdere maanden.</p>
  </fieldset>;
}

export function Plaatsingen({ rows, maand, beheerId }: { rows: RecruiterRij[]; maand:string; beheerId:string }) {
  const [bewerkt,bewerk] = useState<string|null>(null);
  const [basis,kies] = useState<Stap>("goedgekeurd");
  const [zoek,filter] = useState("");
  const [tarieven,setTarieven] = useState<Record<string,string>>({});
  const [fout,setFout] = useState(false);
  const prefix = `q4s:uurbedrag:${beheerId}:`;
  useEffect(()=>{
    try {
      setTarieven(Object.fromEntries(rows.map(r=>[r.id,localStorage.getItem(prefix+r.id) ?? ""])));
    } catch { setFout(true); }
  },[prefix,rows]);
  function wijzig(id:string, waarde:string) {
    if (waarde && tariefCent(waarde)==null) return;
    try {
      if (waarde) localStorage.setItem(prefix+id,waarde);
      else localStorage.removeItem(prefix+id);
      setTarieven(v=>({...v,[id]:waarde}));
      setFout(false);
    } catch { setFout(true); }
  }
  const cent = (r:RecruiterRij)=>tariefCent(tarieven[r.id] ?? "");
  const verdienste = (r:RecruiterRij)=>raming(r.uren[basis],r.aandeel,cent(r));
  const lijst = zoekPlaatsingen(rows,zoek);
  const som = (k:keyof RecruiterRij["uren"]) => lijst.reduce((n,r)=>n+r.uren[k],0);
  const ontbreekt = lijst.filter(r=>verdienste(r)==null).length;
  const totaal = lijst.reduce((n,r)=>n+(verdienste(r) ?? 0),0);
  if (!rows.length) return <div className="rounded-xl border border-ink-200 p-8 text-center">
    <h2 className="font-semibold">Geen gekoppelde plaatsingen in {maand}</h2>
    <p className="mt-2 text-sm text-ink-600">Kies een ander jaar of een andere periode, of bekijk de vrije plaatsingen.</p>
  </div>;
  return <section className="space-y-3 text-sm tabular-nums">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-semibold capitalize">{maand}</h2>
        <span className="text-ink-600">{lijst.length} {lijst.length===1 ? "plaatsing" : "plaatsingen"} · {uur(som(basis))}</span>
        <span className="text-ink-600">{ontbreekt ? "Deelraming" : "Raming"} <output className="ml-1 text-lg font-semibold text-ink-900">{bedrag(!lijst.length || ontbreekt===lijst.length ? null : totaal)}</output></span>
      </div>
      <label className="flex min-w-0 items-center gap-2 rounded-xl border border-ink-200 px-3 py-2 focus-within:ring-2 focus-within:ring-brand-200 max-sm:w-full">
        <Search size={16}/><input type="search" aria-label="Zoek plaatsing" placeholder="Naam, klant of functie" value={zoek} onChange={e=>{bewerk(null);filter(e.target.value);}} className="min-w-0 grow outline-none"/>
      </label>
    </div>
    {fout && <p role="alert" className="text-red-700">Browseropslag niet beschikbaar. Het uurbedrag is niet geladen of bewaard. Controleer het aandeel apart.</p>}
    <div className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-200">
      <div className="hidden grid-cols-[2fr_1.4fr_1fr_1fr_1fr_1rem] items-center gap-4 bg-ink-50 px-4 py-3 text-xs font-medium text-ink-600 lg:grid">
        <span>Medewerker</span><span>Opdrachtgever</span><span>Aandeel</span><span>{stappen[basis]}</span><span>Raming</span>
      </div>
      {lijst.map(r=>{
        const waarde=tarieven[r.id] ?? "";
        return <details name="plaatsing" key={r.id} className="group"
          onToggle={ev=>{if(!ev.currentTarget.open) bewerk(id=>id===r.id ? null : id);}}
          onKeyDown={ev=>{if(ev.key==="Escape" && bewerkt===r.id) bewerk(null);}}>
        <summary className="grid cursor-pointer list-none grid-cols-[1fr_1fr_1fr_1rem] items-center gap-3 p-4 hover:bg-ink-50 lg:grid-cols-[2fr_1.4fr_1fr_1fr_1fr_1rem] lg:gap-4">
          <span className="col-span-4 flex min-w-0 items-center gap-3 lg:col-span-1"><Avatar name={r.naam} size="md"/><span className="[overflow-wrap:anywhere]"><b>{r.naam}</b><small className="block text-ink-600">{r.zzp ? "ZZP" : "Medewerker"} · {r.functie}</small></span></span>
          <span className="col-span-4 [overflow-wrap:anywhere] lg:col-span-1">{r.klant}</span>
          <span><small className="block text-ink-600 lg:hidden">Aandeel</small>{r.aandeel==null ? "Niet ingesteld" : `${r.aandeel}%`}
            <small className="block text-ink-600">{cent(r)==null ? "Bedrag instellen" : uurprijs(cent(r),r.aandeel)}</small></span>
          <span><small className="block text-ink-600 lg:hidden">Uren</small>{uur(r.uren[basis])}</span>
          <strong><small className="block font-normal text-ink-600 lg:hidden">Raming</small>{bedrag(verdienste(r))}</strong>
          <ChevronDown size={16} className="group-open:rotate-180"/>
        </summary>
        <div className="bg-ink-50 p-4 text-xs sm:p-5">
          <p className="mb-3 font-medium">{r.start} – {r.einde || "geen einddatum"} · {r.actief ? "Actief" : "Niet actief"}</p>
          {bewerkt===r.id ? <Aandeel rij={r} recruiterId={beheerId} tarief={waarde}
            annuleren={()=>bewerk(null)} onSaved={v=>{if(v!==waarde) wijzig(r.id,v);bewerk(null);}}/>
          : <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <span>Uurbedrag bij 100% <b className="ml-1">{bedrag(cent(r))}</b></span>
              <span>Aandeel <b className="ml-1">{r.aandeel==null ? "—" : `${r.aandeel}%`}</b></span>
              <span>Verdienste <b className="ml-1">{uurprijs(cent(r),r.aandeel)}</b></span>
            </div>
            <button type="button" aria-label={`Bewerken voor ${r.naam}`} onClick={()=>bewerk(r.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2.5 font-semibold hover:bg-ink-100">
              <Pencil size={15}/> Bewerken
            </button>
          </div>}
          <details className="mt-4 border-t border-ink-200 pt-3"><summary className="mb-2 cursor-pointer font-medium">Uren per werkweek</summary>
          {r.weken.length ? <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-right [&_td]:p-2 [&_th]:p-2">
            <thead><tr><th>Werkweek</th><th>In controle</th><th>Goedgekeurd</th><th>Gefactureerd</th><th>Klant betaald</th></tr></thead>
            <tbody>{r.weken.map(w=><tr key={w.week} className="border-t border-ink-200"><td>{w.week}</td><td>{uur(w.uren.controle)}</td><td>{uur(w.uren.goedgekeurd)}</td><td>{uur(w.uren.verzonden)}</td><td>{uur(w.uren.betaald)}</td></tr>)}</tbody>
          </table></div> : "Nog geen uren geregistreerd in deze periode."}</details>
        </div>
      </details>})}
      {!lijst.length && <p className="p-5">Geen plaatsingen voor deze zoekopdracht.</p>}
    </div>
    {!!ontbreekt && <p className="text-xs text-ink-600">Niet meegerekend: {ontbreekt} zonder uurbedrag of aandeel.</p>}
    <details className="text-ink-600">
      <summary className="w-fit cursor-pointer py-2 text-sm font-medium">Uren en berekening · {stappen[basis]}</summary>
      <div className="flex flex-wrap items-center gap-4 py-3 text-xs sm:gap-8">
        {(["controle","goedgekeurd","verzonden","betaald"] as const).map(k=><div key={k}>{k==="controle" ? "Nog te controleren" : stappen[k]}<strong className="block text-base text-ink-900">{uur(som(k))}</strong></div>)}
        <label className="grid gap-1">Rekenen met
          <Select aria-label="Rekenen met" defaultValue={basis} onValueChange={v=>kies(v as Stap)}>
            {Object.entries(stappen).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </Select>
        </label>
      </div>
      <p className="text-xs">Raming per plaatsing: uren × uurbedrag × opgeslagen aandeel. Gefactureerde en betaalde uren vallen binnen de goedgekeurde uren.</p>
    </details>
  </section>;
}
