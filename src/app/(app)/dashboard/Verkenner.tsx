"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {ArrowUpRight,Download,Search,ArrowLeft,ChevronRight} from "lucide-react";
import {BarChart,Bar,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis,ReferenceLine} from "recharts";
import {Select} from "@/components/ui/select";
import {buttonVariants} from "@/components/ui/button";
import {ZOEK_ICOON,ZOEK_INPUT} from "@/components/ui/tabel-zoek";
import {HUBS} from "@/components/nav";
import {analyses,csvVeld,type Onderwerp} from "@/lib/analyse";
import {formatCurrency} from "@/lib/utils";
import type {cijfers} from "./cijfers";

type Rapport={id:Onderwerp;metingen:Awaited<ReturnType<typeof cijfers>>};
const maanden=Array.from({length:12},(_,i)=>new Date(2026,i,1).toLocaleDateString("nl-NL",{month:"long"}));
const nummer=new Intl.NumberFormat("nl-NL",{maximumFractionDigits:2});
const compact=new Intl.NumberFormat("nl-NL",{notation:"compact",maximumFractionDigits:1});
const navigatie=HUBS.find(h=>h.href==="/dashboard")!.items;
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
    return <Link key={norm} href={`/audits/${{ISO:"iso-9001",NEN:"nen-4400",VCU:"vcu"}[norm]}?jaar=${jaar}`} className="block space-y-3 py-5 hover:bg-ink-50">
      <h2 className="flex justify-between font-semibold">{{ISO:"ISO 9001",NEN:"NEN 4400-1",VCU:"VCU"}[norm]}<ArrowUpRight size={17}/></h2>
      <progress className="h-2 w-full accent-emerald-700" value={n} max={deel.length}/>
      <p>{n} van {deel.length} gecontroleerd · {aantal("Ontbreekt")} ontbrekend · {aantal("Te controleren")} te controleren</p>
    </Link>;
  })}</div>;
}

