"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, Eraser, Save } from "lucide-react";
import { bewaarDoc } from "../../actions";
import { meldOpgeslagen, useOpslaanVerzoek } from "@/components/unsaved-guard";
import { Button, ICOON_GROEP, ICOON_KNOP } from "@/components/ui/button";
import { InvulBalk, InvulSectie } from "@/components/contract/InvulLayout";
import { Field, Input, Select, fieldBase } from "@/components/ui/field";
import { WordKnop } from "@/components/contract/WordKnop";
import { InvulTabs } from "@/components/contract/InvulTabs";
import { PrintKnop } from "../../[id]/print/PrintBar";
import type { Taal } from "@/components/contract/ContractVel";
import { PersoonsgegevensVel } from "@/components/contract/PersoonsgegevensVel";
import { OfferteVel, type Offerte } from "@/components/contract/OfferteVel";
import { ArbeidsovereenkomstVel } from "@/components/contract/ArbeidsovereenkomstVel";
import { PROEFTIJDEN, SOORTEN_DIENSTVERBAND, arbeidsWaarschuwingen } from "@/lib/arbeidsovereenkomst";
import { AlertTriangle } from "lucide-react";

export type Soort = "persoonsgegevens" | "offerte" | "arbeidsovereenkomst";

/** [key, label, type?, breed?, voorbeeld?] — type = "date" of keuzelijst; breed = twee kolommen. */
type Veld = [key: string, label: string, type?: "date" | readonly string[], breed?: boolean, voorbeeld?: string];
/** [titel, uitleg, velden] — op volgorde waarin je het invult. */
type Groep = [titel: string, uitleg: string, velden: Veld[]];

