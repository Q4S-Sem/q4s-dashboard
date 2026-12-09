import { cadansLabel, type Cadans } from "./inleverritme";
import { isDagtarief, sideSurcharges, tariefSuffix, type SurchargeConfig } from "./toeslag";
import { formatCurrency, formatDate, formatHours, round2 } from "./utils";

// ---------------------------------------------------------------------------
// ALLE AFSPRAKEN PER PERSOON, gegroepeerd — van tarief en toeslagen tot wie mag
// aftekenen, hoe er gefactureerd wordt en wat er nog NIET is vastgelegd.
//
// PUUR: geen Prisma, geen React, geen `new Date()`. De pagina haalt de plaatsing,
// de klant, de persoon en het contract op; dit bestand bepaalt welke afspraken er
// zijn, hoe ze heten en wat er ontbreekt.
//
// Een veld dat LEEG is en een veld dat NIET BESTAAT zijn twee verschillende
// dingen, en dat verschil is het halve punt van dit scherm: `waarde: null` is
// "nog niet vastgelegd", en `geenVeld: true` zegt er bovendien bij dat er nog
// geen plek in de database voor is (dus ook niet in te vullen). Zo zie je in één
// oogopslag wat er bij de livegang aan het model moet.
// ---------------------------------------------------------------------------

/** ZZP'er, iemand via een detacheringsbureau, of eigen personeel in loondienst. */
export type AfspraakSoort = "zzp" | "bureau" | "eigen";

export const SOORT_LABEL: Record<AfspraakSoort, string> = {
  zzp: "ZZP",
  bureau: "Via bureau",
  eigen: "Eigen personeel",
};

/** Consultant.employmentType → de soort afspraak. Onbekend = ZZP (de regel). */
export function afspraakSoort(employmentType: string | null | undefined): AfspraakSoort {
  const t = (employmentType ?? "").trim().toUpperCase();
  if (t === "LOONDIENST") return "eigen";
  if (t === "UITZEND") return "bureau";
  return "zzp";
}

// ===========================================================================
// De personenlijst
// ===========================================================================

/** Eén regel op /facturatie/afspraken. */
export type AfspraakPersoon = {
  /** De plaatsing — dat is waar de afspraken aan hangen. */
  id: string;
  naam: string;
  functie: string;
  klantNaam: string | null;
  soort: AfspraakSoort;
  costRate: number;
  chargeRate: number;
  rateUnit: string | null;
  /** Betaaltermijn richting deze persoon (dagen); null = niet vastgelegd. */
  betaaltermijn: number | null;
  /** Het inleverritme in woorden ("elke week", "per maand"). */
  inleverritme: string;
  /** Wat er aan de afspraak ontbreekt; leeg = compleet. */
  ontbreekt: string[];
};

export const AFSPRAAK_WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "zzp", label: "ZZP" },
  { id: "bureau", label: "Via bureau" },
  { id: "onvolledig", label: "Onvolledig" },
] as const;
export type AfspraakWeergave = (typeof AFSPRAAK_WEERGAVEN)[number]["id"];

export function inAfspraakWeergave(r: AfspraakPersoon, w: AfspraakWeergave): boolean {
  if (w === "alle") return true;
  if (w === "onvolledig") return r.ontbreekt.length > 0;
  return r.soort === w;
}

/** De marge per uur (of per dag) van deze afspraak. */
export function afspraakMarge(r: Pick<AfspraakPersoon, "costRate" | "chargeRate">): number {
  return round2(r.chargeRate - r.costRate);
}

/**
 * Wat er aan de afspraken ontbreekt vóórdat er correct gefactureerd en betaald
 * kan worden. Bewust alleen de HARDE dingen — een ontbrekende ploegentoeslag is
 * geen gebrek, een ontbrekend tarief wel. Eigen personeel stuurt geen factuur,
 * dus daar hoeven IBAN en KvK niet.
 */
