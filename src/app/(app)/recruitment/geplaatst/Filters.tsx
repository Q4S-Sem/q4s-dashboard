"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/select";

export function Filters({jaar, periode, medewerkers, gekozen, huidig}: {
  jaar:number; periode:string; medewerkers?:{id:string;firstName:string;lastName:string}[];
  gekozen?:string; huidig:number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function filter(key:"jaar"|"periode"|"medewerker", value:string) {
    const params = new URLSearchParams({jaar:String(jaar), periode});
    if (gekozen) params.set("medewerker", gekozen);
    if (value) params.set(key, value);
    else params.delete(key);
    start(() => router.replace(`/recruitment/geplaatst?${params}`, {scroll:false}));
  }
  const jaren = Array.from({length:100}, (_,i)=>2000+i).sort((a,b)=>Math.abs(a-huidig)-Math.abs(b-huidig));
  return <fieldset aria-label="Plaatsingen filteren" aria-busy={pending} disabled={pending}
    className="flex min-w-0 flex-wrap items-end gap-2 text-sm disabled:opacity-60 [&_button]:h-10 [&_button]:rounded-xl">
    {medewerkers && <div className="min-w-0 basis-full space-y-1 sm:basis-60">
      <label className="sr-only" htmlFor="recruiter">Recruiter</label>
      <Select id="recruiter" name="medewerker" defaultValue={gekozen ?? ""} onValueChange={v=>filter("medewerker",v)}>
        <option value="">Mijn plaatsingen</option>
        {medewerkers.map(m=><option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
      </Select>
    </div>}
    <div className="w-28 space-y-1 sm:w-28">
      <label className="sr-only" htmlFor="werkjaar">Jaar</label>
      <Select id="werkjaar" name="jaar" defaultValue={String(jaar)} onValueChange={v=>filter("jaar",v)}>
        {jaren.map(y=><option key={y} value={String(y)}>{y}</option>)}
      </Select>
    </div>
    <div className="min-w-32 flex-1 space-y-1 sm:max-w-44">
      <label className="sr-only" htmlFor="werkperiode">Periode</label>
      <Select id="werkperiode" name="periode" defaultValue={periode} onValueChange={v=>filter("periode",v)}>
        <option value="jaar">Heel jaar</option>
        {[1,2,3,4].map(q=><option key={q} value={`Q${q}`}>Kwartaal {q}</option>)}
        {Array.from({length:12},(_,m)=><option key={m} value={String(m+1).padStart(2,"0")}>{new Date(jaar,m,1).toLocaleString("nl-NL",{month:"long"})}</option>)}
      </Select>
    </div>
  </fieldset>;
}