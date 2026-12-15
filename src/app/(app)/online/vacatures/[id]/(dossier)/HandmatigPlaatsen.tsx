"use client";

import { useState } from "react";
import { KANALEN } from "@/lib/vacature-teksten";
import { KopieerKnop } from "@/components/ui/kopieer-knop";
import { Textarea } from "@/components/ui/field";
import { buttonVariants } from "@/components/ui/button";

export function HandmatigPlaatsen({ tekst }: { tekst: string }) {
  const [concept, setConcept] = useState<Record<string, string>>({});
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {KANALEN.filter(k => "open" in k).map(k => {
        const inhoud = concept[k.id] ?? tekst;
        return (
          <section key={k.id} id={k.id} className="space-y-3 rounded-lg border border-ink-200 p-4">
            <label htmlFor={`post-${k.id}`} className="font-bold">{k.label}</label>
            <p className="text-xs text-ink-600">Pas de tekst aan, kopieer en plaats zelf. Wijzigingen blijven tot je deze pagina verlaat.</p>
            <Textarea id={`post-${k.id}`} rows={5} value={inhoud} onChange={e => setConcept({ ...concept, [k.id]: e.target.value })} />
            <div className="flex flex-wrap items-center gap-2">
              <span className={inhoud.length > k.max ? "text-red-700" : "text-ink-500"}>{inhoud.length}/{k.max}</span>
              <KopieerKnop text={inhoud} label="Kopieer" variant="outline" />
              <a href={k.open} target="_blank" rel="noreferrer" className={buttonVariants({size:"sm"})}>Open {k.label}</a>
            </div>
          </section>
        );
      })}
    </div>
  );
}
