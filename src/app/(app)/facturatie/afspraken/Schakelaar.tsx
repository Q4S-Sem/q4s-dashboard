"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Power } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DIALOOG, dialoogIcoon } from "@/components/ui/dialoog";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { schakelStand } from "@/lib/plaatsing-schakelaar";
import { cn } from "@/lib/utils";
import { schakelPersoon, type SchakelState } from "./actions";

type Props = { id: string; naam: string; startDate: string; endDate: string | null; vandaag: string; echt: boolean };

/** Aan/uit in de facturatie. Vraagt altijd naar de datum, zodat duidelijk is welke weken nog meetellen. */
export function Schakelaar({ id, naam, startDate, endDate, vandaag, echt }: Props) {
  const [open, setOpen] = React.useState(false);
  const { aan, tekst } = schakelStand(startDate, endDate, vandaag);

  return (
    // De rij eronder is klikbaar, en kliks in het venster borrelen via React ook naar de rij.
    <span onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-2 text-left">
      <button
        type="button"
        role="switch"
        aria-checked={aan}
        aria-label={`${naam} in de facturatie`}
        disabled={!echt}
        title={echt ? (aan ? "Uitschakelen" : "Weer inschakelen") : "In Testmodus wordt er niets bewaard."}
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-md py-1 text-[13px] font-semibold text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", aan ? "bg-emerald-600" : "bg-ink-300")}>
          <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", aan ? "left-[18px]" : "left-0.5")} />
        </span>
        {aan ? "Aan" : "Uit"}
      </button>
      {tekst && <span className="text-[12px] whitespace-nowrap text-ink-500">{tekst}</span>}
      {open && createPortal(<Venster id={id} naam={naam} aan={aan} endDate={endDate} vandaag={vandaag} sluit={() => setOpen(false)} />, document.body)}
    </span>
  );
}

function Venster({ id, naam, aan, endDate, vandaag, sluit }: { id: string; naam: string; aan: boolean; endDate: string | null; vandaag: string; sluit: () => void }) {
  const [state, action] = React.useActionState<SchakelState, FormData>(schakelPersoon, {});
  const annuleer = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (state.klaar) sluit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- alleen na een geslaagde keer opslaan
  }, [state.klaar]);
  React.useEffect(() => {
    annuleer.current?.focus({ preventScroll: true });
    const toets = (e: KeyboardEvent) => e.key === "Escape" && sluit();
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- eenmalig bij openen
  }, []);

  return (
    <div className={DIALOOG.laag}>
      <div className={DIALOOG.achter} aria-hidden onClick={sluit} />
      <div role="dialog" aria-modal="true" aria-labelledby="schakel-titel" className={DIALOOG.paneel}>
        <span className={dialoogIcoon("amber")}><Power /></span>
        <h2 id="schakel-titel" className={DIALOOG.titel}>{aan ? `${naam} uitschakelen?` : `${naam} weer inschakelen?`}</h2>
        <p className={DIALOOG.uitleg}>
          {aan
            ? "Na zijn laatste werkdag verwachten we geen timesheet of factuur meer. Eerdere weken blijven gewoon staan om te factureren, en zijn afspraken blijven bewaard."
            : "Hij gaat verder met dezelfde klant en tarieven. De weken dat hij uit stond, komen op “niet gewerkt”."}
        </p>
        <form action={action} data-no-persist className="contents">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="aan" value={aan ? "0" : "1"} />
          <div className="col-start-2 mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={aan ? "Laatste werkdag" : "Eerste werkdag"} htmlFor="schakel-datum" required>
              <DateInput id="schakel-datum" name="datum" defaultValue={aan ? (endDate ?? vandaag) : vandaag} required />
            </Field>
            {!aan && (
              <Field label="Laatste werkdag" htmlFor="schakel-tot" hint="Als je die al weet: daarna gaat hij vanzelf uit.">
                <DateInput id="schakel-tot" name="tot" />
              </Field>
            )}
          </div>
          {state.fout && <p role="alert" className="col-start-2 mt-3 text-[13px] font-medium text-red-700">{state.fout}</p>}
          <div className={DIALOOG.knoppen}>
            <button ref={annuleer} type="button" onClick={sluit} className={buttonVariants({ variant: "outline", size: "md" })}>Annuleren</button>
            <SubmitButton size="md" pendingLabel="Bezig…">{aan ? "Uitschakelen" : "Inschakelen"}</SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
