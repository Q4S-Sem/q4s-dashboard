"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Cake,
  CalendarRange,
  Check,
  Clock,
  ListTodo,
  Plane,
  Smartphone,
  Thermometer,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { Pil } from "@/components/ui/lijst";
import { dezeWeek, laagVan, uitDagKey, vanDag, type AgendaItem } from "@/lib/agenda-lagen";
import { deadlinePil, standaardOrde, type TaakRij } from "@/lib/taken-lijst";
import { toggleTask } from "./taken/actions";

// ---------------------------------------------------------------------------
// DE RECHTERKOLOM van de agenda: Vandaag · Afwezig · Te doen · Deze week.
// Alles komt uit dezelfde lagenlijst als de kalender (`src/lib/agenda-lagen`),
// zodat er geen tweede waarheid naast staat.
//
// De volledige takenlijst en het verlofoverzicht zijn geen aparte pagina's
// meer: ze openen hier als vergrootbaar zijpaneel (`ui/zij-paneel`). De inhoud
// komt server-side mee als `takenPaneel` / `verlofPaneel` / `koppelPaneel`
// (dat laatste is "Koppel aan de agenda van je telefoon").
// ---------------------------------------------------------------------------

export type PaneelNaam = "taken" | "afwezigheid" | "koppelen";

function paneelUitUrl(waarde: string | undefined): PaneelNaam | null {
  return waarde === "taken" || waarde === "afwezigheid" || waarde === "koppelen" ? waarde : null;
}

const KOP = "flex items-center gap-2 border-b border-ink-100 px-5 py-3";
const TITEL = "text-sm font-semibold text-ink-900";
const LEEG = "px-2 py-4 text-center text-sm text-ink-400";
const KNOPJE = "ml-auto text-xs font-medium text-brand-700 hover:underline";

