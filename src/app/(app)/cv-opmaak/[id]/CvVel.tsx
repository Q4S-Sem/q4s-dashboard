"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, EyeOff, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { anonymizeName } from "@/lib/cv-doc";
import {
  LEEG_CERTIFICAAT, LEGE_FUNCTIE, LEGE_OPLEIDING, LEGE_TAAL,
  eerdereRegel, naIndex, overKop, verbergFunctie, verschuif, verschuifSectie, vervang,
  wisselSectie, zonder,
  type CvWerk,
} from "@/lib/cv-layout";
import { CV_SECTIONS, type CvSectionKey } from "@/lib/cv-template";
import { paginaRegel } from "@/lib/cv-taal";
import type { CvDoc } from "@/lib/cv-doc";
import type { CvCertificate, CvEducation, CvExperience, CvLanguage } from "@/lib/cv-profile";

/**
 * HET A4-VEL — waar je in het CV zélf werkt.
 *
 * Dit is geen los ontwerp maar een natrekking van `src/lib/cv-pdf.ts`: dezelfde
 * maten (in pt, want ook de PDF rekent in pt), dezelfde kleuren, dezelfde
 * letters (Segoe UI, koppen in Bahnschrift 600 — zie `.cv-vel` en `.cv-kop` in
 * globals.css en cv-fonts.ts voor dezelfde keuze aan de PDF-kant), en dezelfde
 * volgorde. Verander je daar iets, verander het hier dan mee — anders gaat de
 * belofte "wat je ziet is de PDF" stilletjes kapot.
 *
 * WAT HET VEL NIET KAN: paginabreuken. De PDF haalt het ritme aan of rekt het op
 * om een pagina te winnen (zie de meetronden onderaan cv-pdf.ts), en dat laat
 * zich in HTML niet nabouwen. De stippellijnen op het vel zijn dus een
 * INDICATIE; het echte aantal pagina's staat in de rail en onder "Zo wordt de
 * PDF" (dat is de PDF zelf).
 *
 * ANONIEM: het vel toont de gegevens zoals ze in de editor staan, niet zoals ze
 * geschrobd op papier belanden. Alleen de naam is wél meteen geanonimiseerd (die
 * springt het meest in het oog) en dan niet te bewerken. De rail legt uit wat er
 * verder nog uit de teksten wordt gehaald.
 *
 * TAAL: elke vaste tekst op het vel komt uit `doc.labels` (zie cv-taal.ts), dus
 * het vel schakelt met de taalknop mee. De grijze hints in lege velden blijven
 * Nederlands: dat is de taal van de editor, en ze komen niet op papier.
 */

// --- maten en kleuren, één op één uit cv-pdf.ts -----------------------------

const VEL = { breedte: 595.28, hoogte: 841.89, marge: 48, zij: 152, gutter: 24 };
const HOOFD_B = VEL.breedte - 2 * VEL.marge - VEL.zij - VEL.gutter; // 323.28

const pt = (n: number) => `${n}pt`;

const KLEUR = {
  ink: "#131316",
  ink2: "#3d3f45",
  muted: "#70737b",
  faint: "#9b9ea5",
  line: "#dcdce0",
  hair: "#ececef",
  chip: "#f2f2f4",
  tint: "#f6f6f8",
};

/**
 * De koppen staan in Bahnschrift (zie `.cv-kop` in globals.css); het gewicht
 * staat hier, naast de maat, net als in cv-pdf.ts. 600 is de huisstijl, 700
 * alleen voor de functietitel en de certificaatnaam (`fonts.kopZwaar`).
 */
const KOP = "cv-kop";

/** Kapitaaltjes met spatiëring — de `textTracked()` van de PDF. */
const kapitaal = (grootte: number, tracking: number): React.CSSProperties => ({
  fontSize: pt(grootte),
  letterSpacing: `${tracking}em`,
  fontWeight: 600,
  lineHeight: 1,
  textTransform: "uppercase",
});

/** Letterspatiëring van de kapitaaltjes, in em — `TRACK` uit cv-pdf.ts. */
const TRACK = 0.14;

// --- bouwstenen -------------------------------------------------------------

type Zet = (waarde: string) => void;