export function ontbrekendeAfspraken(x: {
  soort: AfspraakSoort;
  costRate: number;
  chargeRate: number;
  hasClient: boolean;
  iban: string | null;
  kvkNumber: string | null;
  heeftContract: boolean;
}): string[] {
  const uit: string[] = [];
  if (!x.hasClient) uit.push("klant");
  if (x.soort !== "eigen" && !(x.costRate > 0)) uit.push("inkooptarief");
  if (!(x.chargeRate > 0)) uit.push("verkooptarief");
  if (x.costRate > 0 && x.chargeRate > 0 && x.chargeRate <= x.costRate) uit.push("marge");
  if (x.soort === "zzp") {
    if (!x.iban?.trim()) uit.push("IBAN");
    if (!x.kvkNumber?.trim()) uit.push("KvK-nummer");
  }
  if (!x.heeftContract) uit.push("contract");
  return uit;
}

// ===========================================================================
// Het dossier per persoon
// ===========================================================================

export type AfspraakVeld = {
  label: string;
  /** De vastgelegde waarde; null = nog niet vastgelegd. */
  waarde: string | null;
  /** Korte toelichting onder het label. */
  sub?: string;
  /** Hier is (nog) geen veld voor in de database — zie de kop van dit bestand. */
  geenVeld?: boolean;
};

export type AfspraakSectie = { id: string; titel: string; velden: AfspraakVeld[] };

/** Alles wat de secties nodig hebben, platgeslagen uit plaatsing/klant/persoon/contract. */
export type AfspraakBron = {
  plaatsing: SurchargeConfig & {
    allIn?: boolean;
    otFromHours?: number | null;
    ot1Hours?: number;
    maxPaidHoursPerDay?: number | null;
    overtimeCostRate?: number | null;
    overtimeChargeRate?: number | null;
    poNumber?: string | null;
    invoiceAttention?: string | null;
    projectManager?: string | null;
    invoiceEmail?: string | null;
    approverNames?: string | null;
    currency?: string | null;
    workLocation?: string | null;
    vatReverseCharge?: boolean;
    salesVatReverseCharge?: boolean;
    startDate?: Date | null;
    endDate?: Date | null;
    title?: string | null;
  };
  soort: AfspraakSoort;
  klantNaam: string | null;
  /** Het facturatieritme van de klant (MONTH | FOUR_WEEKS | WEEK). */
  billingCycle: string | null;
  /** Betaaltermijn van de klant (dagen). */
  klantTermijn: number | null;
  /** Factuurmail van de klant. */
  klantFactuurmail: string | null;
  cadans: Cadans;
  iban: string | null;
  kvkNumber: string | null;
  vatNumber: string | null;
  companyName: string | null;
  /** Het laatste contract van deze plaatsing/persoon; null = er is er geen. */
  contract: {
    number: string | null;
    status: string;
    noticePeriod: string | null;
    insuranceCover: string | null;
    paymentTermDays: number | null;
    vatReverseCharge: boolean;
    invoiceEmail: string | null;
    signDate: Date | null;
    rateDay: string | null;
    rateOvertime: string | null;
    rateSaturday: string | null;
    rateSunday: string | null;
    rateOffshore: string | null;
    rateShift: string | null;
    kmRate: string | null;
  } | null;
};

/** Lege tekst, spaties of null → gewoon niets (= nog niet vastgelegd). */
function schoon(value: string | null | undefined): string | null {
  const t = typeof value === "string" ? value.trim() : "";
  return t === "" ? null : t;
}

/** Een bedrag, of null als er niets (of nul) is afgesproken. */
function bedrag(value: number | null | undefined, suffix = ""): string | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? `${formatCurrency(value)}${suffix}` : null;
}

/** "+25%" of "+ € 7,50/u"; null als de toeslag niet geldt. */
function toeslag(set: { value: number; unit: "PCT" | "FIXED"; enabled?: boolean }, vlag: boolean): string | null {
  if (vlag && set.enabled === false) return null;
  if (!(set.value > 0)) return null;
  return set.unit === "FIXED" ? `+ ${formatCurrency(set.value)}/u` : `+${formatHours(set.value)}%`;
}

