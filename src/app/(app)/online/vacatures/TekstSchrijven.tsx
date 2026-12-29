"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { schrijfWebsiteTekst, verversWebsite } from "../../website/actions";

// Voortgang van "AI schrijft de website-tekst". De kaartknoppen luisteren naar één
// window-event, zo delen "Alles schrijven" en de losse kaart dezelfde stand.

type Stand = "bezig" | "klaar" | "fout";
const EVENT = "website-tekst";
const meld = (id: string, stand: Stand, fout?: string) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, stand, fout } }));

async function schrijf(id: string): Promise<boolean> {
  meld(id, "bezig");
  const r = await schrijfWebsiteTekst(id);
  meld(id, r.ok ? "klaar" : "fout", r.ok ? undefined : r.fout);
  return r.ok;
}

/** De schrijfknop op één kaart. */
export function SchrijfKnop({ id }: { id: string }) {
  const router = useRouter();
  const [stand, setStand] = useState<Stand | null>(null);
  const [fout, setFout] = useState<string>();
  useEffect(() => {
    const op = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; stand: Stand; fout?: string }>).detail;
      if (d.id === id) {
        setStand(d.stand);
        setFout(d.fout);
      }
    };
    window.addEventListener(EVENT, op);
    return () => window.removeEventListener(EVENT, op);
  }, [id]);

  return (
    <>
      <button
        type="button"
        className={buttonVariants({ size: "sm" })}
        disabled={stand === "bezig" || stand === "klaar"}
        onClick={async () => {
          if (await schrijf(id)) {
            await verversWebsite();
            router.refresh();
          }
        }}
      >
        {stand === "bezig" ? <Loader2 className="animate-spin" /> : stand === "klaar" ? <CheckCircle2 /> : stand === "fout" ? <RotateCcw /> : <Sparkles />}
        {stand === "bezig" ? "AI schrijft…" : stand === "klaar" ? "Klaar" : stand === "fout" ? "Opnieuw" : "Schrijf met AI"}
      </button>
      {stand === "fout" && <p role="alert" className="order-last w-full text-[12px] text-red-700">Mislukt: {fout}</p>}
    </>
  );
}

/** Alle concepten laten schrijven, drie tegelijk, met een voortgangsbalk. */
export function AllesSchrijven({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [klaar, setKlaar] = useState(0);
  const [mislukt, setMislukt] = useState(0);
  const [bezig, setBezig] = useState(false);
  const [totaal, setTotaal] = useState(0);
  const gedaan = klaar + mislukt;

  async function start() {
    setBezig(true);
    setKlaar(0);
    setMislukt(0);
    setTotaal(ids.length);
    const rij = [...ids];
    // shortcut: drie tegelijk vanwege limiet en kosten van de AI, verhogen als het te traag voelt
    await Promise.all(
      Array.from({ length: Math.min(3, rij.length) }, async () => {
        for (let id = rij.shift(); id; id = rij.shift()) {
          if (await schrijf(id)) setKlaar((n) => n + 1);
          else setMislukt((n) => n + 1);
        }
      }),
    );
    setBezig(false);
    await verversWebsite();
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={start} disabled={bezig} className={buttonVariants({ variant: "outline", size: "sm" })}>
        {bezig ? <Loader2 className="animate-spin" /> : <Sparkles />} {bezig ? `${gedaan} van ${totaal}` : "Alles schrijven"}
      </button>
      {(bezig || gedaan > 0) && (
        <div className="order-last w-full">
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-200" role="progressbar" aria-label="Teksten geschreven" aria-valuemin={0} aria-valuemax={totaal} aria-valuenow={gedaan}>
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${totaal ? (gedaan / totaal) * 100 : 0}%` }} />
          </div>
          <p className="mt-1 text-[12px] text-ink-500">
            {klaar} klaar{mislukt > 0 && <span className="text-red-700"> · {mislukt} mislukt</span>}
          </p>
        </div>
      )}
    </>
  );
}