/**
 * Een stuk tekst op het vel waar je direct in typt.
 *
 * WAAROM contentEditable EN GEEN <input>: een input heeft een vaste breedte en
 * breekt niet af; een bullet van drie regels zou dan niet meer lijken op wat er
 * op papier komt. Nadeel is bekend — React mag de inhoud niet overschrijven
 * terwijl je typt. Daarom gaat de wijziging pas bij `blur` de state in: tot die
 * tijd blijft `waarde` ongewijzigd en laat React het element met rust.
 */
function Tekst({
  waarde,
  zet,
  leeg,
  className,
  style,
  titel,
}: {
  waarde: string;
  zet: Zet;
  /** Wat er staat als het veld leeg is (grijs, alleen in de editor). */
  leeg: string;
  className?: string;
  style?: React.CSSProperties;
  titel?: string;
}) {
  return (
    <span
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      tabIndex={0}
      spellCheck={false}
      aria-label={leeg}
      title={titel}
      data-leeg={leeg}
      className={cn("cv-bewerk", className)}
      style={style}
      onKeyDown={(e) => {
        // Eén regel tekst per veld: Enter betekent "klaar", niet "nieuwe regel".
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.currentTarget.textContent = waarde;
          e.currentTarget.blur();
        }
      }}
      onPaste={(e) => {
        // Plakken uit Word of een PDF sleept opmaak en harde regeleindes mee.
        e.preventDefault();
        const t = e.clipboardData.getData("text/plain").replace(/\s+/g, " ");
        // Enige manier om in een contentEditable te plakken mét ongedaan-maken.
        document.execCommand("insertText", false, t);
      }}
      onBlur={(e) => {
        const t = (e.currentTarget.textContent ?? "").replace(/\s+/g, " ").trim();
        e.currentTarget.textContent = t;
        if (t !== waarde) zet(t);
      }}
    >
      {waarde}
    </span>
  );
}

/**
 * Wanneer welk knoppen-rijtje verschijnt. Voluit uitgeschreven en niet
 * samengesteld met een template-string: Tailwind leest de broncode en kent een
 * klasse die pas tijdens het draaien ontstaat domweg niet.
 */
const TOON = {
  sectie: "group-hover/sectie:flex group-focus-within/sectie:flex",
  blok: "group-hover/blok:flex group-focus-within/blok:flex",
  bullet: "group-hover/bullet:flex group-focus-within/bullet:flex",
  chip: "group-hover/chip:flex group-focus-within/chip:flex",
} as const;

/** Het knopje-rijtje dat bij hover boven een blok verschijnt. */
function Knoppen({
  groep,
  op,
  neer,
  weg,
  wegTitel,
  wegIcoon,
  erbij,
  erbijTitel,
  className,
}: {
  /** Welke hover-groep dit rijtje aanzet, zodat geneste blokken los blijven. */
  groep: keyof typeof TOON;
  op?: () => void;
  neer?: () => void;
  weg?: () => void;
  wegTitel?: string;
  wegIcoon?: React.ReactNode;
  erbij?: () => void;
  erbijTitel?: string;
  className?: string;
}) {
  const knop =
    "grid h-[18px] w-[18px] place-items-center rounded text-ink-500 hover:bg-ink-900 hover:text-white [&>svg]:h-3 [&>svg]:w-3";
  return (
    <span
      contentEditable={false}
      className={cn(
        "absolute z-20 hidden gap-px rounded-md border border-ink-200 bg-white p-px shadow-[0_2px_6px_rgb(0_0_0/0.10)]",
        TOON[groep],
        className,
      )}
    >
      {erbij && (
        <button type="button" title={erbijTitel ?? "Erbij"} onClick={erbij} className={knop}>
          <Plus />
        </button>
      )}
      {op && (
        <button type="button" title="Omhoog" onClick={op} className={knop}>
          <ArrowUp />
        </button>
      )}
      {neer && (
        <button type="button" title="Omlaag" onClick={neer} className={knop}>
          <ArrowDown />
        </button>
      )}
      {weg && (
        <button type="button" title={wegTitel ?? "Weghalen"} onClick={weg} className={knop}>
          {wegIcoon ?? <X />}
        </button>
      )}
    </span>
  );
}

