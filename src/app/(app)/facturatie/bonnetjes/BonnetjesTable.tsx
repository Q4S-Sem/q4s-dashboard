"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Calendar, FileText, Receipt, Tag, User } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Eigenschap, Initiaal, LIJST_ICOON, Pil } from "@/components/ui/lijst";
import { Leeg, Lijst, RAILKOP, type Kolom, type PaneelInhoud } from "@/components/ui/lijst-shell";
import { BON_WEERGAVEN, bonStatus, inBonWeergave, type BonLijstRij, type BonWeergave } from "@/lib/facturatie-lijsten";
import { labelFor, EXPENSE_CATEGORIES } from "@/lib/domain";
import { formatCurrency, formatDate } from "@/lib/utils";
import { NogNiet } from "../TestBron";
import { wijsBonToe } from "./actions";

// ---------------------------------------------------------------------------
// BONNETJES (/facturatie/bonnetjes) — de declaraties die binnenkomen: van wie is
// de bon, hoort hij bij een plaatsing, en gaat hij door naar de klant?
//
// "Toewijzen" in het paneel zet de bon op naam (of op Q4S zelf). Bedrag, btw,
// doorbelasten en goedkeuren gaan via de pagina van de bon. In
// Testmodus blijft de knop dood: daar is niemand om aan toe te wijzen.
// ---------------------------------------------------------------------------

export type BonRegel = BonLijstRij & {
  /** Het bonnetje zelf; null = er hangt geen bestand aan (of Testmodus). */
  docHref: string | null;
  /** Is het bestand een foto/scan? Dan kan het paneel hem direct tonen. */
  afbeelding: boolean;
  /** De bestaande declaratiepagina; null = Testmodus. */
  detailHref: string | null;
  /** Aan wie hij nu hangt; null = nog niemand (of Testmodus). */
  consultantId: string | null;
};

/** De personen waaruit "Toewijzen" kan kiezen; leeg = Testmodus (knop blijft dood). */
export type BonPersoon = { id: string; naam: string };

export function BonnetjesTable({
  rijen,
  personen,
  echt,
  begin,
  acties,
  balk,
}: {
  rijen: BonRegel[];
  personen: BonPersoon[];
  echt: boolean;
  begin?: string;
  acties: React.ReactNode;
  balk: React.ReactNode;
}) {
  const kolommen: Kolom<BonRegel>[] = [
    {
      k: "leverancier",
      label: "Leverancier",
      oplopend: true,
      waarde: (r) => r.leverancier,
      cel: (r) => (
        <div className="flex items-center gap-2.5">
          <Initiaal naam={r.leverancier} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink-900">{r.leverancier}</div>
            <div className="truncate text-[12px] text-ink-500">{r.omschrijving ?? "geen omschrijving"}</div>
          </div>
        </div>
      ),
    },
    {
      k: "naam",
      label: "Van wie",
      oplopend: true,
      waarde: (r) => r.naam ?? (r.voorQ4S ? "Q4S" : ""),
      cel: (r) =>
        r.naam ? (
          <span className="flex flex-col leading-tight">
            <span className="font-medium text-ink-900">{r.naam}</span>
            <span className="max-w-[220px] truncate text-[12px] text-ink-500">{r.plaatsingLabel ?? "geen plaatsing"}</span>
          </span>
        ) : r.voorQ4S ? (
          <span className="font-medium text-ink-900">Q4S zelf</span>
        ) : (
          <span className="text-red-700">nog kiezen</span>
        ),
    },
    {
      k: "categorie",
      label: "Soort",
      klasse: "hidden lg:table-cell",
      oplopend: true,
      waarde: (r) => r.categorie,
      cel: (r) => <span className="text-ink-700">{labelFor(EXPENSE_CATEGORIES, r.categorie)}</span>,
    },
    {
      k: "datum",
      label: "Datum",
      klasse: "hidden md:table-cell",
      waarde: (r) => r.datum?.getTime() ?? null,
      cel: (r) => (r.datum ? <span className="text-ink-700 tabular-nums">{formatDate(r.datum)}</span> : <Leeg />),
    },
    {
      k: "bedrag",
      label: "Met btw",
      rechts: true,
      waarde: (r) => r.bedrag,
      cel: (r) => <span className="font-semibold text-ink-900 tabular-nums">{formatCurrency(r.bedrag)}</span>,
    },
    {
      k: "doorbelasten",
      label: "Naar de klant",
      klasse: "hidden sm:table-cell",
      waarde: (r) => (r.doorbelasten ? 1 : 0),
      cel: (r) =>
        r.doorbelasten ? (
          <span className="text-ink-900">{r.doorbelast ? "Staat op factuur" : "Ja"}</span>
        ) : (
          <Leeg>Nee</Leeg>
        ),
    },
    {
      k: "status",
      label: "Stand",
      cel: (r) => {
        const st = bonStatus(r);
        return <Pil toon={st.toon}>{st.label}</Pil>;
      },
    },
    {
      k: "acties",
      label: "",
      rechts: true,
      cel: (r) => (
        // Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets.
        <span className="inline-grid grid-cols-2 gap-0.5" onClick={(e) => e.stopPropagation()}>
          {r.docHref ? (
            <a href={r.docHref} target="_blank" rel="noreferrer" title="Bonnetje openen" className={LIJST_ICOON}>
              <FileText />
            </a>
          ) : (
            <span />
          )}
          {r.detailHref ? (
            <Link href={r.detailHref} title="Openen" className={LIJST_ICOON}>
              <ArrowRight />
            </Link>
          ) : (
            <span />
          )}
        </span>
      ),
    },
  ];

  return (
    <Lijst<BonRegel, BonWeergave>
      titel="Bonnetjes"
      uitleg="Kies van wie de bon is, keur hem goed en betaal hem uit of zet hem op de factuur van de klant."
      acties={acties}
      balk={balk}
      rijen={rijen}
      kolommen={kolommen}
      weergaven={BON_WEERGAVEN}
      begin={begin}
      bedragVan={(r) => r.bedrag}
      inWeergave={inBonWeergave}
      zoekPlaatshouder="Zoek leverancier, persoon of omschrijving…"
      zoekVelden={(r) => [r.leverancier, r.omschrijving, r.naam, r.plaatsingLabel]}
      standaardSort={{ k: "datum", op: false }}
      dossierHref={(r) => r.detailHref}
      leegTekst={(w) => (w === "open" ? "Niets te doen: alle bonnetjes zijn verwerkt." : "Geen bonnetjes in deze weergave.")}
      voet={echt ? "bedragen op de tegels zijn met btw" : "Testmodus: de knoppen doen niets"}
      paneel={paneelInhoud(personen)}
    />
  );
}