/** Inkoop → verkoop als één regel ("+15% → +25%"); null als beide uit staan. */
function tweeKanten(inkoop: string | null, verkoop: string | null): string | null {
  if (!inkoop && !verkoop) return null;
  return `${inkoop ?? "0%"} → ${verkoop ?? "0%"}`;
}

const JA_NEE = (v: boolean | undefined) => (v === undefined ? null : v ? "Ja" : "Nee");

/**
 * Alle afspraken van één plaatsing, gegroepeerd zoals het dossier ze toont.
 * Elke sectie staat er ALTIJD, met alle velden — ook de velden die (nog) leeg
 * zijn. Dat is de bedoeling: zo is zichtbaar wat er nog mist.
 */
export function afsprakenSecties(x: AfspraakBron): AfspraakSectie[] {
  const p = x.plaatsing;
  const eenheid = tariefSuffix(p);
  const dag = isDagtarief(p);
  const koop = sideSurcharges(p, "buy");
  const verkoop = sideSurcharges(p, "sell");
  const c = x.contract;
  const zzp = x.soort === "zzp";

  const vanaf = p.otFromHours ?? null;
  const trap1 = Math.max(0, p.ot1Hours ?? 2);

  return [
    {
      id: "wie",
      titel: "Wie & wat",
      velden: [
        { label: "Soort", waarde: SOORT_LABEL[x.soort] },
        { label: "Functie", waarde: schoon(p.title) },
        { label: "Klant", waarde: x.klantNaam },
        { label: "Werklocatie", waarde: schoon(p.workLocation) },
        { label: "Start", waarde: p.startDate ? formatDate(p.startDate) : null },
        { label: "Einde", waarde: p.endDate ? formatDate(p.endDate) : null, sub: "leeg = doorlopend" },
        { label: "Eigen bedrijf", waarde: schoon(x.companyName), sub: zzp ? "zoals op zijn factuur" : undefined },
      ],
    },
    {
      id: "tarief",
      titel: "Tarieven",
      velden: [
        { label: "Eenheid", waarde: dag ? "Dagtarief" : "Uurtarief" },
        { label: `Inkoop${eenheid}`, waarde: bedrag(p.costRate), sub: zzp ? "wat wij hem betalen" : "loonkosten" },
        { label: `Verkoop${eenheid}`, waarde: bedrag(p.chargeRate), sub: "wat de klant betaalt" },
        {
          // Ook een nul- of negatieve marge is een afspraak die je wilt zien.
          label: `Marge${eenheid}`,
          waarde: p.costRate > 0 || p.chargeRate > 0 ? formatCurrency(round2(p.chargeRate - p.costRate)) : null,
        },
        { label: "All-in tarief", waarde: JA_NEE(p.allIn), sub: "alles inbegrepen: geen toeslagen of overuren" },
        { label: "Valuta", waarde: schoon(p.currency) },
        { label: "Dagtarief in het contract", waarde: schoon(c?.rateDay), sub: "letterlijk zoals art. 6 het zegt" },
      ],
    },
    {
      id: "overuren",
      titel: "Overuren & meeruren",
      velden: [
        {
          label: "Meeruren vanaf",
          waarde: vanaf != null && vanaf > 0 ? `${formatHours(vanaf)} uur per dag` : null,
          sub: dag ? "bij een dagtarief bestaat 'het 9e uur' niet" : "tot dit uur geldt 100%",
        },
        {
          label: "Trap 1",
          waarde:
            vanaf != null && vanaf > 0 && trap1 > 0
              ? `${trap1 === 1 ? `uur ${formatHours(vanaf + 1)}` : `uur ${formatHours(vanaf + 1)} t/m ${formatHours(vanaf + trap1)}`}: ${
                  tweeKanten(toeslag(koop.weekday, false), toeslag(verkoop.weekday, false)) ?? "0%"
                }`
              : null,
          sub: "inkoop → verkoop",
        },
        {
          label: "Trap 2",
          waarde:
            vanaf != null && vanaf > 0
              ? `vanaf uur ${formatHours(vanaf + trap1 + 1)}: ${tweeKanten(toeslag(koop.weekday2, false), toeslag(verkoop.weekday2, false)) ?? "0%"}`
              : tweeKanten(toeslag(koop.weekday, false), toeslag(verkoop.weekday, false)),
          sub: vanaf != null && vanaf > 0 ? "inkoop → verkoop" : "toeslag over alle ma–vr-uren",
        },
        {
          label: "Apart opgegeven overuren",
          waarde:
            bedrag(p.overtimeChargeRate, " verkoop") ??
            tweeKanten(
              p.overtimeSurchargeBuy > 0 ? `+${formatHours(p.overtimeSurchargeBuy)}%` : null,
              p.overtimeSurchargeSell > 0 ? `+${formatHours(p.overtimeSurchargeSell)}%` : null,
            ),
        },
        { label: "Max. betaalde uren per dag", waarde: p.maxPaidHoursPerDay ? `${formatHours(p.maxPaidHoursPerDay)} uur` : null, sub: "pauze eraf" },
        { label: "Overuren in het contract", waarde: schoon(c?.rateOvertime) },
      ],
    },
    {
      id: "toeslagen",
      titel: "Toeslagen",
      velden: [
        { label: "Zaterdag", waarde: tweeKanten(toeslag(koop.saturday, false), toeslag(verkoop.saturday, false)), sub: schoon(c?.rateSaturday) ?? "inkoop → verkoop" },
        { label: "Zondag & feestdagen", waarde: tweeKanten(toeslag(koop.sunday, false), toeslag(verkoop.sunday, false)), sub: schoon(c?.rateSunday) ?? "inkoop → verkoop" },
        {
          label: "Weekend (oude afspraak)",
          waarde: tweeKanten(
            p.weekendSurchargeBuy > 0 ? `+${formatHours(p.weekendSurchargeBuy)}%` : null,
            p.weekendSurchargeSell > 0 ? `+${formatHours(p.weekendSurchargeSell)}%` : null,
          ),
          sub: "terugval zolang za/zo apart op 0 staan",
        },
        { label: "Offshore", waarde: tweeKanten(toeslag(koop.offshore, true), toeslag(verkoop.offshore, true)), sub: schoon(c?.rateOffshore) ?? "over alle uren van de week" },
        { label: "Ploegendienst (avond/nacht)", waarde: tweeKanten(toeslag(koop.shift, true), toeslag(verkoop.shift, true)), sub: schoon(c?.rateShift) ?? "over alle uren van de week" },
        { label: "Buitenland", waarde: tweeKanten(toeslag(koop.abroad, true), toeslag(verkoop.abroad, true)), sub: "over alle uren van de week" },
      ],
    },
    {
      id: "onkosten",
      titel: "Reiskosten & onkosten",
      velden: [
        {
          label: "Kilometers",
          waarde: tweeKanten(bedrag(p.kmRateBuy, " / km"), bedrag(p.kmRateSell, " / km")),
          sub: schoon(c?.kmRate) ?? "inkoop → verkoop",
        },
        { label: "Declaraties doorbelasten", waarde: null, sub: "staat per bonnetje (Bonnetjes), niet als vaste afspraak", geenVeld: true },
        { label: "Kost & inwoning", waarde: null, geenVeld: true },
        { label: "Gereedschap & PBM", waarde: null, sub: "wie levert wat", geenVeld: true },
      ],
    },
    {
      id: "factureren",
      titel: "Factureren",
      velden: [
        {
          label: "Factuurperiode klant",
          waarde: { MONTH: "Per maand", FOUR_WEEKS: "Per 4 weken", WEEK: "Per week" }[(x.billingCycle ?? "").toUpperCase()] ?? null,
        },
        { label: "Inleverritme", waarde: cadansLabel(x.cadans), sub: "volgt het ritme van de klant" },
        { label: "PO-nummer", waarde: schoon(p.poNumber), sub: "moet op elke factuur staan" },
        { label: "T.a.v.", waarde: schoon(p.invoiceAttention) },
        { label: "Projectleider", waarde: schoon(p.projectManager) },
        { label: "Factuurmail", waarde: schoon(p.invoiceEmail) ?? x.klantFactuurmail },
        { label: "Btw naar de klant", waarde: p.salesVatReverseCharge ? "Btw verlegd" : "21% btw" },
        {
          label: "Btw op zijn eigen factuur",
          waarde: zzp ? (p.vatReverseCharge ? "Btw verlegd" : "21% btw") : null,
          sub: zzp ? undefined : "geen eigen factuur",
        },
        { label: "Wie mag aftekenen", waarde: schoon(p.approverNames), sub: "bevoegde ondertekenaars bij de klant" },
      ],
    },
    {
      id: "betalen",
      titel: "Betalen",
      velden: [
        { label: "Betaaltermijn klant", waarde: x.klantTermijn ? `${x.klantTermijn} dagen` : null },
        {
          label: zzp ? "Betaaltermijn freelancer" : "Betaaltermijn",
          waarde: c?.paymentTermDays ? `${c.paymentTermDays} dagen` : null,
          sub: "uit het contract",
        },
        { label: "IBAN", waarde: schoon(x.iban) },
        { label: "G-rekening", waarde: null, sub: "verplicht bij inleners-aansprakelijkheid", geenVeld: true },
        { label: "WKA-percentage", waarde: null, sub: "deel van de factuur naar de G-rekening", geenVeld: true },
      ],
    },
    {
      id: "papieren",
      titel: "Papieren & naleving",
      velden: [
        { label: "Contract", waarde: c ? [schoon(c.number) ?? "zonder nummer", c.status].join(" · ") : null },
        { label: "Getekend op", waarde: c?.signDate ? formatDate(c.signDate) : null },
        { label: "KvK-nummer", waarde: schoon(x.kvkNumber) },
        { label: "Btw-nummer", waarde: schoon(x.vatNumber) },
        { label: "Opzegtermijn", waarde: schoon(c?.noticePeriod) },
        { label: "Verzekering (dekking)", waarde: schoon(c?.insuranceCover) },
        { label: "BAV / AVB apart", waarde: null, sub: "welke polis, welk polisnummer", geenVeld: true },
        { label: "Modelovereenkomst / VAR-nummer", waarde: null, geenVeld: true },
        { label: "Inlenersbeloning", waarde: null, sub: "cao en loongebouw van de klant", geenVeld: true },
        { label: "Concurrentie- / relatiebeding", waarde: null, geenVeld: true },
        { label: "Vakantie- & feestdagenregeling", waarde: null, sub: "los van de zondagtoeslag", geenVeld: true },
      ],
    },
  ];
}

/** Hoeveel van de afspraken zijn vastgelegd, en wat ontbreekt er nog. */
export function compleetheid(secties: readonly AfspraakSectie[]): {
  vastgelegd: number;
  leeg: number;
  /** Velden waarvoor nog geen kolom in de database bestaat. */
  geenVeld: number;
  totaal: number;
} {
  const velden = secties.flatMap((s) => s.velden);
  const vastgelegd = velden.filter((v) => v.waarde !== null).length;
  const geenVeld = velden.filter((v) => v.waarde === null && v.geenVeld).length;
  return { vastgelegd, leeg: velden.length - vastgelegd - geenVeld, geenVeld, totaal: velden.length };
}

/** De labels van alles wat nog niet vastgelegd is — voor het eindrapport. */
export function nietVastgelegd(secties: readonly AfspraakSectie[]): string[] {
  return secties.flatMap((s) => s.velden.filter((v) => v.waarde === null).map((v) => `${s.titel} · ${v.label}`));
}