/** Sectiekop in de hoofdkolom: tracked kapitaaltjes met een haarlijn eronder. */
function SectieKop({
  titel,
  sectie,
  pas,
  erbij,
  erbijTitel,
}: {
  titel: string;
  sectie: CvSectionKey;
  pas: (f: (w: CvWerk) => CvWerk) => void;
  erbij?: () => void;
  erbijTitel?: string;
}) {
  return (
    <div className="group/sectie relative" style={{ marginBottom: pt(15) }}>
      <div className={KOP} style={{ ...kapitaal(7.25, TRACK), color: KLEUR.ink }}>
        {titel}
      </div>
      <div style={{ height: 1, background: KLEUR.line, marginTop: pt(3.5) }} />
      <Knoppen
        groep="sectie"
        erbij={erbij}
        erbijTitel={erbijTitel}
        op={() => pas((w) => verschuifSectie(w, sectie, -1))}
        neer={() => pas((w) => verschuifSectie(w, sectie, 1))}
        weg={() => pas((w) => wisselSectie(w, sectie))}
        wegTitel="Deze sectie van het CV halen (terug te zetten in de rail)"
        className="-top-[7px] right-0"
      />
    </div>
  );
}

/** Kop van een zijkolom-blok. */
function ZijKop({ titel, sectie, pas, erbij }: {
  titel: string;
  sectie: CvSectionKey;
  pas: (f: (w: CvWerk) => CvWerk) => void;
  erbij?: () => void;
}) {
  return (
    <div className="group/sectie relative" style={{ marginBottom: pt(4.5) }}>
      <div className={KOP} style={{ ...kapitaal(6.9, TRACK), color: KLEUR.muted }}>
        {titel}
      </div>
      <div style={{ height: 1, background: KLEUR.hair, marginTop: pt(3) }} />
      <Knoppen
        groep="sectie"
        erbij={erbij}
        erbijTitel="Regel erbij"
        op={() => pas((w) => verschuifSectie(w, sectie, -1))}
        neer={() => pas((w) => verschuifSectie(w, sectie, 1))}
        weg={() => pas((w) => wisselSectie(w, sectie))}
        wegTitel="Deze sectie van het CV halen (terug te zetten in de rail)"
        className="-top-[7px] right-0"
      />
    </div>
  );
}

// --- het vel ----------------------------------------------------------------

