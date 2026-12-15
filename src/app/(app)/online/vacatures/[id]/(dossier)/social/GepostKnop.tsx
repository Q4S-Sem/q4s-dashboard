"use client";

import * as React from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";
import { markeerGepost } from "@/app/(app)/website/linkedin/actions";

/**
 * "Gepost" afvinken. Er gaat hiermee NIETS naar LinkedIn: dit hangt de tekst als
 * geplaatste post aan de vacature, zodat de studio hem naar het archief schuift
 * en hij meetelt in "Gepost deze maand". Plaatsen doe je zelf, met "Open
 * LinkedIn" ernaast — vandaar ook geen bevestigingsvenster: dit is een vinkje
 * over wat je al gedaan hebt, geen verzending.
 *
 * `markeerGepost` is een bestaande actie met losse argumenten (geen FormData),
 * dus hij wordt hier net als in de studio rechtstreeks aangeroepen.
 */
export function GepostKnop({
  vacatureId,
  tekst,
  gepostOp,
}: {
  vacatureId: string;
  /** De post zoals hij nu in beeld staat; die wordt vastgelegd. */
  tekst: string;
  /** Al afgevinkt? Dan de datum, anders null. */
  gepostOp: Date | null;
}) {
  const [bezig, start] = React.useTransition();
  const [fout, setFout] = React.useState(false);

  if (gepostOp) {
    return (
      <span
        title={`Al afgevinkt op ${formatDate(gepostOp)} — terugzetten kan in de LinkedIn-studio.`}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-emerald-700")}
      >
        <CheckCircle2 className="h-4 w-4" /> Gepost
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={bezig}
        title="Vastleggen dat deze post op LinkedIn staat (er wordt niets verstuurd)"
        onClick={() =>
          start(async () => {
            setFout(false);
            try {
              await markeerGepost(vacatureId, tekst);
            } catch {
              setFout(true);
            }
          })
        }
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Gepost
      </button>
      {fout && (
        <span className="text-[12px] font-semibold text-red-700">
          Afvinken is niet gelukt — probeer het nog een keer.
        </span>
      )}
    </>
  );
}
