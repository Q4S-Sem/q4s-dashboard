"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FolderSync, Lightbulb, Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { kennisPlek } from "@/lib/kennis";
import { bekendeBestanden, bewaarBestanden, breinBijgewerkt, onthoud } from "./actions";
import { leesTekst } from "./kennis-lezen";

const PER_KEER = 6;

/** Kies de OneDrive-map; alleen nieuwe en gewijzigde bestanden worden gelezen. */
export function MapBijwerken() {
  const router = useRouter();
  const kiezer = useRef<HTMLInputElement>(null);
  const [stand, setStand] = useState<{ bezig: boolean; gedaan: number; totaal: number; melding: string; mislukt: string[] } | null>(null);

  async function werkBij(lijst: File[]) {
    setStand({ bezig: true, gedaan: 0, totaal: 0, melding: "Kijken wat er nieuw is…", mislukt: [] });
    const mislukt: string[] = [];
    let gedaan = 0;
    try {
      const bekend = new Map((await bekendeBestanden()).map((b) => [b.pad, b]));
      const mag = lijst.flatMap((f) => {
        const plek = kennisPlek(f.webkitRelativePath);
        return plek ? [{ f, pad: plek.pad }] : [];
      });
      const nieuw = mag.filter(({ f, pad }) => {
        const b = bekend.get(pad);
        return !b || (b.gewijzigd !== -1 && (b.gewijzigd !== f.lastModified || b.grootte !== f.size));
      });
      for (let i = 0; i < nieuw.length; i += PER_KEER) {
        setStand({ bezig: true, gedaan, totaal: nieuw.length, melding: `${gedaan} van ${nieuw.length} gelezen`, mislukt: [...mislukt] });
        const groep = nieuw.slice(i, i + PER_KEER);
        const gelezen = await Promise.all(
          groep.map(async ({ f, pad }) => {
            try {
              return { pad, tekst: await leesTekst(f), gewijzigd: f.lastModified, grootte: f.size };
            } catch {
              mislukt.push(pad);
              return null;
            }
          }),
        );
        mislukt.push(...(await bewaarBestanden(gelezen.filter((g) => g !== null))).mislukt);
        gedaan += groep.length;
      }
      const goed = nieuw.length - mislukt.length;
      const melding = !mag.length
        ? "In deze map staat niets voor het brein. Kies de map Q4S, of daarin #Q4S of #Finance."
        : nieuw.length
          ? `${goed} bestanden bijgewerkt, ${mag.length - nieuw.length} waren al actueel.`
          : `Alles was al actueel (${mag.length} bestanden).`;
      setStand({ bezig: false, gedaan, totaal: nieuw.length, melding, mislukt });
    } catch {
      setStand({ bezig: false, gedaan, totaal: 0, melding: "Gestopt door een fout. Kies de map opnieuw; wat klaar is, wordt overgeslagen.", mislukt });
    }
    await breinBijgewerkt();
    router.refresh();
  }

  return (
    <>
      <input
        ref={(el) => {
          kiezer.current = el;
          el?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        hidden
        aria-label="OneDrive-map"
        onChange={(e) => {
          const lijst = [...(e.target.files ?? [])];
          e.target.value = "";
          if (lijst.length) void werkBij(lijst);
        }}
      />
      <button type="button" disabled={stand?.bezig} onClick={() => kiezer.current?.click()} className={buttonVariants({ variant: "outline" })}>
        {stand?.bezig ? <Loader2 className="animate-spin" /> : <FolderSync />} OneDrive-map bijwerken
      </button>
      {stand && (
        <div role="status" data-klaar={!stand.bezig} className="order-last w-full rounded-xl border border-ink-200 p-4 text-[13px] text-ink-700">
          {stand.bezig && (
            <div className="mb-2 h-2 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${stand.totaal ? (stand.gedaan / stand.totaal) * 100 : 0}%` }} />
            </div>
          )}
          {stand.melding} {stand.bezig && "Laat dit scherm open."}
          {stand.mislukt.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer font-medium text-amber-700">{stand.mislukt.length} niet gelezen</summary>
              <ul className="mt-1 max-h-48 overflow-y-auto">{stand.mislukt.map((m) => <li key={m} className="[overflow-wrap:anywhere]">{m}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </>
  );
}

export function Onthouden({ open: begin }: { open: boolean }) {
  const [open, setOpen] = useState(begin);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants()}>
        <Lightbulb /> Iets onthouden
      </button>
      {open && (
        <ZijPaneel titel="Iets onthouden" sub="Een afspraak of weetje dat nergens in een bestand staat" icoon={<Lightbulb className="mt-1 h-5 w-5 text-ink-500" />} sluit={() => setOpen(false)}>
          <form action={onthoud} className="space-y-4 @3xl:col-span-2">
            <Field label="Waar gaat het over?" htmlFor="titel">
              <Input id="titel" name="titel" required maxLength={200} placeholder="Bijv. Facturen naar Huisman" />
            </Field>
            <Field label="Wat moet het brein weten?" htmlFor="tekst" hint="Geen wachtwoorden of BSN.">
              <Textarea id="tekst" name="tekst" rows={10} required placeholder="Bijv. altijd het PO-nummer vermelden, anders komt de factuur terug." />
            </Field>
            <SubmitButton className="w-full" pendingLabel="Opslaan…">Opslaan</SubmitButton>
          </form>
        </ZijPaneel>
      )}
    </>
  );
}

/** De vraag met de gevonden bronnen op het klembord, om in Claude te plakken. */
export function KopieerVoorClaude({ tekst }: { tekst: string }) {
  const [stand, setStand] = useState<"" | "ok" | "fout">("");
  return (
    <button
      type="button"
      className={buttonVariants({ variant: "outline", size: "sm" })}
      onClick={() => navigator.clipboard.writeText(tekst).then(() => setStand("ok"), () => setStand("fout"))}
    >
      {stand === "ok" ? <Check /> : <Copy />} {stand === "ok" ? "Gekopieerd, plak in Claude" : stand === "fout" ? "Kopiëren lukte niet" : "Kopieer voor Claude"}
    </button>
  );
}
