"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {ChevronDown,Download,Search} from "lucide-react";
import {BarChart,Bar,CartesianGrid,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis,ReferenceLine} from "recharts";
import {Select} from "@/components/ui/select";
import {buttonVariants,mapTabVariants} from "@/components/ui/button";
import {ZOEK_ICOON,ZOEK_INPUT} from "@/components/ui/tabel-zoek";
import {analyses,csvVeld,groepVan,type Onderwerp} from "@/lib/analyse";
import {deltaPct} from "@/lib/analytics-periode";
import {TABEL_KOP} from "@/components/ui/table";
import {formatCurrency} from "@/lib/utils";
import {Sparkline} from "./Sparkline";
import type {cijfers} from "./cijfers";

type Metingen=Awaited<ReturnType<typeof cijfers>>;
const maanden=Array.from({length:12},(_,i)=>new Date(2026,i,1).toLocaleDateString("nl-NL",{month:"long"}));
const nummer=new Intl.NumberFormat("nl-NL",{maximumFractionDigits:2});
const compact=new Intl.NumberFormat("nl-NL",{notation:"compact",maximumFractionDigits:1});
const KLEUREN=["#ed523b","#27272a","#f59e0b","#3b82f6","#10b981","#a1a1aa"];
const knop=buttonVariants({variant:"outline"});
function toon(v:number|null,e:string){
  if(v==null) return "—";
  return e==="€"?formatCurrency(v):e==="$"?`$ ${nummer.format(v)}`:nummer.format(v)+(e?` ${e}`:"");
}
function verschil(a:number|null,b:number|null,e:string){
  if(a==null || b==null) return "—";
  const d=a-b;
  return d===0?"Gelijk":`${d>0?"+":""}${toon(d,e)}`;
}
function download(titel:string,rows:(string|number|null)[][]){
  const inhoud=rows.map(row=>row.map(v=>typeof v==="number"?String(v).replace(".",","):csvVeld(v??"")).join(";")).join("\r\n");
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\ufeff",inhoud],{type:"text/csv;charset=utf-8"}));
  a.download=`Q4S-${titel}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

function AuditStand({jaar}:{jaar:number}){
  const [rows,set]=useState<{norm:string;status:string}[]>([]);
  const [fout,fail]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    Promise.all(["NEN","ISO","VCU"].map(async norm=>{
      const res=await fetch("/api/audit/jaarmap",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({jaar,norm}),redirect:"error"});
      if(!res.ok) throw Error();
      const data=await res.json();
      return data.rows.map((r:{status:string})=>({norm,status:r.status}));
    })).then(all=>set(all.flat())).catch(()=>{if(!controller.signal.aborted)fail(true);});
    return ()=>controller.abort();
  },[jaar]);
  if(fout) return <p role="alert">Jaarmappen niet bereikbaar. Controleer je beheerderssessie op localhost.</p>;
  if(!rows.length) return <p role="status">Jaarmappen scannen…</p>;
  return <div className="divide-y divide-ink-100">{(["NEN","ISO","VCU"] as const).map(norm=>{
    const deel=rows.filter(r=>r.norm===norm);
    const aantal=(status:string)=>deel.filter(r=>r.status===status).length;
    const n=aantal("Gecontroleerd");
    return <div key={norm} className="space-y-3 py-5">
      <h2 className="font-semibold">{{ISO:"ISO 9001",NEN:"NEN 4400-1",VCU:"VCU"}[norm]}</h2>
      <progress className="h-2 w-full accent-emerald-700" value={n} max={deel.length}/>
      <p>{n} van {deel.length} gecontroleerd · {aantal("Ontbreekt")} ontbrekend · {aantal("Te controleren")} te controleren</p>
    </div>;
  })}</div>;
}

/** Verschil met de vorige periode; zonder vorige cijfers bewust geen percentage. */
function Trend({nu,voor}:{nu:number|null;voor:number|null}){
  const pct=nu==null || voor==null?null:deltaPct(nu,voor);
  return <span className="text-xs text-ink-500">{pct==null?"Geen vergelijking":pct===0?"Gelijk gebleven":`${pct>0?"▲":"▼"} ${nummer.format(Math.abs(pct))}% t.o.v. vorige periode`}</span>;
}

/** Donut voor een echte verdeling; staven zodra delen niet optellen (gemiddelde, negatief). */
function Verdeling({m}:{m:Metingen[number]}){
  const delen=m.groepen.filter(x=>x.aantal && x.waarde);
  if(!delen.length) return <p className="grid h-52 place-items-center text-ink-500">Geen verdeling beschikbaar.</p>;
  if(m.gemiddeld || delen.some(x=>x.waarde!<0)){
    const max=Math.max(...delen.map(x=>Math.abs(x.waarde!)));
    return <ul className="max-h-72 space-y-4 overflow-y-auto pr-1">{delen.map(x=><li key={x.label}>
      <div className="mb-1.5 flex justify-between gap-3"><span className="truncate" title={x.label}>{x.label}</span><strong className="whitespace-nowrap font-medium">{toon(x.waarde,m.eenheid)}</strong></div>
      <div className="h-2 rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-600" style={{width:`${Math.abs(x.waarde!)/max*100}%`}}/></div>
    </li>)}</ul>;
  }
  const rest=delen.slice(5).reduce((a,x)=>a+x.waarde!,0);
  const top=[...delen.slice(0,5).map(x=>({label:x.label,waarde:x.waarde!})),...(rest?[{label:"Overige",waarde:rest}]:[])];
  return <div>
    <div className="relative">
      <ResponsiveContainer width="100%" height={176}><PieChart>
        <Pie data={top} dataKey="waarde" nameKey="label" innerRadius={56} outerRadius={82} paddingAngle={top.length>1?2:0} stroke="none" isAnimationActive={false}>{top.map((x,i)=><Cell key={x.label} fill={KLEUREN[i]}/>)}</Pie>
        <Tooltip formatter={v=>toon(Number(v),m.eenheid)}/>
      </PieChart></ResponsiveContainer>
      <strong className="pointer-events-none absolute inset-0 grid place-items-center text-lg font-bold text-ink-900">{compact.format(m.waarde??0)}</strong>
    </div>
    <ul className="mt-3 space-y-2">{top.map((x,i)=><li key={x.label} className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:KLEUREN[i]}}/><span className="mr-auto truncate" title={x.label}>{x.label}</span><strong className="whitespace-nowrap font-medium">{toon(x.waarde,m.eenheid)}</strong></li>)}</ul>
  </div>;
}

export function Verkenner({id,tabs,metingen,jaar,nu,maand,code,tijd,vorige}:{id:Onderwerp;tabs:Onderwerp[];metingen:Metingen;jaar:number;nu:number;maand:number;code:string;tijd:string;vorige:string}){
  const router=useRouter();
  const [zoek,setZoek]=useState("");
  // Open op het eerste kengetal met cijfers, niet op een lege grafiek.
  const [index,kies]=useState(()=>Math.max(0,metingen.findIndex(k=>k.aantal>0)));
  const m=metingen[index];
  const periode=(v:string,y=jaar)=>router.push(`?year=${y}&periode=${v}`);
  const getoond=(m?.groepen??[]).filter(r=>r.label.toLowerCase().includes(zoek.trim().toLowerCase()));
  return <div className="min-w-0 space-y-5 text-sm">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">{groepVan(id).label}</h1>
      <div className="flex max-w-full flex-wrap gap-2">
        <div className="w-28"><Select aria-label="Jaar" defaultValue={String(jaar)} onValueChange={v=>periode(Number(v)===nu && jaar!==nu?"jaar":code,Number(v))}>
          {Array.from({length:nu-1999},(_,i)=>nu-i).map(y=><option key={y} value={y}>{y}</option>)}
        </Select></div>
        {id!=="audits" && <div className="w-36"><Select aria-label="Periode" defaultValue={code} onValueChange={v=>periode(v)}>
          <option value="jaar">Heel jaar</option>
          {[1,2,3,4].filter(i=>jaar!==nu || (i-1)*3<maand).map(i=><option key={i} value={`Q${i}`}>Kwartaal {i}</option>)}
          {maanden.slice(0,jaar===nu?maand:12).map((label,i)=><option key={label} value={String(i+1).padStart(2,"0")}>{label}</option>)}
        </Select></div>}
      </div>
    </header>
    {tabs.length>1 && <nav aria-label={`Analyses in ${groepVan(id).label}`} className="flex flex-wrap items-end gap-1 border-b border-ink-200">
      {tabs.map(k=><Link key={k} href={`/dashboard/${k}?year=${jaar}&periode=${code}`} aria-current={k===id?"page":undefined} className={mapTabVariants(k===id)}>{analyses[k].titel}</Link>)}
    </nav>}
    {id==="audits"?<AuditStand jaar={jaar}/>:!tijd?<p>Deze periode is nog niet begonnen.</p>:!m?<p>Er zijn geen cijfers beschikbaar.</p>:<>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metingen.map((k,i)=><button key={k.titel} type="button" aria-pressed={i===index} onClick={()=>{kies(i);setZoek("");}} className="min-w-0 rounded-xl border border-ink-200 p-4 text-left transition-colors hover:border-ink-400 aria-pressed:border-brand-600 aria-pressed:ring-1 aria-pressed:ring-brand-600">
          <span className="block text-[13px] font-medium text-ink-600">{k.titel}</span>
          <strong className="mt-1 block text-xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere] xl:text-2xl">{toon(k.waarde,k.eenheid)}</strong>
          <Trend nu={k.waarde} voor={k.vorig}/>
          <Sparkline values={k.reeks.map(r=>r.waarde??0)} color="slate"/>
        </button>)}
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <section className="min-w-0 rounded-xl border border-ink-200 p-5">
          <h2 className="font-semibold text-ink-900">{m.titel} per {/^\d/.test(code)?"dag":"maand"}</h2>
          <p className="mb-4 text-[12.5px] text-ink-500">{tijd}</p>
          {m.aantal===0?<div className="grid h-72 place-items-center rounded-lg bg-ink-50 text-ink-600">Geen registraties in deze periode.</div>:<ResponsiveContainer width="100%" height={300}>
            <BarChart data={m.reeks} margin={{top:8,right:8,bottom:0,left:0}}>
              <CartesianGrid vertical={false} stroke="#e4e4e7"/>
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} minTickGap={8}/>
              <YAxis width={56} tickLine={false} axisLine={false} fontSize={11} allowDecimals={!!m.eenheid} tickFormatter={v=>compact.format(v)}/>
              <ReferenceLine y={0} stroke="#a1a1aa"/>
              <Tooltip cursor={{fill:"#f4f4f5"}} formatter={v=>[toon(Number(v),m.eenheid),m.titel]}/>
              <Bar dataKey="waarde" fill="#ed523b" radius={[5,5,0,0]} maxBarSize={56} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>}
        </section>
        <section className="min-w-0 rounded-xl border border-ink-200 p-5">
          <h2 className="mb-4 font-semibold text-ink-900">Verdeling</h2>
          <Verdeling m={m}/>
        </section>
      </div>
      <details className="group rounded-xl border border-ink-200">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-5 py-3.5 font-medium text-ink-900 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">Alle cijfers en uitleg<ChevronDown aria-hidden size={16} className="ml-auto text-ink-400 transition-transform group-open:rotate-180"/></summary>
        <div className="space-y-4 border-t border-ink-100 p-5">
          <p className="max-w-3xl leading-6 text-ink-600">{analyses[id].uitleg} Vergeleken met {vorige}.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 basis-56 grow sm:max-w-72"><Search className={ZOEK_ICOON}/><input aria-label="Zoek in de verdeling" type="search" value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek in de verdeling" className={ZOEK_INPUT}/></label>
            <button type="button" className={`${knop} ml-auto`} disabled={!getoond.length} onClick={()=>download(`${id}-${jaar}-${code}`,[["Analyse","Onderdeel","Eenheid",tijd,vorige,"Verschil"],...getoond.map(r=>[m.titel,r.label,m.eenheid,r.waarde,r.vorig,r.waarde==null||r.vorig==null?null:Math.round((r.waarde-r.vorig)*100)/100])])}><Download size={15}/>CSV</button>
          </div>
          <Tabel kop={["Onderdeel","Gekozen periode","Vorige periode","Verschil"]} rijen={getoond.map(r=>[r.label,toon(r.waarde,m.eenheid),toon(r.vorig,m.eenheid),verschil(r.waarde,r.vorig,m.eenheid)])}/>
          <Tabel kop={[/^\d/.test(code)?"Dag":"Maand",m.titel]} rijen={m.reeks.map(r=>[r.label,toon(r.waarde,m.eenheid)])}/>
        </div>
      </details>
    </>}
  </div>;
}

function Tabel({kop,rijen}:{kop:string[];rijen:string[][]}){
  if(!rijen.length) return <p className="py-4 text-center text-ink-600">Geen gegevens gevonden.</p>;
  return <div className="max-h-96 overflow-auto rounded-lg border border-ink-200"><table className="w-full text-[13px]">
    <thead className={TABEL_KOP}><tr>{kop.map((k,i)=><th key={k} scope="col" className={i?"px-4 py-2 text-right":"px-4 py-2 text-left"}>{k}</th>)}</tr></thead>
    <tbody className="divide-y divide-ink-100">{rijen.map(r=><tr key={r[0]}>{r.map((c,i)=><td key={i} className={i?"px-4 py-2 text-right":"px-4 py-2 text-left font-medium"}>{c}</td>)}</tr>)}</tbody>
  </table></div>;
}
