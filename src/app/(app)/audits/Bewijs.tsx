"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/select";
import type { Norm } from "@/lib/auditjaar";
import type { scanAudit } from "@/lib/audit-lokaal";

import { Search, RefreshCw, ArrowUpRight, ChevronRight, Download, FolderOpen, FileDown, X, Paperclip } from "lucide-react";
import { HUBS } from "@/components/nav";
import { matchtZoek, ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";
import { buttonVariants, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { programma } from "./programma";
import { bronlink,koppelingen } from "./koppelingen";

const normen:Norm[]=["NEN","ISO","VCU"];
const naam={NEN:"NEN 4400-1",ISO:"ISO 9001",VCU:"VCU"};
const pad={NEN:"/audits/nen-4400",ISO:"/audits/iso-9001",VCU:"/audits/vcu"};
const paginas=HUBS.flatMap(h=>h.items.filter(i=>!i.hidden && !i.elders).map(i=>({...i,hub:h.label})));
type Scan=Pick<Awaited<ReturnType<typeof scanAudit>>,"rows"|"base">;
const knop=buttonVariants({variant:"outline"});
function download(naam:string,blob:Blob) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=naam;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

export function Bewijs({norm,jaar,nu,start,cijfers}:{norm?:Norm;jaar:number;nu:number;start?:string;cijfers:Record<string,string>}) {
  const router=useRouter();
  const [scan,setScan]=useState<Partial<Record<Norm,Scan>>>({});
  const [keuze,kies]=useState<string[]>([]);
  const [busy,wacht]=useState(true);
  const [melding,meld]=useState("");
  const [vraag,zoek]=useState("");
  const [hub,bron]=useState("");
  const [status,filter]=useState("");
  const [groep,groepeer]=useState("");
  const [actief,open]=useState(start);
  const paneel=useRef<HTMLElement>(null);
  const laad=useCallback(async (opties:{actie?:{id:string;code:string;akkoord:boolean};selectie?:string[]}={})=>{
    wacht(true);meld("");
    try {
      await Promise.all((norm?[norm]:normen).map(async n=>{
        const res=await fetch("/api/audit/jaarmap",{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",body:JSON.stringify({jaar,norm:n,...opties})});
        if(!res.ok) throw Error();
        if(opties.selectie) download(`Q4S-${n}-${jaar}.zip`,await res.blob());
        else {
          const result:Scan=await res.json();
          setScan(s=>({...s,[n]:result}));
        }
      }));
    } catch {
      setScan({});meld("Controle niet bevestigd. Controleer je sessie, jaarmap en bestandsgrootte en scan opnieuw.");
    } finally {kies([]);wacht(false);}
  },[jaar,norm]);
  useEffect(()=>{void laad();},[laad]);
  const rows=(norm?[norm]:normen).flatMap(n=>programma[n].map(([id,titel,info,ritme])=>{
    const r=scan[n]?.rows.find(row=>row.id===id);
    const links=koppelingen[id].map(href=>paginas.find(p=>p.href===href)!);
    return {n,id,titel,info,ritme,links,stukken:r?.stukken??[],status:r?.status??"Niet gescand",code:r?.code,datum:r?.datum,overgeslagen:r?.overgeslagen};
  }));
  const basis=rows.filter(r=>(!groep || groep===r.n) && (!hub || r.links.some(p=>p.hub===hub)) && matchtZoek(vraag,r.id,r.titel,r.info,r.ritme,naam[r.n],...r.links.flatMap(p=>[p.hub,p.label]),...r.stukken.map(s=>s.name)));
  const lijst=basis.filter(r=>!status || (status==="Open"?r.status!=="Gecontroleerd":r.status===status));
  const r=lijst.find(row=>row.id===actief)??lijst[0];
  const klaar=rows.filter(row=>row.status==="Gecontroleerd").length;
  const compleet=rows.every(row=>row.status!=="Niet gescand");
  const index=lijst.map(row=>`${naam[row.n]} · ${row.id} · ${row.titel} — ${row.status} (${row.stukken.length}) ${row.datum??""}\n${row.ritme} · ${row.info}\n${row.links.map(p=>`${p.hub} / ${p.label}: ${bronlink(p.href,jaar)}`).join("\n")}`).join("\n\n");
  function reset(){zoek("");bron("");filter("");groepeer("");open(undefined);}
  function pakket(){
    const selectie=rows.flatMap(row=>row.stukken.filter(s=>keuze.includes(`${row.id}/${s.hash}`)).map(s=>s.name));
    if(confirm(`Deze bestanden meenemen?\n${selectie.join("\n")}\nControleer de grondslag en scherm overbodige persoonsgegevens af. De ZIP is niet versleuteld.`)) void laad({selectie:keuze});
  }
  function toon(id:string){
    open(id);
    requestAnimationFrame(()=>{const el=paneel.current;if(!el) return;el.scrollTop=0;if(matchMedia("(max-width: 1199px)").matches){el.focus();el.scrollIntoView();}});
  }
  return <div className="space-y-5 text-sm">
    <header className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{norm?naam[norm]:"Auditoverzicht"}</h1>
      <div className="mr-auto w-28"><Select aria-label="Auditjaar" defaultValue={String(jaar)} onValueChange={v=>router.push(`?jaar=${v}`)}>
        {Array.from({length:100},(_,i)=>2000+i).sort((a,b)=>Math.abs(a-nu)-Math.abs(b-nu)).map(y=><option key={y} value={y}>{y}</option>)}
      </Select></div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonVariants({variant:"outline",size:"icon"})} disabled={busy} title="Opnieuw scannen" aria-label="Opnieuw scannen" onClick={()=>void laad()}><RefreshCw size={16} className={busy?"motion-safe:animate-spin":""}/></button>
        <button className={knop} disabled={!compleet || busy || !lijst.length} title="Download de gefilterde lijst" onClick={()=>download(`Controlelijst-${norm??"alle"}-${jaar}.txt`,new Blob([`Q4S · ${jaar} · interne selectie · ${new Date().toISOString()}\n${index}`],{type:"text/plain;charset=utf-8"}))}><FileDown size={16}/>Controlelijst</button>
        {norm && <button className={buttonVariants()} onClick={pakket} disabled={!keuze.length || busy}><Download size={15}/>Bewijs-ZIP ({keuze.length})</button>}
      </div>
    </header>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-ink-200 pb-4">
      <div className="flex items-center gap-3 font-medium tabular-nums" role="status"><progress className="h-2 w-24 overflow-hidden rounded-full accent-emerald-600 [&::-webkit-progress-bar]:bg-ink-100 [&::-webkit-progress-value]:bg-emerald-600" aria-label="Voortgang" value={compleet?klaar:undefined} max={rows.length}/>{compleet?`${klaar} van ${rows.length} gecontroleerd`:busy?"Mappen scannen…":"Scan onvolledig"}</div>
      {norm==="NEN" && <><button className="font-medium underline underline-offset-4" onClick={()=>{const el=document.querySelector<HTMLDetailsElement>("#dossiers");if(el){el.open=true;el.scrollIntoView();}}}>Dossiers vandaag</button><a href="/audits/nen-4400/facturen" className="font-medium underline underline-offset-4">Facturensteekproef</a></>}
      {norm && norm!=="NEN" && <a className="underline underline-offset-4" href={bronlink(norm==="ISO"?"/evaluaties/inlener":"/evaluaties/vcu",jaar)}>{norm==="ISO"?"Inlener":"VG"} · {cijfers[norm==="ISO"?"/evaluaties/inlener":"/evaluaties/vcu"]}</a>}
      {!norm && normen.map(n=><a key={n} className="font-medium hover:underline" href={`${pad[n]}?jaar=${jaar}`}>{naam[n]} · {scan[n]?scan[n]!.rows.filter(x=>x.status!=="Gecontroleerd").length:"…"} open ↗</a>)}
    </div>
    {(!norm || norm==="NEN") && nu<=2026 && <p className="text-amber-900"><strong>Wtta</strong> · Controleer vóór 1 januari 2027 de aanmelding voor de overgangsregeling. <a className="underline" href="https://www.rijksoverheid.nl/themas/werk/hervormingen-arbeidsmarkt/aanpak-missstanden-bij-uitzendbureaus-en-andere-uitleners" target="_blank" rel="noreferrer">Regeling bekijken</a></p>}
    {norm==="VCU" && <p className="text-ink-600">VCU 2026/6.0 geldt voor certificaathouders vanaf 1 januari 2028.</p>}
    {melding && <p role="alert" className="text-red-700">{melding}</p>}
    <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
      <div className="min-w-0 scroll-mt-20" id="controlepunten">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 grow basis-60"><Search className={ZOEK_ICOON}/><input aria-label="Zoek controlepunten" value={vraag} onChange={e=>zoek(e.target.value)} type="search" placeholder="Zoek onderwerp, bewijs of bestand" className={ZOEK_INPUT}/></label>
          {!norm && <div className="min-w-0 flex-1 basis-32 sm:max-w-40"><Select aria-label="Norm" key={`norm-${groep}`} defaultValue={groep} onValueChange={groepeer}><option value="">Alle normen</option>{normen.map(n=><option key={n} value={n}>{naam[n]}</option>)}</Select></div>}
          <div className="min-w-0 flex-1 basis-32 sm:max-w-44"><Select aria-label="Hub" key={`hub-${hub}`} defaultValue={hub} onValueChange={bron}><option value="">Alle hubs</option>{HUBS.filter(h=>rows.some(row=>row.links.some(l=>l.hub===h.label))).map(h=><option key={h.href} value={h.label}>{h.label}</option>)}</Select></div>
          {(vraag || hub || groep || status) && <button className={buttonVariants({variant:"ghost",size:"icon"})} title="Filters wissen" aria-label="Filters wissen" onClick={reset}><X size={17}/></button>}
        </div>
        <div className={cn(SEGMENT_GROEP,"my-3")} role="group" aria-label="Bewijsstatus">
          {["","Open","Ontbreekt","Te controleren","Gecontroleerd"].map(s=><button key={s} aria-pressed={status===s} className={segmentVariants(status===s)} onClick={()=>filter(s)}>{s||"Alles"} <span className="ml-1 tabular-nums">{!s?basis.length:!compleet?"–":basis.filter(row=>s==="Open"?row.status!=="Gecontroleerd":row.status===s).length}</span></button>)}
        </div>
        <div className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200">
          {lijst.map(row=><button key={row.id} aria-current={row.id===r?.id?"true":undefined} onClick={()=>toon(row.id)} className="flex w-full items-center gap-3 px-3 py-3.5 text-left hover:bg-ink-50 aria-[current=true]:bg-ink-100 focus-visible:outline-offset-[-3px] sm:px-4">
            <span className="hidden text-xs font-medium tabular-nums text-ink-500 sm:block">{row.id.slice(0,2)}</span>
            <span className="min-w-0 flex-1"><span className="block font-medium">{row.titel}</span><span className="mt-1 block text-xs text-ink-500">{norm?row.links[0].hub:naam[row.n]} · {row.ritme}</span></span>
            {!!row.stukken.length && <span className="flex items-center gap-1 text-xs"><Paperclip size={13}/>{row.stukken.length}</span>}
            <span className={`rounded-lg px-2 py-1 text-xs font-medium ${row.status==="Gecontroleerd"?"bg-emerald-50 text-emerald-800":row.status==="Ontbreekt"?"bg-amber-50 text-amber-900":"bg-blue-50 text-blue-800"}`}>{row.status}</span><ChevronRight size={15} className="hidden text-ink-400 sm:block"/>
          </button>)}
          {!lijst.length && <p className="p-8 text-center">Geen controlepunten gevonden. <button className="underline" onClick={reset}>Wis filters</button></p>}
        </div>
      </div>
      {r && <aside ref={paneel} tabIndex={-1} aria-label="Onderzoek" className="min-w-0 scroll-mt-20 rounded-2xl bg-ink-50 p-4 outline-none sm:p-6 min-[1200px]:sticky min-[1200px]:top-16 min-[1200px]:max-h-[calc(100dvh-6rem)] min-[1200px]:overflow-y-auto">
        <button className="mb-4 text-sm underline min-[1200px]:hidden" onClick={()=>document.getElementById("controlepunten")?.scrollIntoView()}>Terug naar de lijst</button>
        <p className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-ink-500"><span>{naam[r.n]} · {r.id.slice(0,2)}</span>{r.datum?`Gecontroleerd op ${new Date(r.datum).toLocaleDateString("nl-NL")}`:r.status}</p>
        <h2 className="text-xl font-semibold tracking-tight">{r.titel}</h2>
        <p className="mt-3 max-w-prose leading-6 text-ink-600">{r.info}</p>
        <h3 className="mb-2 mt-6 font-semibold">Gekoppelde hubs · {jaar}</h3>
        <div className="divide-y divide-ink-100 rounded-xl border border-ink-200 bg-white">
          {r.links.map(({href,label,hub,icon:Icon})=><a href={bronlink(href,jaar)} key={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 hover:bg-ink-50">
            <Icon size={17} className="shrink-0 text-ink-500"/><span className="min-w-0 flex-1"><span className="block font-medium">{hub}{hub!==label && ` · ${label}`}</span>{cijfers[href] && <span className="mt-0.5 block text-xs text-ink-500">{cijfers[href]}</span>}</span><ArrowUpRight size={16}/>
          </a>)}
        </div>
        <p className="mt-2 text-xs leading-5 text-ink-500">Jaartellingen zijn geen bewijs. De bron opent in een nieuw tabblad, soms met een eigen periodefilter.</p>
        <h3 className="mb-2 mt-6 flex items-center gap-2 font-semibold"><FolderOpen size={17}/>Bewijsstukken {scan[r.n] && `(${r.stukken.length})`}</h3>
        {scan[r.n] && !r.stukken.length && <p className="text-ink-500">Nog geen bestanden in deze map.</p>}
        {!!r.overgeslagen && <p role="alert">{r.overgeslagen} niet leesbaar of niet ondersteund. Controleer de map.</p>}
        {r.stukken.map(s=>{
          const token=`${r.id}/${s.hash}`;
          return <label key={token} className="my-2 flex gap-2 break-all">{norm && <input type="checkbox" disabled={busy || r.status!=="Gecontroleerd"} checked={keuze.includes(token)} onChange={e=>kies(e.target.checked?[...keuze,token]:keuze.filter(p=>p!==token))}/>}{s.name}</label>;
        })}
        {norm && !!r.stukken.length && <button className={knop} disabled={busy || !!r.overgeslagen} onClick={()=>r.code && void laad({actie:{id:r.id,code:r.code,akkoord:r.status!=="Gecontroleerd"}})}>{r.status==="Gecontroleerd"?"Controle intrekken":"Inhoud gecontroleerd"}</button>}
        {scan[r.n] && <details key={r.id} className="mt-3 text-xs leading-5 text-ink-600"><summary className="cursor-pointer font-medium">Waar plaats ik bewijs?</summary>
          <p>Plak dit pad in Verkenner, plaats de bestanden en scan opnieuw.</p><code className="my-2 block select-all break-all rounded-lg bg-white p-2">{scan[r.n]?.base}\{r.id}</code>
          Alleen op deze pc, geen automatische back-up. PDF, DOCX, XLSX, CSV, PNG en JPG tot 50 MB. Leg bij niet-toepasselijke onderdelen de reden vast in een PDF. Deel alleen opgevraagde bestanden via een beveiligd kanaal.</details>}
        {!norm && <a className={buttonVariants({className:"mt-5"})} href={`${pad[r.n]}?jaar=${jaar}&punt=${r.id}`}>Open in {naam[r.n]} <ChevronRight size={16}/></a>}
      </aside>}
    </div>
  </div>;
}
