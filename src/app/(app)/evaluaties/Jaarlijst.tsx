"use client";
import Link from "next/link";
import {useState} from "react";
import {Search,ChevronRight} from "lucide-react";
import {buttonVariants,SEGMENT_GROEP,segmentVariants} from "@/components/ui/button";
import {ZOEK_ICOON,ZOEK_INPUT} from "@/components/ui/tabel-zoek";

type Rij={id:string;naam:string;klant:string;functie:string;periode:string;status:string;href:string};
export function Jaarlijst({rows,year,title,type,los}:{rows:Rij[];year:number;title:string;type:string;los:number}) {
  const [zoek,setZoek]=useState("");
  const [filter,kies]=useState("Alle");
  const klaar=rows.filter(r=>r.status==="Definitief").length;
  const lijst=rows.filter(r=>(filter==="Alle" || filter===r.status) && `${r.naam} ${r.klant} ${r.functie}`.toLowerCase().includes(zoek.trim().toLowerCase()));
  return <section className="space-y-5 px-4 py-6 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight">{title} · {year}</h1><p className="mt-1 text-sm text-ink-600">{type==="VCU" ? "De inlener beoordeelt de medewerker." : "De medewerker beoordeelt de inlener."} Eén regel per plaatsing in dit kalenderjaar.</p></div>
      <div className="flex flex-wrap gap-2 text-sm"><form data-no-persist className="flex rounded-xl border border-ink-200"><input aria-label="Kalenderjaar" name="year" type="number" required min={2000} max={2099} defaultValue={year} className="w-24 rounded-l-xl px-3"/><button className="rounded-r-xl bg-ink-100 px-3 py-2">Toon</button></form>
      <Link href={`/evaluaties/nieuw?type=${type}&year=${year}`} className={buttonVariants()}>+ Evaluatie</Link></div>
    </header>
    <div className="rounded-2xl border border-ink-200">
      <div className="flex flex-wrap items-center gap-4 border-b border-ink-100 p-4 text-sm">
        <div className="min-w-40 grow"><strong>{klaar} van {rows.length} definitief</strong><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-600" style={{width:`${100*klaar/(rows.length||1)}%`}}/></div></div>
        <div className={SEGMENT_GROEP} role="group" aria-label="Status">{["Alle","Open","Concept","Definitief"].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>kies(k)} className={segmentVariants(filter===k)}>{k} {k==="Alle"?rows.length:rows.filter(r=>r.status===k).length}</button>)}</div>
        <label className="relative min-w-0 grow basis-60"><Search className={ZOEK_ICOON}/><input type="search" aria-label="Zoek plaatsing" placeholder="Naam, klant of functie" value={zoek} onChange={ev=>setZoek(ev.target.value)} className={ZOEK_INPUT}/></label>
      </div>
      {lijst.map(r=><Link key={r.id} href={r.href} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-ink-100 px-4 py-4 text-sm last:border-0 hover:bg-ink-50 md:grid-cols-[1fr_1fr_1fr_9rem_8rem]">
        <span className="break-words"><strong>{r.naam}</strong><span className="block text-xs text-ink-600">{r.functie}</span></span>
        <span className="col-start-1 row-start-2 md:col-auto md:row-auto">{r.klant}</span><span className="text-xs text-ink-600 max-md:col-span-full">{r.periode}</span>
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium max-md:col-start-2 max-md:row-start-1 ${r.status==="Definitief"?"bg-emerald-50 text-emerald-800":r.status==="Concept"?"bg-amber-50 text-amber-900":"bg-ink-100"}`}>{r.status}</span>
        <span className="flex items-center justify-end gap-1 font-medium max-md:col-start-2 max-md:row-start-2">{r.status==="Open"?"Starten":r.status==="Concept"?"Verder":"Bekijken"}<ChevronRight size={15}/></span>
      </Link>)}
      {!lijst.length && <p className="p-8 text-center text-sm text-ink-600">{rows.length ? "Geen resultaat voor deze filters." : "Geen actieve of beëindigde plaatsingen in dit jaar."}</p>}
    </div>
    {los>0 && <p className="text-sm text-amber-900">Zonder koppeling in {year}: {los}. Open het formulier in het archief en kies bij Bewerken de juiste plaatsing. Tot die tijd telt het niet mee.</p>}
  </section>;
}