export function Verkenner({start,id,opties,overzicht,rapporten,jaar,nu,maand,code,tijd,vorige}:{start:number;id?:Onderwerp;opties:Onderwerp[];overzicht:boolean;rapporten:Rapport[];jaar:number;nu:number;maand:number;code:string;tijd:string;vorige:string}){
  const router=useRouter();
  const [zoek,setZoek]=useState("");
  const [index,kies]=useState(start);
  const [volgorde,sorteer]=useState("waarde");
  const audit=id==="audits";
  const reeks=id?rapporten[0].metingen:rapporten.filter(r=>r.id!=="rapportage" || !opties.includes("facturatie")).map(r=>r.metingen[0]);
  const m=reeks[index];
  const max=m?.groepen.reduce((a,x)=>x.aantal?Math.max(a,Math.abs(x.waarde??0)):a,0)||1;
  const titel=id?analyses[id].titel:"Bedrijfsoverzicht";
  const query=`?year=${jaar}&periode=${code}`;
  const match=(s:string)=>s.toLowerCase().includes(zoek.trim().toLowerCase());
  const lijst=id?(m?.groepen??[]).filter(r=>match(r.label)):rapporten.flatMap(r=>r.metingen.map((k,i)=>({label:`${analyses[r.id].titel} · ${k.titel}`,waarde:k.waarde,vorig:k.vorig,eenheid:k.eenheid,href:`/dashboard/${r.id}${query}&meting=${i}`}))).filter(r=>match(r.label));
  const getoond=[...lijst];
  if(volgorde==="naam") getoond.sort((a,b)=>a.label.localeCompare(b.label,"nl"));
  if(volgorde==="verschil") getoond.sort((a,b)=>((b.waarde??0)-(b.vorig??0))-((a.waarde??0)-(a.vorig??0)));
  const eenheid=(r:typeof lijst[number])=>"eenheid" in r?r.eenheid:m.eenheid;
  const periode=(v:string,y=jaar)=>router.push(`?year=${y}&periode=${v}`);
  const hoofd=id?reeks:reeks.slice(0,4);
  const bron=id?analyses[id].bronnen:[];
  return <div className="min-w-0 space-y-5 text-sm">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">{id && overzicht && <Link href={`/dashboard${query}`} aria-label="Naar overzicht" className={knop}><ArrowLeft size={16}/></Link>}
        <h1 className="text-2xl font-semibold tracking-tight">{titel}</h1>
      </div>
      <div className="flex max-w-full flex-wrap gap-2 [&_button]:h-10 [&_button]:rounded-xl">
        <div className="w-28"><Select aria-label="Jaar" defaultValue={String(jaar)} onValueChange={v=>periode(Number(v)===nu && jaar!==nu?"jaar":code,Number(v))}>
          {Array.from({length:nu-1999},(_,i)=>nu-i).map(y=><option key={y} value={y}>{y}</option>)}
        </Select></div>
        {!audit && <div className="w-36"><Select aria-label="Periode" defaultValue={code} onValueChange={v=>periode(v)}>
          <option value="jaar">Heel jaar</option>
          {[1,2,3,4].filter(i=>jaar!==nu || (i-1)*3<maand).map(i=><option key={i} value={`Q${i}`}>Kwartaal {i}</option>)}
          {maanden.slice(0,jaar===nu?maand:12).map((label,i)=><option key={label} value={String(i+1).padStart(2,"0")}>{label}</option>)}
        </Select></div>}
      </div>
    </header>
    {id && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-600"><p className="max-w-3xl leading-6">{analyses[id].uitleg}</p>
      {bron.map(href=><a key={href} href={href==="/audits"?`/audits?jaar=${jaar}`:href.startsWith("/evaluaties/")?`${href}?year=${jaar}`:href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-ink-900 hover:underline">{HUBS.flatMap(h=>h.items).find(i=>i.href===href)?.label??href}<ArrowUpRight size={14}/></a>)}
    </div>}
    {audit?<AuditStand jaar={jaar}/>:!tijd?<p>Deze periode is nog niet begonnen.</p>:!m?<p>Er zijn geen cijfers beschikbaar voor je toegangsrechten.</p>:<>
      <p className="text-ink-600">{tijd} <span className="mx-1">·</span> vergeleken met {vorige}</p>
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-ink-200 lg:flex">
        {hoofd.map((k,i)=><button key={k.titel} aria-pressed={i===index} onClick={()=>{kies(i);setZoek("");}} className="min-w-0 flex-1 border-b-2 border-b-transparent p-3 text-left hover:bg-ink-50 aria-pressed:border-b-brand-600 aria-pressed:bg-brand-50 sm:p-5">
          <span className="block text-xs font-medium text-ink-600 sm:text-sm">{k.titel}</span>
          <strong className="my-2 block text-xl font-semibold tracking-tight [overflow-wrap:anywhere] xl:text-2xl">{toon(k.waarde,k.eenheid)}</strong>
          <span className="text-xs text-ink-600">Eerder {toon(k.vorig,k.eenheid)}</span>
        </button>)}
      </div>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)]">
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{m.titel} per {/^\d/.test(code)?"dag":"maand"}</h2><span className="text-ink-600">Verschil: {verschil(m.waarde,m.vorig,m.eenheid)}</span></div>
          {m.aantal===0?<div className="grid h-52 place-items-center rounded-xl bg-ink-50 text-ink-600">Geen registraties in deze periode.</div>:<ResponsiveContainer width="100%" height={228}>
            <BarChart data={m.reeks} margin={{top:8,right:8,bottom:0,left:0}}>
              <CartesianGrid vertical={false} stroke="#e4e4e7" strokeDasharray="3 4"/>
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} minTickGap={8}/>
              <YAxis width={56} tickLine={false} axisLine={false} fontSize={11} allowDecimals={!!m.eenheid} tickFormatter={v=>compact.format(v)}/>
              <ReferenceLine y={0} stroke="#a1a1aa"/>
              <Tooltip cursor={{fill:"#f4f4f5"}} formatter={v=>[toon(Number(v),m.eenheid),m.titel]}/>
              <Bar dataKey="waarde" fill="#ed523b" radius={[5,5,0,0]} maxBarSize={56} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>}
          <details className="text-xs text-ink-600"><summary className="cursor-pointer py-2">Grafiek als tabel</summary>{m.reeks.map(x=><div key={x.label} className="flex justify-between border-t border-ink-100 py-2"><span>{x.label}</span>{toon(x.waarde,m.eenheid)}</div>)}</details>
        </section>
        <section className="min-w-0 rounded-2xl bg-ink-50 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-semibold">{id?"Verdeling":"Alle analyses"}</h2>
          <div className="max-h-56 overflow-y-auto pr-2">
            {id?m.groepen.filter(x=>x.aantal).map(x=><div key={x.label} className="mb-4"><div className="mb-1.5 flex justify-between gap-3"><span className="truncate" title={x.label}>{x.label}</span><strong className="whitespace-nowrap font-medium">{toon(x.waarde,m.eenheid)}</strong></div><div className="h-1.5 rounded-full bg-ink-200"><div className="h-full rounded-full bg-ink-800" style={{width:`${Math.abs(x.waarde??0)/max*100}%`}}/></div></div>):opties.map(k=>{
              const Icon=navigatie.find(i=>i.href===`/dashboard/${k}`)!.icon;
              return <Link key={k} href={`/dashboard/${k}${query}`} className="flex items-center gap-3 border-b border-ink-200 py-3 last:border-none hover:underline"><Icon size={16}/><span className="mr-auto">{analyses[k].titel}</span><ChevronRight size={15}/></Link>;
            })}
            {id && !m.aantal && <p className="text-ink-600">Geen verdeling beschikbaar.</p>}
          </div>
        </section>
      </div>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">{id?m.titel:"Kengetallen"} <span className="text-sm font-normal text-ink-500">({getoond.length})</span></h2>
          <label className="relative min-w-0 basis-56 grow sm:max-w-72"><Search className={ZOEK_ICOON}/><input aria-label="Zoek in resultaten" type="search" value={zoek} onChange={e=>setZoek(e.target.value)} placeholder={id?"Zoek in de verdeling":"Zoek analyse of kengetal"} className={ZOEK_INPUT}/></label>
          <div className="w-36"><Select aria-label="Sorteren" defaultValue={volgorde} onValueChange={sorteer}><option value="waarde">{id?"Hoogste eerst":"Per analyse"}</option><option value="naam">Naam A–Z</option>{id && <option value="verschil">Grootste groei</option>}</Select></div>
          <button className={knop} disabled={!getoond.length} onClick={()=>download(`${id??"overzicht"}-${jaar}-${code}`,[ ["Analyse","Onderdeel","Eenheid",tijd,vorige,"Verschil"],...getoond.map(r=>[id?m.titel:titel,r.label,eenheid(r),r.waarde,r.vorig,r.waarde==null||r.vorig==null?null:Math.round((r.waarde-r.vorig)*100)/100]) ])}><Download size={15}/>CSV</button>
        </div>
        <div className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200">
          <div className="hidden grid-cols-[2fr_1fr_1fr_1fr] bg-ink-50 px-4 py-3 text-right text-xs font-medium text-ink-600 sm:grid"><span className="text-left">{id?"Onderdeel":"Analyse"}</span><span>Gekozen periode</span><span>Vorige periode</span><span>Verschil</span></div>
          {getoond.map(item=><div key={item.label} className="grid grid-cols-2 items-center gap-y-1 px-4 py-3 text-right sm:grid-cols-[2fr_1fr_1fr_1fr]">
            <span className="break-words text-left font-medium">{"href" in item?<Link className="hover:underline" href={item.href}>{item.label} <ArrowUpRight className="inline" size={13}/></Link>:item.label}</span>
            <span>{toon(item.waarde,eenheid(item))}</span><span className="text-left text-xs text-ink-600 sm:text-right sm:text-sm"><span className="sm:hidden">Eerder </span>{toon(item.vorig,eenheid(item))}</span>
            <span className="text-xs sm:text-sm">{verschil(item.waarde,item.vorig,eenheid(item))}</span>
          </div>)}
          {!getoond.length && <p className="p-6 text-center text-ink-600">{zoek?"Geen resultaten voor deze zoekterm.":"Geen gegevens in beide periodes."}</p>}
        </div>
      </section>
    </>}
  </div>;
}
