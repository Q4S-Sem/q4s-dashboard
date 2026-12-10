"use client";

import * as React from "react";
import { CalendarPlus, Info } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { KopieerKnop } from "@/components/ui/kopieer-knop";

// ---------------------------------------------------------------------------
// "Koppel aan de agenda van je telefoon" — de inhoud van het koppel-paneel.
// De route `/api/agenda/feed/[token].ics` (src/lib/agenda-feed.ts) levert de
// agenda als iCal-feed; hier staat alleen hoe je hem op je telefoon, in Google
// Agenda of in Outlook zet, plus wat er wél en niet in staat.
//
// De basis-URL komt van de server mee (het publieke adres van het dashboard),
// maar wordt in de browser vervangen door het adres waar je nú zit. Zo werkt de
// link ook op een testomgeving.
// ---------------------------------------------------------------------------

const KOP = "mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink-400";
const STAP = "list-decimal space-y-1 pl-5 text-[13px] text-ink-700 marker:font-semibold marker:text-ink-400";

export function KoppelPaneel({
  token,
  melding,
  basisUrl,
  lagen,
  outlook,
}: {
  /** De geheime staart van de feed-URL, of null als die niet te maken is. */
  token: string | null;
  /** Waarom er (nog) geen link is — hoort bij `token: null`. */
  melding?: string | null;
  /** Publieke basis-URL van dit dashboard (zonder slash aan het eind). */
  basisUrl: string;
  /** De namen van de lagen die in jouw feed komen. */
  lagen: string[];
  /** De stand van de Outlook-koppeling (T4); zonder melding staat hij goed. */
  outlook?: { gekoppeld: boolean; melding: string | null };
}) {
  const [basis, setBasis] = React.useState(basisUrl);

  // Het adres waar de gebruiker nú is — dat is het adres dat zijn telefoon ook
  // kan bereiken. Pas ná de eerste render, want de server kent het niet.
  React.useEffect(() => {
    setBasis(window.location.origin.replace(/\/+$/, ""));
  }, []);

  if (!token) {
    return (
      <div className="@3xl:col-span-2">
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          {melding ?? "De persoonlijke agenda-link is op deze omgeving nog niet te maken."}
        </p>
      </div>
    );
  }

  const feedUrl = `${basis}/api/agenda/feed/${token}.ics`;
  // webcal:// opent op iPhone/Mac/Outlook direct het abonneer-venster.
  const webcal = feedUrl.replace(/^https?:/, "webcal:");

  return (
    <>
      <div className="@3xl:col-span-2">
        <p className="text-[13px] text-ink-700">
          Eén tik en de agenda staat op je telefoon. Je <strong>abonneert</strong> je erop: de telefoon haalt hem
          zelf elk uur opnieuw op, dus je ziet altijd de laatste stand. Je kunt er niets in wijzigen — dat blijft in
          het dashboard.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a href={webcal} className={buttonVariants({ size: "sm" })}>
            <CalendarPlus className="h-4 w-4" /> Toevoegen aan mijn agenda
          </a>
          <KopieerKnop text={feedUrl} label="Link kopiëren" variant="outline" />
        </div>
        <p className="mt-2 break-all rounded-lg bg-ink-50 px-3 py-2 font-mono text-[11.5px] text-ink-600">
          {feedUrl}
        </p>
        <p className="mt-1.5 flex items-start gap-1.5 text-[12px] text-ink-500">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          Deze link is persoonlijk en geheim: wie hem heeft, ziet jouw agenda. Deel hem niet en zet hem nergens
          publiek neer. Kwijt of gedeeld? Meld het bij de beheerder.
        </p>
      </div>

      <div>
        <h3 className={KOP}>iPhone en iPad</h3>
        <ol className={STAP}>
          <li>Open deze pagina op je telefoon en tik op “Toevoegen aan mijn agenda”.</li>
          <li>Tik op <strong>Abonneren</strong> en kies je agenda-account.</li>
          <li>
            Of met de hand: Instellingen › Apps › Agenda › Accounts › Account toevoegen › Anders ›
            <strong> Agenda-abonnement toevoegen</strong>, en plak de link.
          </li>
        </ol>
      </div>

      <div>
        <h3 className={KOP}>Android en Google Agenda</h3>
        <ol className={STAP}>
          <li>
            Open op een computer <span className="font-mono text-[11.5px]">calendar.google.com</span> (de
            Android-app kan dit niet zelf).
          </li>
          <li>
            Links onder “Andere agenda’s” op <strong>+</strong> › <strong>Via URL</strong>.
          </li>
          <li>Plak de link en kies “Agenda toevoegen”. Op je telefoon zet je hem daarna aan in de app.</li>
        </ol>
      </div>

      <div>
        <h3 className={KOP}>Outlook (@q4s.nl)</h3>
        <ol className={STAP}>
          <li>
            Outlook op het web: <strong>Agenda toevoegen</strong> › <strong>Abonneren via internet</strong>.
          </li>
          <li>Plak de link, geef hem een naam (“Q4S”) en kies een kleur.</li>
          <li>In Outlook op de computer: Agenda › Agenda toevoegen › Van internet.</li>
        </ol>
      </div>

      {outlook && (
        <div>
          <h3 className={KOP}>Je Outlook-agenda in het dashboard</h3>
          {outlook.gekoppeld ? (
            <p className="text-[13px] text-ink-700">
              Je eigen Outlook-afspraken staan in de kalender als laag{" "}
              <strong>Mijn Outlook</strong>. Alleen jouw agenda — die van collega’s blijft dicht.
            </p>
          ) : (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
              {outlook.melding ?? "Outlook-agenda nog niet gekoppeld."}
            </p>
          )}
        </div>
      )}

      <div className="@3xl:col-span-2">
        <h3 className={KOP}>Wat staat erin</h3>
        <p className="text-[13px] text-ink-700">{lagen.join(" · ")}</p>
        <h3 className={`${KOP} mt-3`}>Wat er bewust niet in staat</h3>
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-600">
          <li>Geld: facturen, tarieven, salaris en betaaldagen blijven in het dashboard.</li>
          <li>Achternamen staan er kort in (“Jan B.”) en opmerkingen bij ziekte of verlof gaan niet mee.</li>
          <li>Werkplekken waar je geen toegang tot hebt, komen ook niet in je feed.</li>
        </ul>
      </div>
    </>
  );
}