/** Het paneel heeft de personenlijst nodig voor "Toewijzen"; vandaar de wikkel. */
const paneelInhoud = (personen: BonPersoon[]) => (r: BonRegel): PaneelInhoud => {
  const st = bonStatus(r);
  return {
    titel: r.leverancier,
    sub: [r.omschrijving, r.datum ? formatDate(r.datum) : null].filter(Boolean).join(" · "),
    icoon: <Initiaal naam={r.leverancier} className="h-[38px] w-[38px] rounded-[10px] text-sm" />,
    acties: (
      <>
        {personen.length > 0 ? (
          // De bestaande snelknop: persoon (of Q4S zelf) kiezen en toewijzen.
          <form action={wijsBonToe} className="flex items-center gap-1.5">
            <input type="hidden" name="id" value={r.id} />
            <Select
              name="consultantId"
              aria-label="Van wie is deze bon?"
              defaultValue={r.voorQ4S ? "Q4S" : (r.consultantId ?? "")}
              className="w-48"
            >
              <option value="" disabled>
                — kies een persoon —
              </option>
              <option value="Q4S">Q4S zelf (eigen kosten)</option>
              {personen.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.naam}
                </option>
              ))}
            </Select>
            <SubmitButton variant="outline" size="sm" pendingLabel="Bezig…">
              <User className="h-4 w-4" /> Toewijzen
            </SubmitButton>
          </form>
        ) : (
          <NogNiet title="In Testmodus wordt er niets bewaard — schakel naar Echte gegevens.">
            <User className="h-4 w-4" /> Toewijzen
          </NogNiet>
        )}
        {r.detailHref && (
          <Link href={r.detailHref} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            Nakijken en goedkeuren <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </>
    ),
    body: (
      <>
        {/* Het bonnetje zelf over de volle breedte; vergroot je het paneel, dan
            mag de foto hoger worden — dat is precies waarvoor je vergroot. */}
        <div className="@3xl:col-span-2">
          <p className={RAILKOP}>De bon</p>
          {r.docHref && r.afbeelding ? (
            // Geen DocumentViewer: een vaste preview die doorklikt naar het
            // bestand is hier rustiger dan een eigen werkbalk.
            <a href={r.docHref} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[10px] border border-ink-200 bg-ink-50">
              {/* eslint-disable-next-line @next/next/no-img-element -- auth-gated route, niet via de Next-image-optimalisatie */}
              <img src={r.docHref} alt={`Bonnetje ${r.leverancier}`} className="max-h-[320px] w-full object-contain @3xl:max-h-[560px]" />
            </a>
          ) : r.docHref ? (
            <a
              href={r.docHref}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-[10px] border border-ink-200 px-4 py-4 text-[13px] font-semibold text-ink-700 hover:bg-ink-50"
            >
              <FileText className="h-4 w-4 text-ink-400" /> Open het bestand (geen foto)
            </a>
          ) : (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
              Er hangt geen bestand aan deze bon — hij is met de hand ingevoerd.
            </p>
          )}
        </div>

        <div>
          <p className={RAILKOP}>Gegevens</p>
          <Eigenschap icoon={<Receipt />} label="Bedrag">{formatCurrency(r.bedrag)}</Eigenschap>
          <Eigenschap icoon={<Tag />} label="Soort">{labelFor(EXPENSE_CATEGORIES, r.categorie)}</Eigenschap>
          <Eigenschap icoon={<Calendar />} label="Datum">{r.datum ? formatDate(r.datum) : null}</Eigenschap>
          <Eigenschap icoon={<User />} label="Persoon">{r.naam ?? (r.voorQ4S ? "Q4S zelf" : null)}</Eigenschap>
          <Eigenschap icoon={<Building2 />} label="Plaatsing">{r.plaatsingLabel}</Eigenschap>
          <Eigenschap icoon={<Receipt />} label="Naar de klant">
            {r.doorbelasten ? (r.doorbelast ? "Ja, staat al op een factuur" : "Ja, na goedkeuren") : "Nee"}
          </Eigenschap>
          <Eigenschap icoon={<FileText />} label="Stand">
            <Pil toon={st.toon}>{st.label}</Pil>
          </Eigenschap>
        </div>
      </>
    ),
  };
};
