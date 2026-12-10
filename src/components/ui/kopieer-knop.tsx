"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { buttonVariants } from "./button";

// Kopieerknop met terugkoppeling: "Gekopieerd" als het lukte, "Selecteer zelf"
// als de browser het klembord weigert (dan moet je het met de hand doen).
// Eén onderdeel, zodat kopiëren in de LinkedIn-studio en in het tabblad Tekst
// van een vacature precies hetzelfde werkt.

export async function kopieer(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function KopieerKnop({
  text,
  label,
  onDone,
  variant = "primary",
}: {
  text: string;
  label: string;
  /** Wordt aangeroepen als het kopiëren lukte (bv. om een stap af te vinken). */
  onDone?: () => void;
  variant?: "primary" | "outline";
}) {
  const [klaar, setKlaar] = React.useState<"" | "ok" | "fout">("");
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        const ok = await kopieer(text);
        setKlaar(ok ? "ok" : "fout");
        if (ok) onDone?.();
        setTimeout(() => setKlaar(""), 2000);
      }}
      className={buttonVariants({ variant, size: "sm" })}
    >
      {klaar === "ok" ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
      {klaar === "ok" ? "Gekopieerd" : klaar === "fout" ? "Selecteer zelf" : label}
    </button>
  );
}
