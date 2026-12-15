"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowLeft, Check, Eye, EyeOff, FileType2, Image as ImageIcon, Languages,
  Loader2, Lock, Plus, Redo2, Trash2, Undo2, User,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Pil } from "@/components/ui/lijst";
import { cvDocVan, cvFileName, type CvAfzender } from "@/lib/cv-doc";
import { maakCvPdfInBrowser, haalPasfoto } from "@/lib/cv-pdf-browser";
import {
  CV_CONTACT, cvOpslaanData, klusRegel, sectieAantal, toonAlleFuncties, toonFunctie,
  weggelatenSecties, wisselSectie, wisselTaal,
  type CvWerk,
} from "@/lib/cv-layout";
import { CV_TALEN, cvLabels } from "@/lib/cv-taal";
import { deleteCvProfile, saveCvProfile } from "../actions";
import { CV_PROEF_MELDING } from "@/lib/cv-proef";
import { CvVel, SECTIE_LABELS } from "./CvVel";

/**
 * DE EDITOR — "live aanpassen vóór we hem goedkeuren" (eigenaar, 2026-12-13).
 *
 * Je werkt op het A4-vel zelf (zie CvVel.tsx) en klikt daarna rechtsboven op
 * "Goedkeuren & PDF". Drie dingen die de vorm hier verklaren:
 *
 * 1. BEWERKEN GEBEURT IN DE BROWSER, OPSLAAN IS EEN APARTE KLIK. Elke
 *    toetsaanslag meteen wegschrijven zou de map volzetten met halve zinnen, dus
 *    het vel is een werkkopie: "Opslaan in map" legt hem met `saveCvProfile` vast.
 *    Wat er dan heen gaat staat in `cvOpslaanData` (cv-layout.ts) — mét de
 *    verborgen functies, anders raakt een kandidaat werkervaring kwijt.
 *    "Goedgekeurd zetten" bestaat niet: model CvProfile heeft geen statusveld, en
 *    een knop die niets vastlegt is erger dan geen knop. Goedkeuren ís de PDF.
 *
 * 2. DE PDF KOMT UIT DEZELFDE RENDERER ALS DE SERVER. pdf-lib draait ook in de
 *    browser, dus `renderCvPdf()` wordt hier letterlijk met dezelfde
 *    Inter-bestanden en hetzelfde logo aangeroepen (zie cv-pdf-browser.ts). Een
 *    tweede, HTML-gebaseerde route (`window.print()`) zou een ánder document
 *    opleveren: andere regelafbreking, geen controle over de paginavulling, en
 *    afhankelijk van de printerinstellingen van wie er toevallig achter zit.
 *
 * 3. CTRL+Z IS ÉÉN LIJST. Elke bewerking geeft een nieuw `CvWerk`-object terug
 *    (zie cv-layout.ts); de editor bewaart er hooguit {@link STAPPEN} van.
 *
 * 4. NEDERLANDS OF ENGELS, MET BEHOUD VAN ALLEBEI. De taalknop in de rail (zie
 *    {@link Taalkeuze}) zet élke vaste tekst van het document om (cv-taal.ts) en
 *    parkeert de teksten van de taal die je verlaat (`wisselTaal`). Vertalen doet
 *    de recruiter zelf op het vel: voor een Engels CV gaat er niets extra's naar
 *    een AI- of vertaaldienst. Wat de map in gaat is altijd het Nederlandse CV —
 *    model CvProfile heeft geen taalkolom, en net als bij "Goedgekeurd zetten"
 *    bouwen we geen knop die stilletjes iets anders doet dan hij zegt.
 */

/** Zoveel stappen terug; meer dan dit heeft nog nooit iemand nodig gehad. */
const STAPPEN = 60;

type Weergave = "vel" | "pdf";

export type CvEditorProfiel = {
  /**
   * Null = een net uitgelezen CV dat nergens staat (proefmodus, `/cv-opmaak/nieuw`).
   * Dan zijn er ook geen "opgeslagen" PDF/Word-versies om naast te leggen.
   */
  id: string | null;
  bijgewerkt: string;
  bron: string | null;
  kandidaatId: string | null;
  kandidaatNaam: string | null;
};