const VELDEN: Record<Soort, Groep[]> = {
  arbeidsovereenkomst: [
    ["Werknemer", "Wie komt er in dienst?", [
      ["naam", "Volledige naam", undefined, true, "Sem Johan de Snoo"],
      ["geboortedatum", "Geboortedatum", undefined, false, "22-03-2005"],
      ["adres", "Adres", undefined, true, "Quadenoord 240"],
      ["woonplaats", "Postcode / woonplaats", undefined, false, "3079 XJ Rotterdam"],
    ]],
    ["Dienstverband", "Functie, plaats, duur en proeftijd.", [
      ["soort", "Soort contract", SOORTEN_DIENSTVERBAND],
      ["functie", "Functie", undefined, false, "QC Inspecteur"],
      ["startdatum", "Datum in dienst", undefined, false, "01-11-2026"],
      ["proeftijd", "Proeftijd", PROEFTIJDEN],
      ["duur", "Duur (bij bepaalde tijd)", undefined, false, "12 maanden"],
      ["einddatum", "Einddatum (bij bepaalde tijd)", undefined, false, "31-10-2027"],
      ["werkplaats", "Plaats van werk", undefined, true, "bij diverse opdrachtgevers van Werkgever"],
    ]],
    ["Werktijden & salaris", "Uren, werktijden, loon en overwerk.", [
      ["urenPerWeek", "Uren per week", undefined, false, "40"],
      ["dagenPerWeek", "Dagen per week", undefined, false, "5"],
      ["werktijden", "Werktijden", undefined, true, "flexibel tussen 06:00 en 18:00"],
      ["salaris", "Bruto salaris", undefined, false, "€ 2.300,-"],
      ["salarisPer", "Per", ["per maand", "per uur", "per vier weken"]],
      ["overwerk", "Overwerk", undefined, true, "ma–vr na 8 uur +25%, za/zo/feestdag +50%"],
    ]],
    ["Vakantie, ziekte & pensioen", "Wettelijk minimum vakantie = 4× de weekuren.", [
      ["vakantiedagen", "Vakantiedagen per jaar", undefined, false, "25"],
      ["vakantietoeslagMaand", "Vakantietoeslag in", undefined, false, "juni"],
      ["wachtdagen", "Wachtdagen bij ziekte", ["0", "1", "2"]],
      ["loonBijZiekte", "Loon bij ziekte", undefined, false, "70% van het bruto loon"],
      ["pensioen", "Pensioenregeling", undefined, true, "StiPP (www.stippensioen.nl)"],
    ]],
    ["Overige afspraken", "Wat verder geldt.", [
      ["reiskosten", "Reiskosten", undefined, true, "€ 0,23 per km onbelast voor eigen vervoer"],
      ["concurrentiebeding", "Concurrentie-/relatiebeding", undefined, false, "n.v.t."],
      ["cao", "Cao", undefined, false, "geen cao van toepassing"],
      ["overig", "Extra afspraak (optioneel)", undefined, true, "Bijv. laptop en telefoon ter beschikking"],
    ]],
    ["Ondertekening (Q4S)", "De werknemer tekent zelf — zijn blok blijft open.", [
      ["ondertekenaar", "Namens Q4S", undefined, false, "Paul Boomsma"],
      ["plaats", "Plaats", undefined, false, "Rotterdam"],
      ["datum", "Datum", undefined, false, "25-10-2026"],
    ]],
  ],
  persoonsgegevens: [
    ["Bedrijf", "Gegevens van het bedrijf van de opdrachtnemer.", [
      ["companyName", "Bedrijfsnaam", undefined, true],
      ["kvk", "KvK-nummer"],
      ["vat", "BTW-nummer"],
      ["companyAddress", "Adres bedrijf", undefined, true],
      ["companyCity", "Postcode / woonplaats bedrijf", undefined, true],
      ["iban", "IBAN & BIC", undefined, true],
    ]],
    ["Persoon", "De persoon zelf.", [
      ["firstName", "Voornaam"],
      ["lastName", "Achternaam"],
      ["birth", "Geboortedatum & plaats"],
      ["nationality", "Nationaliteit"],
      ["address", "Adres (privé)", undefined, true],
      ["city", "Postcode / woonplaats (privé)", undefined, true],
      ["phone", "Telefoon"],
      ["email", "E-mail"],
    ]],
  ],
  offerte: [
    ["Klant", "Aan wie gaat de offerte?", [
      ["to", "Bedrijf", undefined, true, "Bedrijfsnaam B.V."],
      ["attn", "T.a.v.", undefined, false, "Dhr. J. Jansen"],
      ["salutation", "Aanhef", undefined, false, "Geachte heer Jansen,"],
      ["attnEmail", "E-mail t.a.v.", undefined, false, "j.jansen@bedrijf.nl"],
      ["tel", "Telefoon", undefined, false, "+31 10 123 4567"],
      ["cc", "CC", undefined, true, "inkoop@bedrijf.nl"],
      ["address", "Adres", undefined, true, "Industrieweg 12"],
      ["postalCode", "Postcode", undefined, false, "3044 AS"],
      ["place", "Plaats", undefined, false, "Rotterdam"],
      ["country", "Land", undefined, false, "Nederland"],
    ]],
    ["Opdracht", "Wat bieden we aan, waar en wanneer?", [
      ["subject", "Onderwerp", undefined, true, "Inzet QC Inspecteur"],
      ["project", "Project", undefined, false, "Uitbreiding fabriekshal"],
      ["yourRef", "Uw referentie", undefined, false, "PO-12345"],
      ["inspector", "Inspecteur", undefined, false, "Sem de Snoo"],
      ["location", "Locatie", undefined, false, "Rotterdam"],
      ["availability", "Beschikbaarheid", undefined, false, "per direct"],
      ["duration", "Duur", undefined, false, "6 maanden"],
    ]],
    ["Tarieven", "Bedragen zoals ze op de offerte komen, bijv. € 78,- of + 25 %.", [
      ["hourlyRate", "Uurtarief", undefined, false, "€ 78,-"],
      ["rateShift", "Ploegentoeslag", undefined, false, "+ 40 %"],
      ["rateSaturday", "Zaterdag", undefined, false, "+ 50 %"],
      ["rateSunday", "Zondag / feestdag", undefined, false, "+ 50 %"],
      ["rateOffshore", "Offshore", undefined, false, "+ 20 %"],
      ["rateHour910", "Ma–vr 9e & 10e uur", undefined, false, "+ 15 %"],
      ["rateOvertime", "Overuren (meer uren)", undefined, false, "+ 25 %"],
      ["overtimeApplies", "Overuren gelden vanaf", undefined, false, "na 8 uur per dag"],
      ["rateDayFixed", "Vast dagtarief", undefined, false, "€ 624,-"],
      ["dayBasedOnHours", "Dag gebaseerd op (uren)", undefined, false, "8"],
      ["travel", "Reiskosten", undefined, true, "€ 0,45 per km"],
    ]],
    ["Offertegegevens", "Nummer en datum van deze offerte.", [
      ["ref", "Referentie", undefined, false, "Q-2026-001"],
      ["revision", "Revisie", undefined, false, "0"],
      ["issueDate", "Datum", "date"],
    ]],
    ["Van (Q4S)", "Wie verstuurt de offerte namens Q4S?", [
      ["from", "Naam", undefined, false, "Paul Boomsma"],
      ["fromEmail", "E-mail", undefined, false, "paul@q4s.nl"],
      ["fromPhone", "Telefoon", undefined, false, "+31 10 000 0000"],
      ["fromMobile", "Mobiel", undefined, false, "+31 6 0000 0000"],
    ]],
  ],
};