export function AgendaRail({
  items,
  vandaag,
  paneel,
  taken,
  takenPaneel,
  verlofPaneel,
  koppelPaneel,
}: {
  items: AgendaItem[];
  vandaag: string;
  /** `?paneel=` uit de URL — zo openen de oude adressen het juiste paneel. */
  paneel?: string;
  /** De open taken (ook die zonder deadline), voor afvinken in de rij. */
  taken: TaakRij[];
  takenPaneel: React.ReactNode;
  verlofPaneel: React.ReactNode;
  /** "Koppel aan de agenda van je telefoon": de feed-link met uitleg. */
  koppelPaneel: React.ReactNode;
}) {
  const [open, setOpen] = React.useState<PaneelNaam | null>(() => paneelUitUrl(paneel));

  const vandaagItems = React.useMemo(() => vanDag(items, vandaag), [items, vandaag]);
  const week = React.useMemo(() => dezeWeek(items, vandaag), [items, vandaag]);

  const afwezig = React.useMemo(() => items.filter((it) => it.laag === "afwezig"), [items]);
  const afwezigNu = afwezig.filter((it) => it.dag <= vandaag && it.totDag >= vandaag);
  const afwezigStraks = afwezig.filter((it) => it.dag > vandaag).slice(0, 5);

  const meldingen = React.useMemo(() => items.filter((it) => it.laag === "tedoen"), [items]);
  const openTaken = React.useMemo(() => [...taken].sort((a, b) => standaardOrde(a, b, uitDagKey(vandaag))), [taken, vandaag]);

  return (
    <div className="space-y-6">
      {/* Vandaag */}
      <Card>
        <div className={KOP}>
          <Clock className="h-4 w-4 text-brand-600" />
          <h2 className={TITEL}>Vandaag</h2>
          <span className="ml-auto text-xs capitalize text-ink-400">{formatDate(uitDagKey(vandaag))}</span>
        </div>
        <div className="p-3">
          {vandaagItems.length === 0 ? (
            <p className={LEEG}>Niets voor vandaag.</p>
          ) : (
            <ul className="space-y-1">
              {vandaagItems.slice(0, 8).map((it) => (
                <li key={it.sleutel}>
                  <RailRegel item={it} />
                </li>
              ))}
            </ul>
          )}
          {vandaagItems.length > 8 && (
            <Link
              href={`/agenda/dag/${vandaag}`}
              className="mt-1 block px-2 text-xs font-medium text-brand-700 hover:underline"
            >
              Alles van vandaag ({vandaagItems.length})
            </Link>
          )}
        </div>
      </Card>

      {/* Afwezig */}
      <Card>
        <div className={KOP}>
          <Plane className="h-4 w-4 text-emerald-600" />
          <h2 className={TITEL}>Afwezig</h2>
          <button type="button" onClick={() => setOpen("afwezigheid")} className={KNOPJE}>
            Verlofoverzicht
          </button>
        </div>
        <div className="p-3">
          {afwezigNu.length === 0 && afwezigStraks.length === 0 ? (
            <p className={LEEG}>Iedereen aanwezig 🎉</p>
          ) : (
            <ul className="space-y-1">
              {afwezigNu.map((it) => (
                <li key={it.sleutel} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                  {it.icoon === "ziek" ? (
                    <Thermometer className="h-3.5 w-3.5 shrink-0 text-red-600" />
                  ) : (
                    <Plane className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-800">{it.titel}</span>
                  <span className="shrink-0 text-xs text-ink-400">
                    vandaag · t/m {formatDate(uitDagKey(it.totDag))}
                  </span>
                </li>
              ))}
              {afwezigStraks.map((it) => (
                <li key={it.sleutel} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                  <Plane className="h-3.5 w-3.5 shrink-0 text-ink-300" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-600">{it.titel}</span>
                  <span className="shrink-0 text-xs text-ink-400">{formatDate(uitDagKey(it.dag))}</span>
                </li>
              ))}
            </ul>
          )}
          {/* Melden gebeurt in het verlofoverzicht zelf — één formulier, één plek. */}
          <div className="mt-2 flex flex-wrap gap-2 border-t border-ink-100 px-2 pt-3">
            <button
              type="button"
              onClick={() => setOpen("afwezigheid")}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Thermometer className="h-4 w-4" /> Ziek melden
            </button>
            <button
              type="button"
              onClick={() => setOpen("afwezigheid")}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Plane className="h-4 w-4" /> Verlof aanvragen
            </button>
          </div>
        </div>
      </Card>

      {/* Te doen */}
      <Card>
        <div className={KOP}>
          <ListTodo className="h-4 w-4 text-brand-600" />
          <h2 className={TITEL}>Te doen</h2>
          <button type="button" onClick={() => setOpen("taken")} className={KNOPJE}>
            Alle taken
          </button>
        </div>
        <div className="p-3">
          {meldingen.length === 0 && openTaken.length === 0 ? (
            <p className={LEEG}>Niets open 🎉</p>
          ) : (
            <ul className="space-y-1">
              {meldingen.map((it) => (
                <li key={it.sleutel}>
                  <Link
                    href={it.href ?? "/agenda"}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-50"
                  >
                    <AlertTriangle
                      className={cn("h-3.5 w-3.5 shrink-0", it.telaat ? "text-red-600" : "text-amber-600")}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{it.titel}</span>
                    {it.telaat && (
                      <span className="shrink-0 rounded-sm bg-red-100 px-1.5 text-[10px] font-medium text-red-700">
                        te laat
                      </span>
                    )}
                  </Link>
                </li>
              ))}
              {openTaken.slice(0, 8).map((t) => {
                const pil = deadlinePil(t, uitDagKey(vandaag));
                return (
                  <li key={t.id} className="flex items-center gap-2 px-2 py-1">
                    <form action={toggleTask}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="redirectTo" value="/agenda" />
                      <button
                        type="submit"
                        aria-label={`Taak afronden: ${t.titel}`}
                        title="Afronden"
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-ink-300 bg-white text-transparent transition-colors hover:border-ink-500 hover:text-emerald-600"
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </button>
                    </form>
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{t.titel}</span>
                    <Pil toon={pil.toon}>{pil.label}</Pil>
                  </li>
                );
              })}
            </ul>
          )}
          {openTaken.length > 8 && (
            <button
              type="button"
              onClick={() => setOpen("taken")}
              className="mt-1 block px-2 text-xs font-medium text-brand-700 hover:underline"
            >
              Nog {openTaken.length - 8} open taken
            </button>
          )}
        </div>
      </Card>

      {/* Deze week */}
      <Card>
        <div className={KOP}>
          <CalendarRange className="h-4 w-4 text-violet-600" />
          <h2 className={TITEL}>Deze week</h2>
          <span className="ml-auto text-xs text-ink-400">7 dagen</span>
        </div>
        <div className="p-3">
          {week.length === 0 ? (
            <p className={LEEG}>Niets bijzonders deze week.</p>
          ) : (
            <ul className="space-y-1">
              {week.slice(0, 10).map((it) => (
                <li key={it.sleutel}>
                  <RailRegel item={it} metDatum />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* Op je telefoon — onderaan de rail, want je doet het één keer. */}
      <Card>
        <div className={KOP}>
          <Smartphone className="h-4 w-4 text-ink-500" />
          <h2 className={TITEL}>Op je telefoon</h2>
        </div>
        <div className="p-3">
          <p className="px-2 text-[12.5px] text-ink-500">
            Zet deze agenda in de agenda-app van je telefoon of in Outlook. Alleen-lezen en altijd bij.
          </p>
          <div className="mt-2 px-2">
            <button
              type="button"
              onClick={() => setOpen("koppelen")}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Smartphone className="h-4 w-4" /> Koppel aan de agenda van je telefoon
            </button>
          </div>
        </div>
      </Card>

      {open === "taken" && (
        <ZijPaneel
          titel="Alle taken"
          sub="Wie doet wat — taken met een deadline staan ook in de kalender"
          icoon={
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-brand-50 text-brand-700">
              <ListTodo className="h-5 w-5" />
            </span>
          }
          sluit={() => setOpen(null)}
        >
          <div className="@3xl:col-span-2 -mx-5">{takenPaneel}</div>
        </ZijPaneel>
      )}

      {open === "afwezigheid" && (
        <ZijPaneel
          titel="Verlofoverzicht"
          sub="Vakantie, ziekte en ander verlof van collega's"
          icoon={
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-emerald-50 text-emerald-700">
              <Plane className="h-5 w-5" />
            </span>
          }
          sluit={() => setOpen(null)}
        >
          <div className="@3xl:col-span-2 -mx-5">{verlofPaneel}</div>
        </ZijPaneel>
      )}

      {open === "koppelen" && (
        <ZijPaneel
          titel="Agenda op je telefoon"
          sub="Abonneren met een persoonlijke, geheime link — alleen-lezen"
          icoon={
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-ink-100 text-ink-700">
              <Smartphone className="h-5 w-5" />
            </span>
          }
          sluit={() => setOpen(null)}
        >
          {koppelPaneel}
        </ZijPaneel>
      )}
    </div>
  );
}

/** Eén regel in de rechterkolom: stip/icoon, titel, en rechts de tijd of datum. */
function RailRegel({ item, metDatum }: { item: AgendaItem; metDatum?: boolean }) {
  const laag = laagVan(item.laag);
  const inhoud = (
    <>
      {item.laag === "verjaardag" ? (
        <Cake className="h-3.5 w-3.5 shrink-0 text-violet-600" />
      ) : (
        <span
          className={cn(
            "h-2 w-2 shrink-0 rounded-full",
            item.telaat ? "bg-red-500" : item.gedaan ? "bg-ink-300" : "bg-brand-500",
          )}
        />
      )}
      {!metDatum && (
        <span className="w-12 shrink-0 text-xs tabular-nums text-ink-500">{item.tijd ?? "hele dag"}</span>
      )}
      <span className={cn("min-w-0 flex-1 truncate text-sm text-ink-800", item.gedaan && "text-ink-400 line-through")}>
        {item.titel}
      </span>
      <span className="shrink-0 text-xs text-ink-400">
        {metDatum ? formatDate(uitDagKey(item.dag)) : laag.label}
      </span>
    </>
  );
  const klassen = "flex items-center gap-2 rounded-lg px-2 py-1.5";
  if (!item.href) return <span className={klassen}>{inhoud}</span>;
  return (
    <Link href={item.href} className={cn(klassen, "hover:bg-ink-50")}>
      {inhoud}
    </Link>
  );
}
