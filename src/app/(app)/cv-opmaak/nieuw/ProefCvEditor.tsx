"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, FileUp, Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { CvAfzender } from "@/lib/cv-doc";
import { cvWerkVan, type CvWerk } from "@/lib/cv-layout";
import type { CvSectionKey } from "@/lib/cv-template";
import { CV_PROEF_MELDING, CV_PROEF_SLEUTEL, leesProefCv } from "@/lib/cv-proef";
import { CvEditor } from "@/app/(app)/cv-opmaak/[id]/CvEditor";

/**
 * Het uitgelezen CV uit sessionStorage in de editor zetten.
 *
 * Waarom via de browser en niet via de server: in v2 mag er niets opgeslagen
 * worden (zie ALLEEN_LEZEN in src/proxy.ts). De uitlees-route geeft het CV-JSON
 * terug aan de pagina, die het in sessionStorage zet en hierheen stuurt. Het
 * blijft dus in dit ene tabblad: ververs is prima, tabblad dicht is weg.
 *
 * sessionStorage is onbetrouwbare invoer (je kunt er zelf in typen), dus
 * {@link leesProefCv} leest het terug met hetzelfde Zod-schema als de AI-uitvoer.
 */

type Stand =
  | { fase: "laden" }
  | { fase: "leeg" }
  | { fase: "klaar"; werk: CvWerk; bron: string | null; uitgelezen: string };

export function ProefCvEditor({
  secties,
  afzender,
  accent,
  logoSrc,
}: {
  secties: CvSectionKey[];
  afzender: CvAfzender;
  accent: string;
  logoSrc: string | null;
}) {
  const [stand, setStand] = React.useState<Stand>({ fase: "laden" });

  // Pas na het renderen: tijdens server-rendering bestaat sessionStorage niet.
  React.useEffect(() => {
    const proef = leesProefCv(
      typeof window === "undefined" ? null : window.sessionStorage.getItem(CV_PROEF_SLEUTEL),
    );
    if (!proef) {
      setStand({ fase: "leeg" });
      return;
    }
    setStand({
      fase: "klaar",
      // Anoniem AAN, net als bij een opgeslagen profiel (CvProfile.anonymize
      // staat standaard aan): de opdrachtgever mag de kandidaat niet buiten Q4S
      // om benaderen. Uit kan met één klik in de rail. Geen pasfoto: die zit in
      // het dossier van een kandidaat, en dit CV hoort (nog) bij niemand.
      werk: cvWerkVan(proef.cv, true, false, secties),
      bron: proef.bron,
      uitgelezen: proef.uitgelezen ?? new Date().toISOString(),
    });
    // De secties veranderen niet tijdens het bewerken; opnieuw inlezen zou de
    // bewerkingen van de gebruiker weggooien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (stand.fase === "laden") {
    return (
      <div className="grid min-h-[60vh] place-items-center text-[13px] text-ink-500">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Het uitgelezen CV wordt geopend…
        </span>
      </div>
    );
  }

  if (stand.fase === "leeg") {
    return (
      <div className="mx-auto max-w-[560px] px-6 py-16 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-[12px] bg-ink-100 text-ink-400">
          <FileUp className="h-5 w-5" />
        </span>
        <h1 className="mt-3 text-[20px] font-bold tracking-[-0.02em] text-ink-900">
          Er staat geen uitgelezen CV klaar
        </h1>
        <p className="mt-1.5 text-[13.5px] text-ink-500">
          {CV_PROEF_MELDING}: een uitgelezen CV blijft alleen in het tabblad waarin je het hebt
          geüpload. Is dit tabblad gesloten geweest, zet het CV er dan opnieuw in.
        </p>
        <Link href="/cv-opmaak" className={`${buttonVariants({ className: "mt-4" })}`}>
          <ArrowLeft className="h-4 w-4" /> Naar CV opmaak
        </Link>
      </div>
    );
  }

  return (
    <CvEditor
      begin={stand.werk}
      profiel={{
        // Null = nergens opgeslagen; de editor laat dan de proefmodus-tekst zien
        // en biedt geen "opgeslagen" PDF/Word-versie aan.
        id: null,
        bijgewerkt: stand.uitgelezen,
        bron: stand.bron,
        kandidaatId: null,
        kandidaatNaam: null,
      }}
      afzender={afzender}
      kandidaat={null}
      accent={accent}
      logoSrc={logoSrc}
      fotoUrl={null}
    />
  );
}
