"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, ArrowUp, ArrowRight, Maximize2, Minimize2, SquarePen, Copy, Search, Mail, FileText } from "lucide-react";
import type { AssistantReply, AssistantCandidate } from "@/lib/assistant";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { cn } from "@/lib/utils";

type Msg = {
  role: "user" | "assistant";
  text: string;
  route?: string | null;
  routeLabel?: string | null;
  results?: AssistantCandidate[];
};

const AVAIL_DOT: Record<string, string> = {
  BESCHIKBAAR: "bg-emerald-500",
  BINNENKORT: "bg-amber-500",
  NIET_BESCHIKBAAR: "bg-red-500",
  ONBEKEND: "bg-ink-300",
};


export const ASK_AI_EVENT = "q4s-ask-ai";
const examples = [
  [Search,"Zoek kandidaten","Welke lassers zijn nu beschikbaar?"],
  [Mail,"Maak een e-mail","Schrijf een korte uitnodiging voor een kennismakingsgesprek."],
  [FileText,"Schrijf een vacature","Maak een vacaturetekst voor een QA/QC-inspecteur. Vraag eerst wat je nog moet weten."],
] as const;

export function AskAi() {
  const [mode,setMode]=useState<"closed"|"full"|"small">("closed");
  const [input,setInput]=useState("");
  const [pending,setPending]=useState(false);
  const [messages,setMessages]=useState<Msg[]>([]);
  const [copied,setCopied]=useState<number|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const scroll=useRef<HTMLDivElement>(null);
  const full=mode==="full";
  useEffect(()=>{
    const open=()=>setMode("full");
    window.addEventListener(ASK_AI_EVENT,open);
    return ()=>window.removeEventListener(ASK_AI_EVENT,open);
  },[]);
  useEffect(()=>{
    const el=dialog.current!;
    if (mode==="closed") return;
    if (mode==="full") el.showModal(); else el.show();
    field.current?.focus({preventScroll:true});
    return ()=>el.close();
  },[mode]);
  useEffect(()=>{
    if(scroll.current) scroll.current.scrollTop=scroll.current.scrollHeight;
  },[messages,pending,mode]);

  async function ask() {
    const question=input.trim();
    if (!question || pending) return;
    const history=messages.slice(-8).map(({role,text})=>({role,text:text.slice(0,4000)}));
    setInput("");setPending(true);
    setMessages(m=>[...m,{role:"user",text:question}]);
    try {
      const res=await fetch("/api/assistent",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,ai:true,history}),redirect:"error"});
      if (!res.ok) throw new Error(String(res.status));
      const reply:AssistantReply=await res.json();
      setMessages(m=>[...m,{role:"assistant",text:reply.answer,route:reply.route,routeLabel:reply.routeLabel,results:reply.results}]);
    } catch (err) {
      setInput(v=>v || question);
      setMessages(m=>[...m,{role:"assistant",text:err instanceof Error && err.message==="401" ? "Je sessie is verlopen. Log opnieuw in." : "Geen antwoord ontvangen. Probeer het opnieuw."}]);
    } finally {setPending(false);}
  }
  return <dialog ref={dialog} aria-label="Q4S Assistent" onCancel={ev=>{ev.preventDefault();setMode(window.matchMedia("(width < 900px)").matches ? "closed" : "small");}}
    onKeyDown={ev=>{if(!full && ev.key==="Escape") setMode("closed");}}
    className={cn("no-print fixed m-0 max-h-none max-w-none flex-col overflow-hidden bg-white text-ink-900 open:flex",
      full ? "inset-0 h-dvh w-full" : "inset-auto right-2 bottom-2 max-[900px]:bottom-[var(--q4s-mobile-nav)] z-50 h-[min(38rem,85dvh)] w-[min(26rem,calc(100vw-1rem))] rounded-2xl border border-ink-200 shadow-xl")}>
    <header className="flex shrink-0 items-center gap-1 border-b border-ink-100 p-3 sm:px-5 [&_button]:rounded-xl [&_button]:p-2 [&_button]:hover:bg-ink-100">
      <img src="/logo/cv/q4s-logo.png" alt="Q4S Project Partners" width={900} height={652} className="mr-auto h-10 w-auto" />
      <button title="Nieuw gesprek" aria-label="Nieuw gesprek" disabled={pending} onClick={()=>{setMessages([]);setCopied(null);setInput("");field.current?.focus();}}><SquarePen size={18}/></button>
      <button className={full ? "max-[900px]:hidden" : undefined} aria-label={full?"Verkleinen":"Vergroten"} title={full?"Verkleinen":"Vergroten"} onClick={()=>setMode(full?"small":"full")}>{full?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button>
      <button aria-label="Sluiten" title="Sluiten" onClick={()=>setMode("closed")}><X size={19}/></button>
    </header>
    <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
      {!messages.length ? <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-6">
        <h2 className={cn("font-semibold tracking-tight",full?"text-3xl sm:text-4xl":"text-xl")}>Waar kan ik mee helpen?</h2>
        <div className={cn("mt-5 grid gap-2",full && "sm:grid-cols-3")}>
          {examples.map(([Icon,title,text])=><button key={title} onClick={()=>{setInput(text);field.current?.focus();}}
            className="flex items-center gap-3 rounded-2xl border border-ink-200 p-4 text-left text-sm font-medium hover:border-brand-300 hover:bg-brand-50"><Icon size={18} className="shrink-0 text-brand-600"/>{title}</button>)}
        </div>
      </div> : <div role="log" className="mx-auto max-w-3xl space-y-6 py-6 text-[15px] leading-7 [overflow-wrap:anywhere]">
        {messages.map((m,i)=><div key={i} className={m.role==="user"?"ml-auto w-fit max-w-[88%] rounded-2xl bg-ink-100 px-4 py-2.5":"space-y-3"}>
          <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.role === "assistant" && m.results && m.results.length > 0 && (
                    <div className="space-y-1.5">
                      {m.results.map((r) => (
                        <Link
                          key={r.id}
                          href={`/kandidaten/${r.id}`}
                          onClick={() => setMode("closed")}
                          className="block rounded-xl border border-ink-200 bg-white px-2.5 py-1.5 transition-colors hover:border-brand-300 hover:bg-brand-50"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                AVAIL_DOT[r.availability] ?? "bg-ink-300",
                              )}
                            />
                            <span className="truncate text-sm font-medium text-ink-900">{r.name}</span>
                          </div>
                          {(r.discipline || r.location || r.headline) && (
                            <p className="mt-0.5 truncate pl-4 text-xs text-ink-500">
                              {[r.discipline ? labelFor(DISCIPLINES, r.discipline) : null, r.location, r.headline]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" && m.route && (
                    <Link
                      href={m.route}
                      onClick={() => setMode("closed")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-ink-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-600"
                    >
                      {m.routeLabel ?? "Ga naar pagina"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
          {m.role==="assistant" && <button className="flex items-center gap-1.5 text-xs text-ink-500 hover:text-ink-900" onClick={async()=>{
            try {await navigator.clipboard.writeText(m.text);setCopied(i);} catch {setCopied(-1);}
          }}><Copy size={14}/>{copied===i?"Gekopieerd":copied===-1?"Selecteer de tekst om te kopiëren":"Kopiëren"}</button>}
        </div>)}
        {pending && <p role="status" className="text-sm text-ink-500">Antwoord maken…</p>}
      </div>}
    </div>
    <form data-no-guard data-no-persist className="mx-auto w-full max-w-[50rem] shrink-0 p-3 sm:p-4" onSubmit={ev=>{ev.preventDefault();ask();}}>
      <div className="rounded-2xl border border-ink-200 bg-white p-3 shadow-sm focus-within:border-brand-400">
        <textarea ref={field} rows={2} maxLength={4000} value={input} onChange={ev=>setInput(ev.target.value)} aria-label="Bericht aan Q4S Assistent"
          placeholder="Stel een vraag of beschrijf wat je wilt maken…"
          className="block max-h-[24dvh] w-full resize-none bg-transparent px-1 text-base outline-none [field-sizing:content]"
          onKeyDown={ev=>{if(ev.key==="Enter" && !ev.shiftKey && !ev.nativeEvent.isComposing){ev.preventDefault();ask();}}}/>
        <div className="mt-2 flex justify-end">
          <button aria-label="Versturen" disabled={pending || !input.trim()} className="rounded-xl bg-brand-600 p-2.5 text-white disabled:opacity-30"><ArrowUp size={19}/></button>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-ink-500">AI gebruikt je vraag, recente chat en toegestane tellingen. Controleer concepten vóór gebruik.</p>
    </form>
  </dialog>;
}