/** Standaard Q4S-tarieven op een offerte — per offerte aan te passen. */
const OFFERTE_STANDAARD: Record<string, string> = {
  rateHour910: "+ 15 %",
  rateOvertime: "+ 25 %",
  rateSaturday: "+ 50 %",
  rateSunday: "+ 50 %",
  rateShift: "+ 40 %",
  travel: "€ 0,45 per km",
};

/**
 * Persoonsgegevens/offerte invullen, met het vel onder het mapje Voorbeeld. Niets in de database:
 * de globale FormAutosave bewaart elk veld als concept (per pagina, op dit
 * apparaat) en UnsavedGuard vraagt "weet je het zeker" bij weggaan.
 */
export function DocInvullen({
  soort,
  taal,
  logoSrc,
  handtekening,
  footerLine,
  taalKeuze,
  opgeslagen,
}: {
  /** NL/EN-schakelaar (server-gerenderd, want hij maakt links). */
  taalKeuze: React.ReactNode;
  soort: Soort;
  taal: Taal;
  logoSrc: string | null;
  handtekening: string | null;
  footerLine: string;
  /** Eerder opgeslagen document (uit de database) om verder te bewerken. */
  opgeslagen?: { id: string; waarden: Record<string, string> } | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [docId, setDocId] = useState(opgeslagen?.id ?? null);
  const [bewaardOm, setBewaardOm] = useState<string | null>(null);
  const aangeraakt = useRef(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [bezig, startOpslaan] = useTransition();
  // Offerte: standaardpercentages staan al ingevuld (gewoon aan te passen).
  const start = soort === "offerte" ? OFFERTE_STANDAARD : {};
  const [w, setW] = useState<Record<string, string>>(opgeslagen?.waarden ?? start);
  // Oude lokale concepten (van vóór Opslaan) opruimen: altijd een schone pagina.
  useEffect(() => {
    try {
      const prefix = `q4s-draft:${pathname}::`;
      Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
    } catch {
      // geen opslag
    }
  }, [pathname]);

  function opslaan(klaar: boolean) {
    startOpslaan(async () => {
      const r = await bewaarDoc(soort, docId, w, klaar);
      if ("error" in r) return setMelding(r.error);
      meldOpgeslagen();
      // Opgeslagen → terug naar de lijst (Concepten of Klaar).
      router.push(`/contracten/nieuw?map=${klaar ? "klaar" : "concepten"}`);
    });
  }

  const zet = (k: string, v: string) => {
    aangeraakt.current = true;
    setW((o) => ({ ...o, [k]: v }));
  };

  // Automatisch bewaren, een halve seconde na het typen (als concept).
  // Eén opslag tegelijk, op volgorde: anders maken twee gelijktijdige
  // opslagen (automatisch + "Opslaan en weggaan") twee documenten aan.
  const docIdRef = useRef(docId);
  const lopend = useRef<Promise<void>>(Promise.resolve());
  function bewaarNu() {
    lopend.current = lopend.current.then(async () => {
      const fd = new FormData();
      fd.set("_soort", soort);
      fd.set("_waarden", JSON.stringify(wRef.current));
      if (docIdRef.current) fd.set("_id", docIdRef.current);
      try {
        const res = await fetch("/api/contracten/concept", { method: "POST", body: fd });
        const r = res.ok ? ((await res.json()) as { id: string } | null) : null;
        if (!r) return;
        if (!docIdRef.current) {
          docIdRef.current = r.id;
          setDocId(r.id);
          // In de adresbalk (alleen als we nog op deze pagina zijn): na een herlaad open je ditzelfde document.
          if (window.location.pathname === pathname) window.history.replaceState(null, "", `${pathname}?taal=${taal}&doc=${r.id}`);
        }
        setBewaardOm(new Date().toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        meldOpgeslagen();
      } catch {
        // offline — volgende wijziging probeert opnieuw
      }
    });
  }
  const wRef = useRef(w);
  useEffect(() => {
    wRef.current = w;
  });
  useOpslaanVerzoek(bewaarNu);
  useEffect(() => {
    if (!aangeraakt.current || soort === "persoonsgegevens") return;
    const t = setTimeout(bewaarNu, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w]);

  function leegmaken() {
    if (!window.confirm("Alles leegmaken? Het concept wordt gewist.")) return;
    try {
      const prefix = `q4s-draft:${pathname}::`;
      Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
    } catch {
      // geen opslag → alleen het scherm legen
    }
    setW(start);
  }

  const waarschuwingen = soort === "arbeidsovereenkomst" ? arbeidsWaarschuwingen(w) : [];
  const vel =
    soort === "arbeidsovereenkomst" ? (
      <ArbeidsovereenkomstVel logoSrc={logoSrc} footerLine={footerLine} taal={taal} handtekening={handtekening} waarden={w} className="ov-schaduw" />
    ) : soort === "persoonsgegevens" ? (
      <PersoonsgegevensVel logoSrc={logoSrc} footerLine={footerLine} taal={taal} waarden={w} className="ov-schaduw" />
    ) : (
      <OfferteVel
        logoSrc={logoSrc}
        footerLine={footerLine}
        taal={taal}
        handtekening={handtekening}
        q={{ ...(w as Offerte), issueDate: w.issueDate ? new Date(`${w.issueDate}T00:00`).toLocaleDateString(taal === "en" ? "en-GB" : "nl-NL") : undefined }}
        className="ov-schaduw"
      />
    );

  return (
    <InvulTabs
      acties={
        <>
          {bewaardOm && <span className="text-xs text-ink-400">Bewaard {bewaardOm}</span>}
          {soort !== "persoonsgegevens" && (
            <Button type="button" variant="outline" size="sm" onClick={() => opslaan(false)} disabled={bezig}>
              <Save className="h-4 w-4" /> {bezig ? "Opslaan…" : melding ?? "Opslaan als concept"}
            </Button>
          )}
          <div className={ICOON_GROEP}>
          {soort === "persoonsgegevens" && (
            <button type="button" className={ICOON_KNOP} onClick={leegmaken} title="Leegmaken" aria-label="Leegmaken">
              <Eraser className="h-4 w-4" />
            </button>
          )}
          <WordKnop
            icoon
            bestandsnaam={`Q4S ${soort === "offerte" ? "Offerte" : soort === "arbeidsovereenkomst" ? "Arbeidsovereenkomst" : "Persoonsgegevens"}${w.companyName || w.to || w.naam ? ` - ${w.companyName || w.to || w.naam}` : ""}`}
          />
          <PrintKnop icoon />
          </div>
          {soort !== "persoonsgegevens" && (
            <Button type="button" variant="success" size="sm" onClick={() => opslaan(true)} disabled={bezig}>
              <Check className="h-4 w-4" /> Klaar
            </Button>
          )}
          <span className="ml-1 border-l border-ink-200 pl-3">{taalKeuze}</span>
        </>
      }
      formulier={
        // data-no-persist: altijd een schone pagina; bewaren gaat via Opslaan.
        <form onSubmit={(e) => e.preventDefault()} className="space-y-6" data-no-persist data-autosave>
          {waarschuwingen.length > 0 && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-900">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" /> Klopt niet met de wet — pas aan vóór je verstuurt
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-6">
                {waarschuwingen.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {VELDEN[soort].map(([titel, uitleg, velden], i) => (
            <InvulSectie key={titel} nummer={i + 1} titel={titel} uitleg={uitleg}>
              <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {velden.map(([k, label, type, breed, voorbeeld]) => (
                  <Field key={k} label={label} htmlFor={k} className={breed ? "sm:col-span-2" : undefined}>
                    {Array.isArray(type) ? (
                      // key met de waarde: na "Leegmaken" (of concept-herstel) toont hij weer de juiste keuze.
                      <Select key={`${k}:${w[k] ?? ""}`} id={k} name={k} defaultValue={w[k] ?? ""} onValueChange={(v) => zet(k, v)}>
                        <option value="">— kies —</option>
                        {type.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </Select>
                    ) : type === "date" ? (
                      <input id={k} name={k} type="date" value={w[k] ?? ""} onChange={(e) => zet(k, e.target.value)} className={fieldBase} />
                    ) : (
                      <Input id={k} name={k} value={w[k] ?? ""} placeholder={voorbeeld} onChange={(e) => zet(k, e.target.value)} />
                    )}
                  </Field>
                ))}
              </div>
            </InvulSectie>
          ))}

          {/* Blijft onderaan in beeld: een lang formulier scrolt, Opslaan niet weg. */}
          {soort !== "persoonsgegevens" && (
            <InvulBalk>
              {bewaardOm && <span className="mr-auto text-xs text-ink-400">Bewaard {bewaardOm}</span>}
              <Button type="button" variant="outline" size="sm" onClick={() => opslaan(false)} disabled={bezig}>
                <Save className="h-4 w-4" /> {bezig ? "Opslaan…" : melding ?? "Opslaan als concept"}
              </Button>
              <Button type="button" variant="success" size="sm" onClick={() => opslaan(true)} disabled={bezig}>
                <Check className="h-4 w-4" /> Klaar
              </Button>
            </InvulBalk>
          )}
        </form>
      }
      voorbeeld={vel}
    />
  );
}