export function CvEditor({
  begin,
  profiel,
  afzender,
  kandidaat,
  accent,
  logoSrc,
  fotoUrl,
  opgeslagen,
}: {
  begin: CvWerk;
  profiel: CvEditorProfiel;
  afzender: CvAfzender;
  /** Eigen contactgegevens van de kandidaat; verschijnen alleen op een CV op naam. */
  kandidaat: { email: string | null; phone: string | null; linkedinUrl: string | null } | null;
  accent: string;
  logoSrc: string | null;
  fotoUrl: string | null;
  /** Net terug van "Opslaan in map" (?opgeslagen=1). */
  opgeslagen?: boolean;
}) {
  // De geschiedenis ZELF is de state — lijst én waar we erin staan, in één
  // object, want anders kan een bewerking de twee uit de pas laten lopen.
  const [hist, setHist] = React.useState<{ lijst: CvWerk[]; i: number }>({ lijst: [begin], i: 0 });
  const [weergave, setWeergave] = React.useState<Weergave>("vel");
  const werk = hist.lijst[hist.i];

  const pas = React.useCallback((f: (w: CvWerk) => CvWerk) => {
    setHist(({ lijst, i }) => {
      const nieuw = f(lijst[i]);
      // De bewerkingen in cv-layout.ts geven hetzelfde object terug als er
      // niets te doen viel (knop aan de rand van een lijst).
      if (nieuw === lijst[i]) return { lijst, i };
      // Verder bewerken ná een Ctrl+Z gooit de teruggedraaide stappen weg, net
      // als in elk ander programma.
      const tot = [...lijst.slice(0, i + 1), nieuw].slice(-STAPPEN);
      return { lijst: tot, i: tot.length - 1 };
    });
  }, []);

  const terug = React.useCallback(
    () => setHist(({ lijst, i }) => ({ lijst, i: Math.max(0, i - 1) })),
    [],
  );
  const vooruit = React.useCallback(
    () => setHist(({ lijst, i }) => ({ lijst, i: Math.min(lijst.length - 1, i + 1) })),
    [],
  );

  // Ctrl+Z / Ctrl+Shift+Z werken overal op de pagina, óók met de cursor in een
  // tekstveld: eerst de focus eruit (zodat de laatste letters nog in de state
  // landen), dan een stap terug.
  React.useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const z = e.key.toLowerCase() === "z";
      const y = e.key.toLowerCase() === "y";
      if (!z && !y) return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      if (y || e.shiftKey) vooruit();
      else terug();
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, [terug, vooruit]);

  const doc = React.useMemo(
    () =>
      cvDocVan(
        { data: werk.data, verborgen: werk.verborgen, anonymize: werk.anoniem, taal: werk.taal },
        afzender,
        kandidaat,
      ),
    [werk, afzender, kandidaat],
  );

  // --- de PDF ---------------------------------------------------------------

  /** De downloadknop is bezig … */
  const [bezig, setBezig] = React.useState(false);
  /** … en los daarvan wordt het voorbeeld ververst; die twee lopen door elkaar. */
  const [voorbeeldBezig, setVoorbeeldBezig] = React.useState(false);
  const [fout, setFout] = React.useState<string | null>(null);
  const [voorbeeld, setVoorbeeld] = React.useState<{ url: string; paginas: number } | null>(null);

  const maakPdf = React.useCallback(async (): Promise<Uint8Array> => {
    const toonFoto = werk.foto && !werk.anoniem;
    return maakCvPdfInBrowser(doc, {
      accent,
      showLogo: logoSrc !== null,
      showPhoto: toonFoto,
      photo: toonFoto ? await haalPasfoto(fotoUrl) : null,
      volgorde: werk.secties,
    });
  }, [doc, accent, logoSrc, fotoUrl, werk.foto, werk.anoniem, werk.secties]);

  /** Goedkeuren & PDF: dezelfde bytes die de server zou maken, maar dan van nu. */
  const download = async () => {
    setBezig(true);
    setFout(null);
    try {
      const url = URL.createObjectURL(pdfBlob(await maakPdf()));
      const a = document.createElement("a");
      a.href = url;
      a.download = cvFileName(doc, "pdf");
      a.click();
      // Even wachten: Chrome leest de blob pas ná de klik uit.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setFout("De PDF kon niet gemaakt worden. Ververs de pagina en probeer het nog een keer.");
    } finally {
      setBezig(false);
    }
  };

  // Het echte voorbeeld: de PDF zelf, opnieuw gemaakt zodra je iets wijzigt.
  // Alleen als je dat tabblad open hebt staan — anders maak je bij elke
  // toetsaanslag een document dat niemand bekijkt.
  //
  // De vorige blob wordt pas vrijgegeven als de nieuwe klaar is: anders kijk je
  // tussendoor naar een leeg kader.
  const laatsteUrl = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (weergave !== "pdf") return;
    let weg = false;
    setVoorbeeldBezig(true);
    maakPdf()
      .then(async (bytes) => {
        const { PDFDocument } = await import("pdf-lib");
        const paginas = (await PDFDocument.load(bytes)).getPageCount();
        if (weg) return;
        const url = URL.createObjectURL(pdfBlob(bytes));
        if (laatsteUrl.current) URL.revokeObjectURL(laatsteUrl.current);
        laatsteUrl.current = url;
        setVoorbeeld({ url, paginas });
      })
      .catch(() => setFout("Het voorbeeld kon niet gemaakt worden."))
      .finally(() => {
        if (!weg) setVoorbeeldBezig(false);
      });
    return () => {
      weg = true;
    };
  }, [weergave, maakPdf]);

  // De laatste blob opruimen als je de editor verlaat.
  React.useEffect(
    () => () => {
      if (laatsteUrl.current) URL.revokeObjectURL(laatsteUrl.current);
    },
    [],
  );

  // --- scherm ---------------------------------------------------------------

  const naam = doc.displayName || "Kandidaat";
  /** Een net uitgelezen CV: niet bewaard, dus ook geen opgeslagen versie ernaast. */
  const proef = profiel.id === null;

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-start gap-3 px-6 pt-5 pb-3">
        <div className="min-w-0 flex-1">
          <Link
            href="/cv-opmaak"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-500 hover:text-ink-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Terug naar CV opmaak
          </Link>
          <h1 className="mt-1 truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{naam}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-500">
            <span>Klik op het vel en typ. Ctrl+Z maakt ongedaan.</span>
            {profiel.kandidaatId && profiel.kandidaatNaam && (
              <Link href={`/kandidaten/${profiel.kandidaatId}`} className="inline-flex items-center gap-1 hover:text-ink-900">
                <User className="h-3.5 w-3.5" /> {profiel.kandidaatNaam}
              </Link>
            )}
            {profiel.bron && <span>· uit {profiel.bron}</span>}
            <span>
              · {proef ? "uitgelezen" : "bijgewerkt"} {formatDate(profiel.bijgewerkt)}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={terug}
            disabled={hist.i === 0}
            title="Ongedaan maken (Ctrl+Z)"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "disabled:opacity-30")}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={vooruit}
            disabled={hist.i >= hist.lijst.length - 1}
            title="Opnieuw (Ctrl+Shift+Z)"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "disabled:opacity-30")}
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={download}
            disabled={bezig}
            className={cn(buttonVariants({ size: "sm" }), "ml-1")}
          >
            {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Goedkeuren &amp; PDF
          </button>
        </div>
      </div>

      {/* Wat er met je wijzigingen gebeurt: bij een proef-CV niets, anders pas
          zodra je op "Opslaan in map" klikt. */}
      <div className="px-6 pb-3">
        {opgeslagen && (
          <p className="mb-2 flex items-start gap-2 rounded-sm border border-emerald-300 bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-900">
            <Check className="mt-0.5 h-4 w-4 shrink-0" />
            Opgeslagen in de map — het Nederlandse CV. De sectievolgorde, de taalkeuze en de
            pasfoto-keuze horen bij dit vel en gaan niet mee.
          </p>
        )}
        <p className="flex items-start gap-2 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {proef ? (
            <span>
              <strong className="font-semibold">{CV_PROEF_MELDING}.</strong> Dit CV is net uitgelezen en
              staat alleen in dit tabblad: sluit je het, dan is het weg. Pas het aan en klik op
              “Goedkeuren &amp; PDF” — dat is het eindresultaat.
            </span>
          ) : (
            <span>
              Je wijzigingen staan in dit tabblad tot je ze met “Opslaan in map” vastlegt.
              “Goedkeuren &amp; PDF” geeft je precies dit CV als PDF, opgeslagen of niet.
            </span>
          )}
        </p>
        {/* Engels CV: de PDF is het eindproduct, de map blijft Nederlands. */}
        {werk.taal === "en" && (
          <p className="mt-2 flex items-start gap-2 rounded-sm border border-ink-200 bg-ink-50 px-3 py-2 text-[12.5px] text-ink-700">
            <Languages className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            <span>
              Download je Engelse versie via “Goedkeuren &amp; PDF” voordat je vertrekt.
              In de map wordt alleen de Nederlandse versie bewaard.
            </span>
          </p>
        )}
        {fout && (
          <p className="mt-2 rounded-sm border border-red-300 bg-red-50 px-3 py-2 text-[12.5px] text-red-900">{fout}</p>
        )}
      </div>

      {/* Links het vel (of de PDF), rechts de rail. */}
      <div className="grid items-start gap-4 border-t border-ink-100 px-6 py-5 xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex rounded-lg border border-ink-200 p-0.5">
              {(["vel", "pdf"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setWeergave(v)}
                  aria-pressed={weergave === v}
                  className={cn(
                    "h-7 rounded-[6px] px-2.5 text-[12.5px] font-semibold",
                    weergave === v ? "bg-ink-900 text-white" : "text-ink-600 hover:text-ink-900",
                  )}
                >
                  {v === "vel" ? "Bewerken" : "Zo wordt de PDF"}
                </button>
              ))}
            </div>
            <p className="flex items-center gap-1.5 text-[11.5px] text-ink-400">
              {weergave === "vel"
                ? "Het vel is op ware grootte (A4). De stippellijn is een indicatie van de paginagrens."
                : `Dit is het document zelf${voorbeeld ? ` — ${voorbeeld.paginas} pagina${voorbeeld.paginas === 1 ? "" : "'s"}` : ""}.`}
              {voorbeeldBezig && weergave === "pdf" && <Loader2 className="h-3 w-3 animate-spin" />}
            </p>
          </div>

          {weergave === "vel" ? (
            <div className="overflow-x-auto bg-ink-100 p-4">
              <CvVel werk={werk} doc={doc} accent={accent} logoSrc={logoSrc} fotoUrl={fotoUrl} pas={pas} />
            </div>
          ) : (
            <div className="bg-ink-100 p-4">
              {voorbeeld ? (
                <iframe
                  src={`${voorbeeld.url}#toolbar=0&navpanes=0&view=FitH`}
                  title={`Het Q4S-CV van ${naam} als PDF`}
                  className="h-[900px] w-full border border-ink-200 bg-white"
                />
              ) : (
                <div className="grid h-[900px] place-items-center text-[13px] text-ink-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> De PDF wordt gemaakt…
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <Rail
          werk={werk}
          pas={pas}
          profielId={profiel.id}
          fotoUrl={fotoUrl}
          onPdf={download}
          bezig={bezig}
        />
      </div>
    </div>
  );
}

/** De PDF-bytes als blob. Kopie, want een losse buffer leest fijner dan een view. */
function pdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/pdf" });
}

// ---------------------------------------------------------------------------
// De rail rechts
// ---------------------------------------------------------------------------

function Rail({
  werk,
  pas,
  profielId,
  fotoUrl,
  onPdf,
  bezig,
}: {
  werk: CvWerk;
  pas: (f: (w: CvWerk) => CvWerk) => void;
  /** Null bij een proef-CV: er is dan geen opgeslagen versie om te openen. */
  profielId: string | null;
  fotoUrl: string | null;
  onPdf: () => void;
  bezig: boolean;
}) {
  const weggelaten = weggelatenSecties(werk);

  return (
    <aside className="space-y-4 xl:sticky xl:top-20">
      {/* Hoe het CV eruit mag zien */}
      <Blok kop="Op het CV">
        <Schakel
          aan={werk.anoniem}
          zet={() => pas((w) => ({ ...w, anoniem: !w.anoniem }))}
          icoon={werk.anoniem ? <EyeOff /> : <Eye />}
          label="Anoniem"
          uitleg={
            werk.anoniem
              ? "Achternaam wordt een initiaal; e-mail, telefoon en links verdwijnen uit de teksten en de pasfoto blijft weg."
              : "Het CV gaat op naam, met de eigen contactgegevens van de kandidaat erbij."
          }
        />
        <Schakel
          aan={werk.foto}
          zet={() => pas((w) => ({ ...w, foto: !w.foto }))}
          icoon={<ImageIcon />}
          label="Pasfoto"
          uit={werk.anoniem || !fotoUrl}
          uitleg={
            !fotoUrl
              ? "Deze kandidaat heeft geen pasfoto in het dossier."
              : werk.anoniem
                ? "Een pasfoto op een anoniem CV maakt het anonimiseren zinloos."
                : "Vierkant bovenaan de zijkolom."
          }
        />
        <Taalkeuze werk={werk} pas={pas} />
      </Blok>

      {/* Het vaste contactblok */}
      <Blok kop="Contactpersoon">
        <p className="px-1 text-[12.5px] text-ink-700">
          {CV_CONTACT.naam} · {CV_CONTACT.functie}
        </p>
        <p className="px-1 text-[11.5px] text-ink-400">
          {CV_CONTACT.telefoon} · {CV_CONTACT.email} · {CV_CONTACT.algemeen}
        </p>
        <p className="px-1 pt-1 text-[11.5px] text-ink-400">
          Staat op élk Q4S-CV en is daarom niet per CV in te stellen.
        </p>
      </Blok>

      {/* Secties */}
      <Blok kop="Secties">
        <ul className="space-y-px">
          {werk.secties.map((k) => (
            <li key={k} className="flex items-center gap-2 rounded-md px-1 py-[3px] text-[12.5px]">
              <span className="min-w-0 flex-1 truncate font-medium text-ink-700">{SECTIE_LABELS[k]}</span>
              <span className={cn("text-[11.5px] tabular-nums", sectieAantal(werk, k) ? "text-ink-400" : "text-amber-700")}>
                {sectieAantal(werk, k) ? sectieAantal(werk, k) : "leeg"}
              </span>
              <button
                type="button"
                title="Van het CV halen"
                onClick={() => pas((w) => wisselSectie(w, k))}
                className="grid h-5 w-5 place-items-center rounded text-ink-400 hover:bg-ink-900 hover:text-white"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
        {weggelaten.length > 0 && (
          <div className="mt-2 border-t border-ink-100 pt-2">
            <p className="px-1 pb-1 text-[11.5px] font-semibold text-ink-400">Niet op het CV</p>
            {weggelaten.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => pas((w) => wisselSectie(w, s.key))}
                className="flex w-full items-center gap-1.5 rounded-md px-1 py-[3px] text-left text-[12.5px] text-ink-600 hover:bg-ink-100 hover:text-ink-900"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
              </button>
            ))}
          </div>
        )}
        <p className="px-1 pt-2 text-[11.5px] text-ink-400">
          Verplaatsen doe je op het vel zelf: ga met de muis over een sectiekop.
        </p>
      </Blok>

      {/* Wat er van het CV af is gevallen */}
      <Blok
        kop={
          werk.verborgen.length
            ? `Verborgen: ${werk.verborgen.length} ${werk.verborgen.length === 1 ? "functie" : "functies"}`
            : "Verborgen functies"
        }
      >
        {werk.verborgen.length === 0 ? (
          <p className="px-1 text-[11.5px] text-ink-400">
            Alle functies uit het bron-CV staan erop. Haal er een weg met het oog-icoon op het vel.
          </p>
        ) : (
          <>
            <p className="px-1 pb-1.5 text-[11.5px] text-ink-400">
              Niet weg, alleen van het vel af — ze staan samengevat onder “Eerdere opdrachten”.
            </p>
            <ul className="space-y-px">
              {werk.verborgen.map((e, i) => (
                <li key={`${e.employer}-${e.period}-${i}`} className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate px-1 text-[12px] text-ink-600" title={klusRegel(e)}>
                    {klusRegel(e)}
                  </span>
                  <button
                    type="button"
                    onClick={() => pas((w) => toonFunctie(w, i))}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-semibold text-ink-500 hover:bg-ink-900 hover:text-white"
                  >
                    Tonen
                  </button>
                </li>
              ))}
            </ul>
            {werk.verborgen.length > 1 && (
              <button
                type="button"
                onClick={() => pas(toonAlleFuncties)}
                className="mt-1.5 px-1 text-[11.5px] font-semibold text-ink-500 hover:text-ink-900"
              >
                Alles tonen
              </button>
            )}
          </>
        )}
      </Blok>

      {/* Downloaden, opslaan en weggooien */}
      <Blok kop="Klaar?">
        <button
          type="button"
          onClick={onPdf}
          disabled={bezig}
          className={cn(buttonVariants({ size: "sm" }), "w-full")}
        >
          {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Goedkeuren &amp; PDF
        </button>
        <p className="px-1 pt-1.5 text-[11.5px] text-ink-400">
          Deze PDF komt uit wat je nu ziet — dezelfde opmaak als de PDF van de server
          {werk.taal === "en" && ", en in het Engels"}.
        </p>
        {/* Vaste plek: opslaan en verwijderen. Bij een proef-CV is er niets om in
            te schrijven, dus blijft de rij leeg in plaats van halfdood. */}
        {profielId && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-ink-100 pt-2">
            <Opslaan werk={werk} profielId={profielId} />
            {werk.taal === "en" && (
              <span className="w-full px-1 text-[11.5px] text-ink-400">
                Opslaan legt het Nederlandse CV vast — het Engelse is de PDF hierboven.
              </span>
            )}
            <ConfirmSubmit
              action={deleteCvProfile}
              id={profielId}
              message="Dit Q4S-CV verwijderen?"
              description="Alleen de opmaak gaat weg. Het bron-CV van de kandidaat blijft staan."
              trigger="button"
              variant="outline"
              confirmVariant="danger"
              size="sm"
            >
              <Trash2 className="h-4 w-4" /> Verwijderen
            </ConfirmSubmit>
          </div>
        )}
        {profielId ? (
          <>
            <p className="px-1 pt-2 text-[11.5px] text-ink-400">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> De versies hieronder zijn de opgeslagen (Nederlandse)
                versie, zonder je wijzigingen.
              </span>
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <a
                href={`/cv-opmaak/${profielId}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                PDF (opgeslagen)
              </a>
              <a
                href={`/cv-opmaak/${profielId}/docx`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <FileType2 className="h-4 w-4" /> Word
              </a>
            </div>
          </>
        ) : (
          <p className="px-1 pt-2 text-[11.5px] text-ink-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="mt-px h-3 w-3 shrink-0" />
              Dit CV staat nergens opgeslagen — er is dus geen eerdere versie om naast te leggen.
            </span>
          </p>
        )}
      </Blok>
    </aside>
  );
}

/**
 * "Opslaan in map": het vel terug de database in via `saveCvProfile`. De velden
 * gaan verborgen mee omdat er niet in losse invoervelden gewerkt wordt maar op
 * het A4 zelf — de state ís het formulier.
 *
 * Wat er opgeslagen wordt komt uit {@link cvOpslaanData}: de sectievolgorde, de
 * taalkeuze en de pasfoto-keuze horen bij dít vel en hebben geen kolom in model
 * CvProfile, dus die blijven erbuiten (en staan er na het opslaan nog gewoon).
 * Sta je in het Engels, dan gaan hier dus de Nederlandse teksten heen.
 */
function Opslaan({ werk, profielId }: { werk: CvWerk; profielId: string }) {
  const [state, formAction] = React.useActionState(saveCvProfile, {});
  const d = cvOpslaanData(werk);
  const fout = state.error ?? state.fieldErrors?.fullName ?? Object.values(state.fieldErrors ?? {})[0];

  return (
    <form action={formAction} className="contents">
      <input type="hidden" name="id" value={profielId} />
      <input type="hidden" name="fullName" value={d.fullName} />
      <input type="hidden" name="headline" value={d.headline} />
      <input type="hidden" name="location" value={d.location} />
      <input type="hidden" name="availability" value={d.availability} />
      <input type="hidden" name="summary" value={d.summary} />
      <input type="hidden" name="yearsExperience" value={d.yearsExperience ?? ""} />
      {/* Checkbox-conventie: de action leest `=== "on"`, dus alleen meesturen als hij aanstaat. */}
      {werk.anoniem && <input type="hidden" name="anonymize" value="on" />}
      <input type="hidden" name="skillsJson" value={JSON.stringify(d.skills)} />
      <input type="hidden" name="languagesJson" value={JSON.stringify(d.languages)} />
      <input type="hidden" name="experienceJson" value={JSON.stringify(d.experience)} />
      <input type="hidden" name="educationJson" value={JSON.stringify(d.education)} />
      <input type="hidden" name="certificatesJson" value={JSON.stringify(d.certificates)} />
      <SubmitButton variant="outline" size="sm" pendingLabel="Opslaan…">
        Opslaan in map
      </SubmitButton>
      {fout && <span className="px-1 text-[11.5px] text-red-700">{fout}</span>}
    </form>
  );
}

/**
 * NEDERLANDS ⇄ ENGELS — een echte knop, geen belofte.
 *
 * Wat hij doet staat in `wisselTaal` (cv-layout.ts) en cv-taal.ts: alle vaste
 * tekst van het document gaat mee (koppen, "Beschikbaar:", de paginaregel,
 * de anonimiseer-noot), en de teksten van de kandidaat krijg je als kopie om zélf
 * om te typen. Dat laatste met opzet: automatisch vertalen zou het CV van een
 * kandidaat naar een vertaaldienst sturen, en daar is niemand om gevraagd.
 *
 * De taal die je verlaat blijft staan. Typ je het Engelse CV om en ga je terug
 * naar Nederlands, dan staat het Nederlandse CV er onveranderd — en dát is ook
 * wat "Opslaan in map" wegschrijft (CvProfile heeft geen taalkolom).
 */
function Taalkeuze({ werk, pas }: { werk: CvWerk; pas: (f: (w: CvWerk) => CvWerk) => void }) {
  const nieuw = werk.anderetaal === null;
  return (
    <div className="pt-1">
      <div className="flex items-center gap-2 px-1">
        <Languages className="h-4 w-4 shrink-0 text-ink-400" />
        <span className="min-w-0 flex-1 text-[13px] font-medium text-ink-800">Taal van het CV</span>
        <div className="flex rounded-lg border border-ink-200 p-0.5">
          {CV_TALEN.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => pas((w) => wisselTaal(w, t.id))}
              aria-pressed={werk.taal === t.id}
              title={
                t.id === "nl"
                  ? "Nederlandse koppen. Dit is ook de versie die in de map staat."
                  : "Engelse koppen. De teksten van de kandidaat typ je zelf om — er gaat niets naar een vertaaldienst."
              }
              className={cn(
                "h-[22px] rounded-[6px] px-2 text-[11.5px] font-semibold",
                werk.taal === t.id ? "bg-ink-900 text-white" : "text-ink-600 hover:text-ink-900",
              )}
            >
              {t.kort}
            </button>
          ))}
        </div>
      </div>
      <p className="px-1 pt-0.5 text-[11.5px] leading-snug text-ink-400">
        {werk.taal === "en" ? (
          <>
            De koppen, “{cvLabels("en").beschikbaar}:” en de paginaregel staan in het Engels.{" "}
            {nieuw
              ? "De teksten zijn nog de Nederlandse: typ ze op het vel om."
              : "Je Engelse teksten staan klaar."}{" "}
            De Nederlandse versie blijft bewaard — ook na “Opslaan in map”, want die legt altijd het
            Nederlandse CV vast.
          </>
        ) : (
          "Nederlands. Zet hem op EN voor een Engels CV: de koppen gaan mee, de teksten vertaal je zelf op het vel (er gaat niets naar een vertaaldienst)."
        )}
      </p>
    </div>
  );
}

function Blok({ kop, children }: { kop: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[10px] border border-ink-200 bg-white p-2.5">
      <p className="mb-1.5 px-1 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">{kop}</p>
      {children}
    </section>
  );
}

function Schakel({
  aan,
  zet,
  icoon,
  label,
  uitleg,
  uit,
}: {
  aan: boolean;
  zet: () => void;
  icoon: React.ReactNode;
  label: string;
  uitleg: string;
  /** Niet te bedienen (geen foto in het dossier, of anoniem). */
  uit?: boolean;
}) {
  return (
    <div className="py-0.5">
      <button
        type="button"
        onClick={zet}
        disabled={uit}
        aria-pressed={aan && !uit}
        title={uitleg}
        className={cn(
          "flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[13px]",
          uit ? "cursor-not-allowed opacity-50" : "hover:bg-ink-50",
        )}
      >
        <span className="text-ink-400 [&>svg]:h-4 [&>svg]:w-4">{icoon}</span>
        <span className="min-w-0 flex-1 font-medium text-ink-800">{label}</span>
        {aan && !uit ? <Pil toon="groen">Aan</Pil> : <Pil toon="grijs">Uit</Pil>}
      </button>
      <p className="px-1 text-[11.5px] leading-snug text-ink-400">{uitleg}</p>
    </div>
  );
}