export function CvVel({
  werk,
  doc,
  accent,
  logoSrc,
  fotoUrl,
  pas,
}: {
  werk: CvWerk;
  /** Het CV zoals het op papier komt — voor de regels die niet te bewerken zijn. */
  doc: CvDoc;
  accent: string;
  logoSrc: string | null;
  fotoUrl: string | null;
  pas: (f: (w: CvWerk) => CvWerk) => void;
}) {
  const d = werk.data;
  const velRef = React.useRef<HTMLDivElement>(null);
  const [hoogte, setHoogte] = React.useState(0);

  // Alleen om de paginagrens-stippellijnen te kunnen tekenen.
  React.useEffect(() => {
    const el = velRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHoogte(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Eén tekstveld in de kop bijwerken. */
  const zetVeld =
    (sleutel: "fullName" | "headline" | "location" | "availability" | "summary") => (waarde: string) =>
      pas((w) => ({ ...w, data: { ...w.data, [sleutel]: waarde } }));

  const zetFunctie = (i: number, veld: keyof CvExperience, waarde: string) =>
    pas((w) => ({
      ...w,
      data: { ...w.data, experience: vervang(w.data.experience, i, { ...w.data.experience[i], [veld]: waarde }) },
    }));

  const zetCertificaat = (i: number, veld: keyof CvCertificate, waarde: string) =>
    pas((w) => ({
      ...w,
      data: { ...w.data, certificates: vervang(w.data.certificates, i, { ...w.data.certificates[i], [veld]: waarde }) },
    }));

  const zetOpleiding = (i: number, veld: keyof CvEducation, waarde: string) =>
    pas((w) => ({
      ...w,
      data: { ...w.data, education: vervang(w.data.education, i, { ...w.data.education[i], [veld]: waarde }) },
    }));

  const zetTaal = (i: number, veld: keyof CvLanguage, waarde: string) =>
    pas((w) => ({
      ...w,
      data: { ...w.data, languages: vervang(w.data.languages, i, { ...w.data.languages[i], [veld]: waarde }) },
    }));

  const naam = werk.anoniem ? anonymizeName(d.fullName) : d.fullName;
  const paginas = hoogte > 0 ? Math.max(1, Math.ceil(hoogte / ((VEL.hoogte * 4) / 3))) : 1;
  /** De vaste woorden van het document, in de taal die het CV nu heeft. */
  const L = doc.labels;

  // --- de twee kolommen, in de volgorde die de state voorschrijft ------------

  const hoofdSecties = werk.secties.filter((k) => k !== "skills" && k !== "languages");
  const zijSecties = werk.secties.filter((k) => k === "skills" || k === "languages");

  const hoofd: Record<CvSectionKey, React.ReactNode> = {
    summary: (
      <section key="summary" style={{ marginBottom: pt(16) }}>
        <SectieKop titel={overKop(d.fullName, werk.anoniem, werk.taal)} sectie="summary" pas={pas} />
        <Tekst
          waarde={d.summary}
          zet={zetVeld("summary")}
          leeg="Korte tekst over deze kandidaat — 3 à 4 zinnen, derde persoon."
          className="block"
          style={{ fontSize: pt(9.75), lineHeight: pt(14.6), color: KLEUR.ink2 }}
        />
      </section>
    ),

    certificates: (
      <section key="certificates" style={{ marginBottom: pt(16) }}>
        <SectieKop
          titel={L.secties.certificates}
          sectie="certificates"
          pas={pas}
          erbijTitel="Certificaat erbij"
          erbij={() => pas((w) => ({ ...w, data: { ...w.data, certificates: naIndex(w.data.certificates, -1, LEEG_CERTIFICAAT) } }))}
        />
        {d.certificates.map((c, i) => (
          <div
            key={i}
            className="group/blok relative"
            style={{ paddingTop: i > 0 ? pt(7) : 0, borderTop: i > 0 ? `1px solid ${KLEUR.hair}` : undefined, marginTop: i > 0 ? pt(7) : 0 }}
          >
            <div className="flex items-baseline justify-between" style={{ gap: pt(10) }}>
              <Tekst
                waarde={c.name}
                zet={(v) => zetCertificaat(i, "name", v)}
                leeg="Naam van het certificaat"
                className={cn("min-w-0 flex-1", KOP)}
                style={{ fontSize: pt(9), fontWeight: 700, color: KLEUR.ink, lineHeight: pt(11) }}
              />
              <Tekst
                waarde={c.year}
                zet={(v) => zetCertificaat(i, "year", v)}
                leeg="geldig t/m"
                className="shrink-0 text-right"
                style={{ fontSize: pt(8), fontWeight: 700, color: KLEUR.ink, lineHeight: pt(11) }}
              />
            </div>
            <Tekst
              waarde={c.issuer}
              zet={(v) => zetCertificaat(i, "issuer", v)}
              leeg="Uitgever"
              className="block"
              style={{ fontSize: pt(7.9), color: KLEUR.muted, lineHeight: pt(10) }}
            />
            <Knoppen
              groep="blok"
              erbij={() => pas((w) => ({ ...w, data: { ...w.data, certificates: naIndex(w.data.certificates, i, LEEG_CERTIFICAAT) } }))}
              erbijTitel="Certificaat hieronder"
              op={() => pas((w) => ({ ...w, data: { ...w.data, certificates: verschuif(w.data.certificates, i, -1) } }))}
              neer={() => pas((w) => ({ ...w, data: { ...w.data, certificates: verschuif(w.data.certificates, i, 1) } }))}
              weg={() => pas((w) => ({ ...w, data: { ...w.data, certificates: zonder(w.data.certificates, i) } }))}
              className="-top-[9px] right-0"
            />
          </div>
        ))}
        {d.certificates.length === 0 && <Leeg>Nog geen certificaten — gebruik de + in de kop.</Leeg>}
      </section>
    ),

    experience: (
      <section key="experience" style={{ marginBottom: pt(16) }}>
        <SectieKop
          titel={L.secties.experience}
          sectie="experience"
          pas={pas}
          erbijTitel="Functie erbij"
          erbij={() => pas((w) => ({ ...w, data: { ...w.data, experience: naIndex(w.data.experience, -1, LEGE_FUNCTIE) } }))}
        />
        {d.experience.map((e, i) => (
          <div key={i} className="group/blok relative" style={{ marginBottom: pt(10) }}>
            <div className="flex items-baseline justify-between" style={{ gap: pt(10) }}>
              <Tekst
                waarde={e.role}
                zet={(v) => zetFunctie(i, "role", v)}
                leeg="Functietitel"
                className={cn("min-w-0 flex-1", KOP)}
                style={{ fontSize: pt(9.5), fontWeight: 600, color: KLEUR.ink, lineHeight: pt(11) }}
              />
              <Tekst
                waarde={e.period}
                zet={(v) => zetFunctie(i, "period", v)}
                leeg="2021 – heden"
                className="shrink-0 text-right"
                style={{ fontSize: pt(8), fontWeight: 700, color: KLEUR.muted, lineHeight: pt(11) }}
              />
            </div>
            <div className="flex items-baseline" style={{ fontSize: pt(8.25), color: KLEUR.muted, lineHeight: pt(11) }}>
              <Tekst waarde={e.employer} zet={(v) => zetFunctie(i, "employer", v)} leeg="Opdrachtgever" />
              <span style={{ padding: `0 ${pt(5)}` }}>·</span>
              <Tekst waarde={e.location} zet={(v) => zetFunctie(i, "location", v)} leeg="Plaats" />
            </div>

            {e.bullets.map((b, bi) => (
              <div key={bi} className="group/bullet relative flex" style={{ marginTop: pt(1.5) }}>
                <span
                  contentEditable={false}
                  style={{
                    width: pt(2.6), height: pt(2.6), background: KLEUR.faint,
                    marginTop: pt(5.5), marginRight: pt(9.4), marginLeft: pt(0.5), flexShrink: 0,
                  }}
                />
                <Tekst
                  waarde={b}
                  zet={(v) =>
                    pas((w) => ({
                      ...w,
                      data: {
                        ...w.data,
                        experience: vervang(w.data.experience, i, {
                          ...w.data.experience[i],
                          bullets: vervang(w.data.experience[i].bullets, bi, v),
                        }),
                      },
                    }))
                  }
                  leeg="Wat hij daar deed — één korte zin."
                  className="min-w-0 flex-1"
                  style={{ fontSize: pt(8.75), lineHeight: pt(12.8), color: KLEUR.ink2 }}
                />
                <Knoppen
                  groep="bullet"
                  erbij={() => pas((w) => bulletsVan(w, i, (bs) => naIndex(bs, bi, "")))}
                  erbijTitel="Punt hieronder"
                  op={() => pas((w) => bulletsVan(w, i, (bs) => verschuif(bs, bi, -1)))}
                  neer={() => pas((w) => bulletsVan(w, i, (bs) => verschuif(bs, bi, 1)))}
                  weg={() => pas((w) => bulletsVan(w, i, (bs) => zonder(bs, bi)))}
                  wegTitel="Punt weghalen"
                  className="top-0 -right-[2px]"
                />
              </div>
            ))}

            <Knoppen
              groep="blok"
              erbij={() => pas((w) => bulletsVan(w, i, (bs) => [...bs, ""]))}
              erbijTitel="Punt erbij"
              op={() => pas((w) => ({ ...w, data: { ...w.data, experience: verschuif(w.data.experience, i, -1) } }))}
              neer={() => pas((w) => ({ ...w, data: { ...w.data, experience: verschuif(w.data.experience, i, 1) } }))}
              weg={() => pas((w) => verbergFunctie(w, i))}
              wegIcoon={<EyeOff />}
              wegTitel="Deze functie van het CV halen — blijft terug te zetten in de rail"
              className="-top-[9px] right-0"
            />
          </div>
        ))}
        {d.experience.length === 0 && <Leeg>Nog geen functies — gebruik de + in de kop.</Leeg>}

        {/* Afgeleid uit de verborgen functies, dus niet te bewerken. */}
        {eerdereRegel(werk.verborgen, werk.taal) && (
          <div
            title="Deze regel vat de functies samen die niet op het CV staan. Zet er een terug in de rail en hij verdwijnt hier."
            style={{ borderTop: `1px solid ${KLEUR.hair}`, marginTop: pt(8), paddingTop: pt(5), fontSize: pt(8), lineHeight: pt(11), color: KLEUR.muted }}
          >
            {eerdereRegel(werk.verborgen, werk.taal)}
          </div>
        )}
      </section>
    ),

    education: (
      <section key="education" style={{ marginBottom: pt(16) }}>
        <SectieKop
          titel={L.secties.education}
          sectie="education"
          pas={pas}
          erbijTitel="Opleiding erbij"
          erbij={() => pas((w) => ({ ...w, data: { ...w.data, education: naIndex(w.data.education, -1, LEGE_OPLEIDING) } }))}
        />
        {d.education.map((o, i) => (
          <div key={i} className="group/blok relative" style={{ marginBottom: pt(4) }}>
            <div className="flex items-baseline justify-between" style={{ gap: pt(10) }}>
              <Tekst
                waarde={o.degree}
                zet={(v) => zetOpleiding(i, "degree", v)}
                leeg="Diploma / richting"
                className="min-w-0 flex-1"
                style={{ fontSize: pt(8.75), fontWeight: 700, color: KLEUR.ink, lineHeight: pt(11) }}
              />
              <Tekst
                waarde={o.period}
                zet={(v) => zetOpleiding(i, "period", v)}
                leeg="2010 – 2014"
                className="shrink-0 text-right"
                style={{ fontSize: pt(8), fontWeight: 700, color: KLEUR.muted, lineHeight: pt(11) }}
              />
            </div>
            <Tekst
              waarde={o.school}
              zet={(v) => zetOpleiding(i, "school", v)}
              leeg="School"
              className="block"
              style={{ fontSize: pt(8), color: KLEUR.muted, lineHeight: pt(10) }}
            />
            <Knoppen
              groep="blok"
              erbij={() => pas((w) => ({ ...w, data: { ...w.data, education: naIndex(w.data.education, i, LEGE_OPLEIDING) } }))}
              erbijTitel="Opleiding hieronder"
              op={() => pas((w) => ({ ...w, data: { ...w.data, education: verschuif(w.data.education, i, -1) } }))}
              neer={() => pas((w) => ({ ...w, data: { ...w.data, education: verschuif(w.data.education, i, 1) } }))}
              weg={() => pas((w) => ({ ...w, data: { ...w.data, education: zonder(w.data.education, i) } }))}
              className="-top-[9px] right-0"
            />
          </div>
        ))}
        {d.education.length === 0 && <Leeg>Nog geen opleidingen — gebruik de + in de kop.</Leeg>}
      </section>
    ),

    skills: null,
    languages: null,
  };

  const zij: Record<"skills" | "languages", React.ReactNode> = {
    languages: (
      <div key="languages" style={{ marginBottom: pt(16) }}>
        <ZijKop
          titel={L.secties.languages}
          sectie="languages"
          pas={pas}
          erbij={() => pas((w) => ({ ...w, data: { ...w.data, languages: naIndex(w.data.languages, -1, LEGE_TAAL) } }))}
        />
        {d.languages.map((l, i) => (
          <div key={i} className="group/blok relative flex items-baseline justify-between" style={{ marginTop: pt(2) }}>
            <Tekst
              waarde={l.name}
              zet={(v) => zetTaal(i, "name", v)}
              leeg="Taal"
              style={{ fontSize: pt(8.25), fontWeight: 700, color: KLEUR.ink, lineHeight: pt(11) }}
            />
            <Tekst
              waarde={l.level}
              zet={(v) => zetTaal(i, "level", v)}
              leeg="niveau"
              className="text-right"
              style={{ fontSize: pt(8.25), color: KLEUR.muted, lineHeight: pt(11) }}
            />
            <Knoppen
              groep="blok"
              op={() => pas((w) => ({ ...w, data: { ...w.data, languages: verschuif(w.data.languages, i, -1) } }))}
              neer={() => pas((w) => ({ ...w, data: { ...w.data, languages: verschuif(w.data.languages, i, 1) } }))}
              weg={() => pas((w) => ({ ...w, data: { ...w.data, languages: zonder(w.data.languages, i) } }))}
              className="-top-[11px] right-0"
            />
          </div>
        ))}
      </div>
    ),

    skills: (
      <div key="skills" style={{ marginBottom: pt(16) }}>
        <ZijKop
          titel={L.secties.skills}
          sectie="skills"
          pas={pas}
          erbij={() => pas((w) => ({ ...w, data: { ...w.data, skills: [...w.data.skills, ""] } }))}
        />
        <div className="flex flex-wrap" style={{ gap: pt(3), marginTop: pt(3) }}>
          {d.skills.map((s, i) => (
            <span
              key={i}
              className="group/chip relative inline-flex items-center"
              style={{ background: KLEUR.chip, padding: `${pt(2.6)} ${pt(5)}`, minHeight: pt(13) }}
            >
              <Tekst
                waarde={s}
                zet={(v) => pas((w) => ({ ...w, data: { ...w.data, skills: vervang(w.data.skills, i, v) } }))}
                leeg="vaardigheid"
                style={{ fontSize: pt(7.9), fontWeight: 600, color: KLEUR.ink2, lineHeight: pt(8.5) }}
              />
              <Knoppen
                groep="chip"
                op={() => pas((w) => ({ ...w, data: { ...w.data, skills: verschuif(w.data.skills, i, -1) } }))}
                neer={() => pas((w) => ({ ...w, data: { ...w.data, skills: verschuif(w.data.skills, i, 1) } }))}
                weg={() => pas((w) => ({ ...w, data: { ...w.data, skills: zonder(w.data.skills, i) } }))}
                className="-top-[13px] -right-[2px]"
              />
            </span>
          ))}
        </div>
      </div>
    ),
  };

  return (
    <div
      ref={velRef}
      className="cv-vel relative shrink-0 bg-white shadow-[0_1px_3px_rgb(0_0_0/0.10),0_8px_24px_-8px_rgb(0_0_0/0.18)]"
      style={{
        width: pt(VEL.breedte),
        minHeight: pt(VEL.hoogte),
        padding: pt(VEL.marge),
        color: KLEUR.ink,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Paginagrenzen — indicatie, zie de toelichting bovenaan dit bestand. */}
      {Array.from({ length: paginas - 1 }, (_, i) => (
        <div
          key={i}
          contentEditable={false}
          aria-hidden
          className="pointer-events-none absolute left-0 w-full border-t border-dashed border-brand-300"
          style={{ top: pt(VEL.hoogte * (i + 1)) }}
        >
          <span className="absolute -top-[8px] right-1 bg-white px-1 text-[10px] font-semibold text-brand-600">
            pagina {i + 2}
          </span>
        </div>
      ))}

      {/* --- kopblok --- */}
      <header className="relative">
        {logoSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoSrc} alt="" className="absolute right-0 top-0" style={{ height: pt(42) }} />
        )}
        <div className={KOP} style={{ ...kapitaal(7.25, TRACK), color: KLEUR.ink }}>
          {L.profiel}
        </div>
        {werk.anoniem ? (
          <div
            className={KOP}
            title="Het CV staat anoniem: op papier komt alleen de voornaam met een initiaal. Zet Anoniem uit om de naam te bewerken."
            style={{ fontSize: pt(25), fontWeight: 600, lineHeight: 1, marginTop: pt(16) }}
          >
            {naam || "Kandidaat"}
          </div>
        ) : (
          <Tekst
            waarde={d.fullName}
            zet={zetVeld("fullName")}
            leeg="Naam van de kandidaat"
            className={cn("block", KOP)}
            style={{ fontSize: pt(25), fontWeight: 600, lineHeight: 1, marginTop: pt(16) }}
          />
        )}
        <Tekst
          waarde={d.headline}
          zet={zetVeld("headline")}
          leeg="Functietitel"
          className={cn("block", KOP)}
          style={{ fontSize: pt(11), fontWeight: 700, color: KLEUR.ink2, lineHeight: 1.15, marginTop: pt(5) }}
        />
        <div className="flex flex-wrap items-baseline" style={{ fontSize: pt(8.5), color: KLEUR.muted, lineHeight: 1.2, marginTop: pt(5) }}>
          <Tekst waarde={d.location} zet={zetVeld("location")} leeg="Woonplaats" />
          <span style={{ padding: `0 ${pt(5)}` }}>·</span>
          <span>{L.beschikbaar}:&nbsp;</span>
          <Tekst waarde={d.availability} zet={zetVeld("availability")} leeg="per direct" />
          <span style={{ padding: `0 ${pt(5)}` }}>·</span>
          <Tekst
            waarde={d.yearsExperience == null ? "" : String(d.yearsExperience)}
            zet={(v) => {
              const n = parseInt(v.replace(/\D/g, ""), 10);
              pas((w) => ({
                ...w,
                data: { ...w.data, yearsExperience: Number.isFinite(n) && n >= 0 && n <= 70 ? n : null },
              }));
            }}
            leeg="0"
          />
          <span>&nbsp;{L.jaarErvaring}</span>
        </div>
        <div style={{ position: "relative", height: 1, background: KLEUR.line, marginTop: pt(15) }}>
          <span style={{ position: "absolute", left: 0, top: pt(-1.2), width: pt(48), height: pt(2.4), background: accent }} />
        </div>
      </header>

      {/* --- de twee kolommen --- */}
      <div
        className="relative flex-1"
        style={{
          display: "grid",
          gridTemplateColumns: `${pt(VEL.zij)} ${pt(HOOFD_B)}`,
          columnGap: pt(VEL.gutter),
          marginTop: pt(19),
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 bottom-0"
          style={{ left: pt(VEL.zij + VEL.gutter / 2), width: 1, background: KLEUR.hair }}
        />

        <aside>
          {fotoUrl && !werk.anoniem && werk.foto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fotoUrl}
              alt=""
              className="object-cover"
              style={{ width: pt(VEL.zij), height: pt(VEL.zij), marginBottom: pt(14) }}
            />
          )}

          {/* Het contactblok van Q4S — vast, dus niet te bewerken. */}
          <div
            title="Dit blok staat op élk Q4S-CV en is niet aan te passen (zie CV_CONTACT)."
            style={{ background: KLEUR.tint, borderLeft: `${pt(2.5)} solid ${accent}`, padding: `${pt(10)} ${pt(10)}` }}
          >
            <div className={KOP} style={{ ...kapitaal(6.9, TRACK), color: KLEUR.muted }}>
              {doc.contactLabel}
            </div>
            <div
              className={KOP}
              style={{ fontSize: pt(9.75), fontWeight: 600, lineHeight: pt(11), marginTop: pt(5) }}
            >
              {doc.contactLines[0]?.split(" · ")[0]}
            </div>
            <div style={{ fontSize: pt(8), color: KLEUR.muted, lineHeight: pt(10.5) }}>
              {doc.contactLines[0]?.split(" · ")[1]}
            </div>
            {doc.contactLines.slice(1).map((l) => (
              <div key={l} style={{ fontSize: pt(8.25), color: KLEUR.ink2, lineHeight: pt(10.5), marginTop: pt(1.5) }}>
                {l}
              </div>
            ))}
          </div>
          {doc.anonymNote && (
            <p style={{ fontSize: pt(7.4), color: KLEUR.faint, lineHeight: pt(9.4), marginTop: pt(6) }}>
              {doc.anonymNote}
            </p>
          )}

          <div style={{ marginTop: pt(16) }}>{zijSecties.map((k) => zij[k as "skills" | "languages"])}</div>

          {/* Komt uit het dossier van de kandidaat; hier alleen te zien. */}
          {doc.candidateLines.length > 0 && (
            <div>
              <div className={KOP} style={{ ...kapitaal(6.9, TRACK), color: KLEUR.muted }}>
                {L.kandidaat}
              </div>
              <div style={{ height: 1, background: KLEUR.hair, marginTop: pt(3) }} />
              {doc.candidateLines.map((l) => (
                <div key={l} style={{ fontSize: pt(8.25), color: KLEUR.ink2, lineHeight: pt(11), marginTop: pt(2) }}>
                  {l}
                </div>
              ))}
            </div>
          )}
        </aside>

        <main>
          {hoofdSecties.map((k) => hoofd[k])}
          {hoofdSecties.length === 0 && (
            <Leeg>Er staat geen enkele sectie meer op het CV. Zet er een terug in de rail.</Leeg>
          )}
        </main>
      </div>

      {/* --- voetregel --- */}
      <footer style={{ marginTop: pt(16), paddingTop: pt(4), borderTop: `1px solid ${KLEUR.line}` }}>
        <div className="flex items-baseline justify-between" style={{ fontSize: pt(7.25), color: KLEUR.muted }}>
          <span className="truncate">{doc.footerLine}</span>
          <span className="shrink-0 font-semibold">{paginaRegel(werk.taal, 1, paginas)}</span>
        </div>
      </footer>
    </div>
  );
}

/** Lege sectie: alleen in de editor zichtbaar, nooit op papier. */
function Leeg({ children }: { children: React.ReactNode }) {
  return (
    <p contentEditable={false} className="text-[11px] italic" style={{ color: KLEUR.faint }}>
      {children}
    </p>
  );
}

/** De bullets van functie `i` vervangen — scheelt vier keer hetzelfde uitschrijven. */
function bulletsVan(w: CvWerk, i: number, f: (bullets: string[]) => string[]): CvWerk {
  return {
    ...w,
    data: {
      ...w.data,
      experience: vervang(w.data.experience, i, { ...w.data.experience[i], bullets: f(w.data.experience[i].bullets) }),
    },
  };
}

/** De sectienamen zoals ze in de rail staan. */
export const SECTIE_LABELS: Record<CvSectionKey, string> = Object.fromEntries(
  CV_SECTIONS.map((s) => [s.key, s.label]),
) as Record<CvSectionKey, string>;
