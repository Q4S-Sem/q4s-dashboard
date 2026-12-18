import type { Cadans } from "./inleverritme";
import type { WeekRow } from "./facturatie-week";
import type { CheckGroup } from "./facturatie-checks";
import type { ControlePunt, ControleStatus, VerzendInvoer } from "./verzendcontrole";
import { isDagtarief, sideSurcharges, tariefSuffix, type SurchargeConfig } from "./toeslag";
import { formatCurrency, formatHours, round2 } from "./utils";

// ---------------------------------------------------------------------------
// DE PURE KANT van de facturatie-hub (/facturatie en de vijf stappen eronder).
//
// Elke vraag die het scherm stelt, staat hier als één functie:
//   • verdeelWeek(rows)       — in welke kolom hoort elke week-regel?
//   • geldTegels(invoer)      — wat staat er op de geldtegels?
//   • stapStatus(invoer)      — bij welke stap ligt werk ("Begin hier")?
//   • uitzonderingen(rows)    — welke weken moet een mens afhandelen?
//   • groepeerOpenstaand(…)   — wie moet ons nog betalen / wie moeten wij nog?
//   • afspraakRegels(p)       — de afsprakenkaart van één plaatsing in woorden.
//   • verzendStand(punten)    — mag deze factuur de deur uit?
//
// Geen Prisma, geen fetch, geen `new Date()`: alles komt binnen als gewone
// gegevens. De pagina haalt op, dit bestand beslist. Zo is alles te testen
// zonder database (tests/facturatie-flow.test.ts) en kan het scherm er nooit
// een eigen rekensom naast zetten.
// ---------------------------------------------------------------------------

/** Kolom 3 groepeert per klant; een regel zonder klant valt hieronder. */
export const GEEN_KLANT = "Onbekende klant";

/** Eén klant met de weken die voor hem op de factuur kunnen. */
export type VersturenGroep = {
  klantNaam: string;
  rows: WeekRow[];
};

export type WeekVerdeling = {
  /** Kolom 1 — nog niets (of nog niet alles) ontvangen. */
  binnen: WeekRow[];
  /** Kolom 2 — er is iets mis en dat is nog niet bewust geaccepteerd. */
  controleren: WeekRow[];
  /** Kolom 3 — groen of geaccepteerd: klaar om naar de klant te gaan. */
  versturen: VersturenGroep[];
};

/**
 * Welke week-regel hoort in welke kolom? Elke regel landt in PRECIES ÉÉN kolom —
 * de vier `WeekStatus`-waarden zijn hier volledig afgedekt, zodat niemand
 * tussen de kolommen uit het zicht valt:
 *
 *   NIET_INGELEVERD / WACHT  → binnen       (we wachten op de freelancer)
 *   FOUT, niet geaccepteerd  → controleren  (een mens moet ernaar kijken)
 *   FOUT, wél geaccepteerd   → versturen    (bewust doorgezet, mét reden)
 *   KLAAR                    → versturen
 *
 * De volgorde binnen een kolom is de volgorde die binnenkomt (getWeekOverview
 * sorteert al op achternaam); alleen de klantgroepen van `versturen` gaan
 * alfabetisch, zodat dezelfde week er twee keer hetzelfde uitziet.
 */
export function verdeelWeek(rows: readonly WeekRow[]): WeekVerdeling {
  const binnen: WeekRow[] = [];
  const controleren: WeekRow[] = [];
  const perKlant = new Map<string, WeekRow[]>();

  for (const row of rows) {
    if (row.status === "NIET_INGELEVERD" || row.status === "WACHT") {
      binnen.push(row);
    } else if (row.status === "FOUT" && !row.geaccepteerd) {
      controleren.push(row);
    } else {
      const klant = row.klantNaam ?? GEEN_KLANT;
      const lijst = perKlant.get(klant) ?? [];
      lijst.push(row);
      perKlant.set(klant, lijst);
    }
  }

  const versturen: VersturenGroep[] = [...perKlant.entries()]
    .map(([klantNaam, eigen]) => ({ klantNaam, rows: eigen }))
    .sort((a, b) => a.klantNaam.localeCompare(b.klantNaam, "nl"));

  return { binnen, controleren, versturen };
}

// ===========================================================================
// De drie geldtegels
// ===========================================================================

/** Verkoopfacturen die de deur uit zijn maar nog niet binnen: dát is "te ontvangen". */
const OPEN_VERKOOP = ["SENT", "OVERDUE"];
/** Ontvangen freelancerfacturen die nog niet betaald zijn (en niet in geschil). */
const OPEN_INKOOP = ["NEW", "APPROVED"];

export type GeldInvoer = {
  /** Verkoopfacturen met hun totaal INCL. btw (Invoice.total). */
  verkoop: readonly { total: number; status: string }[];
  /** Ontvangen freelancerfacturen met hun bedrag incl. btw (ReceivedInvoice.amount). */
  inkoop: readonly { amount: number; status: string }[];
  /** Per plaatsing-week: de uren en de tarieven van die plaatsing. */
  marge: readonly { uren: number | null; costRate: number; chargeRate: number }[];
};

export type GeldTegels = {
  /** Wat klanten ons nog moeten betalen. */
  teOntvangen: number;
  /** Wat wij freelancers nog moeten betalen. */
  teBetalen: number;
  /** De marge van déze week: uren × (verkooptarief − inkooptarief). */
  marge: number;
};

/**
 * De drie bedragen boven de kolommen. Een week zonder uren (nog niets
 * ingeleverd) levert geen marge op — niet geraden, gewoon nul.
 */
export function geldTegels(invoer: GeldInvoer): GeldTegels {
  const teOntvangen = invoer.verkoop
    .filter((f) => OPEN_VERKOOP.includes(f.status))
    .reduce((som, f) => som + f.total, 0);

  const teBetalen = invoer.inkoop
    .filter((f) => OPEN_INKOOP.includes(f.status))
    .reduce((som, f) => som + f.amount, 0);

  const marge = invoer.marge.reduce(
    (som, r) => som + (r.uren ?? 0) * (r.chargeRate - r.costRate),
    0,
  );

  return { teOntvangen: round2(teOntvangen), teBetalen: round2(teBetalen), marge: round2(marge) };
}

// ===========================================================================
// De vijf stappen van de hub — en welke als eerste werk heeft
// ===========================================================================

/** De stappen van de facturatie, in de volgorde waarin je ze doet. */
export type StapKey = "inleveren" | "uitzonderingen" | "versturen" | "betalen" | "openstaand";

export type StapInvoer = {
  /** Hoeveel mensen moesten iets inleveren, en van hoeveel is alles binnen. */
  inleveren: { verwacht: number; binnen: number };
  /** Weken met een fout of opmerking die nog een beslissing nodig hebben. */
  uitzonderingen: number;
  /** Conceptfacturen: hoeveel mogen de deur uit, hoeveel zijn geblokkeerd. */
  versturen: { klaar: number; geblokkeerd: number };
  /** Goedgekeurde freelancerfacturen die open staan, en hoeveel daarvan te laat. */
  betalen: { open: number; teLaat: number };
  /** Wat klanten ons nog moeten betalen (incl. btw) en hoeveel facturen te laat zijn. */
  openstaand: { bedrag: number; teLaat: number };
};

export type Stap = {
  key: StapKey;
  titel: string;
  /** Eén regel status in gewone taal — precies wat op de kaart komt. */
  regel: string;
  /** Het getal bij de stap; bij "openstaand" het aantal te late facturen. */
  aantal: number;
  /** Ligt hier werk? Alleen deze stappen komen in aanmerking voor "Begin hier". */
  werk: boolean;
};

const meervoud = (n: number, een: string, meer: string) => (n === 1 ? een : meer);

/**
 * De vijf stap-kaarten van de hub. De volgorde is de werkvolgorde en staat
 * vast: eerst moet alles binnen zijn, dan de uitzonderingen, dan kan er
 * gefactureerd, betaald en nagebeld worden.
 *
 * `werk` is bewust streng: het is de voorwaarde voor "Begin hier", dus alleen
 * waar iemand nú iets te doen heeft. Openstaand geld is pas werk als het te
 * laat is — een factuur die netjes binnen de termijn open staat vraagt niets.
 */
export function stapStatus(x: StapInvoer): Stap[] {
  const nogIn = Math.max(0, x.inleveren.verwacht - x.inleveren.binnen);
  const teVersturen = x.versturen.klaar + x.versturen.geblokkeerd;

  return [
    {
      key: "inleveren",
      titel: "Inleveren",
      aantal: nogIn,
      werk: nogIn > 0,
      regel:
        x.inleveren.verwacht === 0
          ? "Niemand hoeft deze periode iets in te leveren."
          : nogIn === 0
            ? `Alles binnen — ${x.inleveren.binnen} van ${x.inleveren.verwacht}.`
            : `${x.inleveren.binnen} van ${x.inleveren.verwacht} binnen — ${nogIn} ${meervoud(nogIn, "persoon moet", "mensen moeten")} nog sturen.`,
    },
    {
      key: "uitzonderingen",
      titel: "Uitzonderingen",
      aantal: x.uitzonderingen,
      werk: x.uitzonderingen > 0,
      regel:
        x.uitzonderingen === 0
          ? "Geen uitzonderingen. Alles wat binnenkwam klopte."
          : `${x.uitzonderingen} ${meervoud(x.uitzonderingen, "week wacht", "weken wachten")} op een beslissing.`,
    },
    {
      key: "versturen",
      titel: "Versturen",
      aantal: teVersturen,
      werk: teVersturen > 0,
      regel:
        teVersturen === 0
          ? "Nog geen conceptfactuur klaar."
          : x.versturen.geblokkeerd === 0
            ? `${x.versturen.klaar} ${meervoud(x.versturen.klaar, "factuur staat", "facturen staan")} klaar om te versturen.`
            : `${x.versturen.klaar} klaar, ${x.versturen.geblokkeerd} geblokkeerd door de verzendcontrole.`,
    },
    {
      key: "betalen",
      titel: "Betalen",
      aantal: x.betalen.open,
      werk: x.betalen.open > 0,
      regel:
        x.betalen.open === 0
          ? "Geen goedgekeurde freelancerfactuur open."
          : x.betalen.teLaat === 0
            ? `${x.betalen.open} ${meervoud(x.betalen.open, "factuur", "facturen")} te betalen, niets te laat.`
            : `${x.betalen.open} te betalen, waarvan ${x.betalen.teLaat} te laat.`,
    },
    {
      key: "openstaand",
      titel: "Openstaand",
      aantal: x.openstaand.teLaat,
      werk: x.openstaand.teLaat > 0,
      regel:
        x.openstaand.bedrag === 0
          ? "Niets openstaand bij klanten."
          : x.openstaand.teLaat === 0
            ? `${formatCurrency(x.openstaand.bedrag)} openstaand, alles binnen de termijn.`
            : `${formatCurrency(x.openstaand.bedrag)} openstaand, waarvan ${x.openstaand.teLaat} ${meervoud(x.openstaand.teLaat, "factuur", "facturen")} te laat.`,
    },
  ];
}

/** De eerste stap waar werk ligt — dát is waar "Begin hier" naar wijst. */
export function eersteStap(stappen: readonly Stap[]): Stap | null {
  return stappen.find((s) => s.werk) ?? null;
}

// ===========================================================================
// Uitzonderingen — de enige lijst die een mens nog moet afhandelen
// ===========================================================================

/**
 * Alleen de weken waar iets aan de hand is, belangrijkste bovenaan:
 *
 *   1. fouten die nog niemand bewust geaccepteerd heeft (meeste fouten eerst)
 *   2. fouten die wél geaccepteerd zijn (staan al klaar, maar lees ze na)
 *   3. groene weken met alleen een opmerking
 *
 * Een week zonder fout en zonder opmerking hoort hier niet: die gaat vanzelf
 * door. Een week waarvan nog niets binnen is ook niet — die staat bij Inleveren.
 */
export function uitzonderingen(rows: readonly WeekRow[]): WeekRow[] {
  const rang = (r: WeekRow) =>
    r.aantalFouten > 0 ? (r.geaccepteerd ? 1 : 0) : 2;
  return rows
    .filter((r) => r.status !== "NIET_INGELEVERD" && (r.aantalFouten > 0 || r.aantalWaarschuwingen > 0))
    .sort(
      (a, b) =>
        rang(a) - rang(b) ||
        b.aantalFouten - a.aantalFouten ||
        b.aantalWaarschuwingen - a.aantalWaarschuwingen ||
        a.naam.localeCompare(b.naam, "nl"),
    );
}

/**
 * De uitzonderingen die nog een BESLISSING nodig hebben: een fout die nog
 * niemand bewust geaccepteerd heeft. Dit is het getal op de hub en op de tegel,
 * zodat de teller en de lijst nooit iets anders zeggen.
 */
export function teBeslissen(rows: readonly WeekRow[]): WeekRow[] {
  return uitzonderingen(rows).filter((r) => r.aantalFouten > 0 && !r.geaccepteerd);
}

/**
 * Hoeveel mensen moesten er iets inleveren, en van hoeveel is ALLES binnen?
 * Een urenstaat zonder factuur is niet binnen — daar kan nog niets mee. Iemand
 * in loondienst stuurt geen eigen factuur en is binnen met alleen zijn staat.
 */
export function inleverStand(
  rijen: readonly { timesheetOntvangen: boolean; factuurOntvangen: boolean; factuurNvt: boolean }[],
): { verwacht: number; binnen: number } {
  return {
    verwacht: rijen.length,
    binnen: rijen.filter((r) => r.timesheetOntvangen && (r.factuurNvt || r.factuurOntvangen)).length,
  };
}

// ===========================================================================
// Openstaand (A4): wie moet ons nog betalen, wie moeten wij nog betalen
// ===========================================================================

/** Eén openstaande factuur, al teruggebracht tot waar hij bij hoort. */
export type OpenRegel = {
  /** De klant (te ontvangen) of de ZZP'er (te betalen). */
  groep: string;
  /** Het bedrag incl. btw. */
  bedrag: number;
  /** Vervaldatum; null = niet vastgelegd. */
  vervalt: Date | null;
  /** Telefoonnummer van de klant — voor de belknop. Leeg/null = niet bekend. */
  telefoon?: string | null;
  /** De factuur zelf, zodat de groep naar de langst te late kan doorlinken. */
  id?: string | null;
};

export type OpenGroep = {
  naam: string;
  aantal: number;
  bedrag: number;
  /** Hoeveel facturen van deze groep zijn over hun vervaldatum. */
  teLaat: number;
  /** Wat als eerste vervalt — de volgorde waarin je ze oppakt. */
  eerste: Date | null;
  /** Het eerste telefoonnummer dat bij deze groep bekend is; null = geen. */
  telefoon: string | null;
  /**
   * De factuur die het LÁNGST te laat is: daar begin je met herinneren, en
   * daarheen wijst de knop. Niets te laat (of geen id meegegeven) → null.
   */
  langstTeLaatId: string | null;
};

/**
 * Open facturen per klant of per ZZP'er, met wat het eerst vervalt bovenaan.
 * Eén sorteerregel voor beide kolommen: vroegste vervaldatum eerst, dus staat
 * iets te laat dan staat het automatisch boven. Zonder vervaldatum achteraan.
 */
export function groepeerOpenstaand(regels: readonly OpenRegel[], now: Date): OpenGroep[] {
  const perGroep = new Map<string, OpenGroep>();
  // Bij welke vervaldatum hoort de `langstTeLaatId` die we nu hebben.
  const langstTeLaat = new Map<string, Date>();
  for (const r of regels) {
    const g =
      perGroep.get(r.groep) ??
      { naam: r.groep, aantal: 0, bedrag: 0, teLaat: 0, eerste: null, telefoon: null, langstTeLaatId: null };
    g.aantal++;
    g.bedrag = round2(g.bedrag + r.bedrag);
    if (!g.telefoon && r.telefoon?.trim()) g.telefoon = r.telefoon.trim();
    if (r.vervalt) {
      if (r.vervalt.getTime() < now.getTime()) {
        g.teLaat++;
        const huidig = langstTeLaat.get(r.groep);
        if (r.id && (!huidig || r.vervalt.getTime() < huidig.getTime())) {
          g.langstTeLaatId = r.id;
          langstTeLaat.set(r.groep, r.vervalt);
        }
      }
      if (!g.eerste || r.vervalt.getTime() < g.eerste.getTime()) g.eerste = r.vervalt;
    }
    perGroep.set(r.groep, g);
  }
  return [...perGroep.values()].sort((a, b) => {
    if (a.eerste && b.eerste) return a.eerste.getTime() - b.eerste.getTime() || a.naam.localeCompare(b.naam, "nl");
    if (a.eerste) return -1;
    if (b.eerste) return 1;
    return a.naam.localeCompare(b.naam, "nl");
  });
}

/** De voet onder een kolom: hoeveel facturen, hoeveel geld, hoeveel te laat. */
export function openstaandTotaal(groepen: readonly OpenGroep[]): {
  aantal: number;
  bedrag: number;
  teLaat: number;
} {
  return {
    aantal: groepen.reduce((s, g) => s + g.aantal, 0),
    bedrag: round2(groepen.reduce((s, g) => s + g.bedrag, 0)),
    teLaat: groepen.reduce((s, g) => s + g.teLaat, 0),
  };
}

// ===========================================================================
// De verzendcontrole op het scherm (A2)
// ===========================================================================

export type VerzendStand = {
  toon: ControleStatus;
  /** De pil naast de factuur: "2 fouten" / "let op" / "klaar". */
  label: string;
  fouten: number;
  waarschuwingen: number;
  /** Mag hij zonder overrule de deur uit? */
  mag: boolean;
};

/** De samenvatting van `verzendControle()` voor de pil en de verstuurknop. */
export function verzendStand(punten: readonly ControlePunt[]): VerzendStand {
  const fouten = punten.filter((p) => p.status === "fout").length;
  const waarschuwingen = punten.filter((p) => p.status === "letop").length;
  return {
    toon: fouten > 0 ? "fout" : waarschuwingen > 0 ? "letop" : "ok",
    label: fouten > 0 ? `${fouten} ${meervoud(fouten, "fout", "fouten")}` : waarschuwingen > 0 ? "let op" : "klaar",
    fouten,
    waarschuwingen,
    mag: fouten === 0,
  };
}

/**
 * Eén conceptfactuur zoals het scherm hem nodig heeft: de regel in de tabel
 * plus de volledige invoer voor `verzendControle`. Wat niet te bepalen is
 * (bijv. vorige totalen) blijft leeg — dan valt die controle gewoon weg.
 */
export type ConceptFactuur = {
  id: string;
  naam: string;
  klantNaam: string;
  periodeLabel: string;
  bedrag: number;
  invoer: VerzendInvoer;
  /**
   * Controles die met de gegevens van nu niet uit te voeren zijn. Die staan
   * grijs in het paneel: liever eerlijk "niet te bepalen" dan een vinkje over
   * iets dat we niet weten.
   */
  nietTeBepalen: string[];
  /** De bestaande factuurpagina; null = Testmodus (knop dood). */
  href: string | null;
};

// ===========================================================================
// Inleverritme per persoon (A1)
// ===========================================================================

/** Eén regel op "Inleveren": wie moet wat, wanneer, en wat is er al binnen. */
export type InleverRij = {
  key: string;
  naam: string;
  klantNaam: string | null;
  /** Het ritme van deze persoon (uit het facturatieritme van de klant). */
  cadans: Cadans;
  /** De periode waarover het nu gaat, bijv. "week 49" of "november 2026". */
  periodeLabel: string;
  timesheetOntvangen: boolean;
  factuurOntvangen: boolean;
  /** Iemand in loondienst stuurt geen eigen factuur. */
  factuurNvt: boolean;
  /** Alleen bij een eerdere open week: de week van deze regel ("2026-W45"). */
  weekKey?: string;
  /** Fouten + opmerkingen uit de controle van wat binnen is; > 0 = oranje. */
  opmerkingen: number;
  /** Voornaam voor de herinneringsmail. */
  voornaam: string;
  isZZP: boolean;
  /** Het dossier van deze week; null = Testmodus of geen plaatsing. */
  href: string | null;
  /** Wie er herinnerd moet worden; null = Testmodus (de knop blijft dan dood). */
  consultantId: string | null;
};

/** Wit (null) = er mist nog iets; groen = alles binnen en klopt; oranje = alles binnen maar met opmerkingen. */
export function inleverKleur(r: InleverRij): "groen" | "oranje" | null {
  if (!r.timesheetOntvangen || (!r.factuurNvt && !r.factuurOntvangen)) return null;
  return r.opmerkingen > 0 ? "oranje" : "groen";
}

/**
 * Het inleverritme dat bij een klant hoort. De klant bepaalt wanneer er
 * gefactureerd wordt (`Client.billingCycle`), en dus wanneer de urenstaten
 * binnen moeten zijn. Onbekend of leeg = elke week, het ritme van de meeste
 * mensen. Een eigen ritme per persoon komt pas met de database-overstap (zie
 * docs/processen/A1-week-verwerken.md).
 */
export function cadansVanKlant(billingCycle: string | null | undefined, vanaf: Date): Cadans {
  const cycle = (billingCycle ?? "").trim().toUpperCase();
  if (cycle === "MONTH") return { soort: "maand" };
  if (cycle === "FOUR_WEEKS") return { soort: "weken", n: 4, vanaf };
  return { soort: "week" };
}

// ===========================================================================
// De afsprakenkaart per persoon (A1)
// ===========================================================================

export type AfspraakGroep = "tarief" | "overuren" | "toeslagen" | "factuur";

/** Eén leesbare regel op de kaart. */
export type AfspraakRegel = {
  groep: AfspraakGroep;
  label: string;
  waarde: string;
  /** Kleine toelichting onder het label. */
  sub?: string;
};

/** De plaatsing zoals de kaart hem leest: de toeslagmotor plus de afspraken. */
export type AfspraakPlaatsing = SurchargeConfig & {
  maxPaidHoursPerDay?: number | null;
  poNumber?: string | null;
  invoiceAttention?: string | null;
  projectManager?: string | null;
  /** Btw verlegd naar de klant (verkoopfactuur). */
  salesVatReverseCharge?: boolean;
  /** Btw verlegd op de factuur die de freelancer zelf stuurt. */
  vatReverseCharge?: boolean;
  /** false = loondienst: geen eigen factuur, dus geen btw-afspraak daarover. */
  isZZP?: boolean;
};

/** "+25%" of "+ € 7,50/u" — hoe een toeslag op de kaart komt te staan. */
function toeslagWaarde(set: { value: number; unit: "PCT" | "FIXED" }): string {
  return set.unit === "FIXED" ? `+ ${formatCurrency(set.value)}/u` : `+${formatHours(set.value)}%`;
}

/**
 * De afspraken van één plaatsing als leesbare regels — tarief, de
 * overuren-trappen, de toeslagen en wat er op de factuur moet. Alleen wat
 * daadwerkelijk is afgesproken: een toeslag van 0% levert geen regel op, zodat
 * de kaart laat zien wat er geldt en niet wat er niet geldt.
 *
 * Alle percentages komen van de VERKOOP-zijde (`sideSurcharges(p, "sell")`):
 * dat is de afspraak met de klant, en daarmee rekent de verkoopfactuur.
 */
export function afspraakRegels(p: AfspraakPlaatsing): AfspraakRegel[] {
  const regels: AfspraakRegel[] = [];
  const eenheid = tariefSuffix(p);
  const add = (groep: AfspraakGroep, label: string, waarde: string, sub?: string) =>
    regels.push({ groep, label, waarde, ...(sub ? { sub } : {}) });

  // --- Tarief ---------------------------------------------------------------
  add(
    "tarief",
    "Tarief inkoop → verkoop",
    `${formatCurrency(p.costRate)}${eenheid} → ${formatCurrency(p.chargeRate)}${eenheid}`,
  );
  add("tarief", "Marge", `${formatCurrency(round2(p.chargeRate - p.costRate))}${eenheid}`);

  const sell = sideSurcharges(p, "sell");

  // --- Overuren (de trappen uit het contract) -------------------------------
  // Treden gelden per uur; bij een dagtarief bestaat "het 9e uur" niet.
  const vanaf = isDagtarief(p) ? null : (p.otFromHours ?? null);
  if (vanaf != null && vanaf > 0) {
    const t1 = Math.max(0, p.ot1Hours ?? 2);
    add("overuren", `Tot en met ${formatHours(vanaf)} uur per dag`, "100%", "normaal tarief");
    if (sell.weekday.value > 0 && t1 > 0) {
      add(
        "overuren",
        t1 === 1 ? `Uur ${formatHours(vanaf + 1)}` : `Uur ${formatHours(vanaf + 1)} t/m ${formatHours(vanaf + t1)}`,
        toeslagWaarde(sell.weekday),
        "trap 1",
      );
    }
    if (sell.weekday2.value > 0) {
      add("overuren", `Vanaf uur ${formatHours(vanaf + t1 + 1)}`, toeslagWaarde(sell.weekday2), "trap 2");
    }
  } else if (sell.weekday.value > 0) {
    add("overuren", "Toeslag doordeweeks", toeslagWaarde(sell.weekday), "over alle ma–vr-uren");
  }
  // Apart opgegeven overuren (bovenop de dagregels) hebben hun eigen tarief.
  if (p.overtimeChargeRate != null && p.overtimeChargeRate > 0) {
    add("overuren", "Apart opgegeven overuren", `${formatCurrency(p.overtimeChargeRate)}/u`, "vast overurentarief");
  } else if (p.overtimeSurchargeSell > 0) {
    add("overuren", "Apart opgegeven overuren", `+${formatHours(p.overtimeSurchargeSell)}%`);
  }
  if (p.maxPaidHoursPerDay != null && p.maxPaidHoursPerDay > 0) {
    add("overuren", "Max. betaalde uren per dag", formatHours(p.maxPaidHoursPerDay));
  }

  // --- Toeslagen ------------------------------------------------------------
  const zaZo: [keyof typeof sell, string][] = [
    ["saturday", "Zaterdag"],
    ["sunday", "Zondag & feestdagen"],
  ];
  for (const [key, label] of zaZo) {
    if (sell[key].value > 0) add("toeslagen", label, toeslagWaarde(sell[key]));
    else if (p.weekendSurchargeSell > 0) add("toeslagen", label, `+${formatHours(p.weekendSurchargeSell)}%`, "weekendtoeslag");
  }
  const vlaggen: [keyof typeof sell, string, string][] = [
    ["offshore", "Offshore", "over alle uren van de week"],
    ["shift", "Ploegendienst (avond/nacht)", "over alle uren van de week"],
    ["abroad", "Buitenland", "over alle uren van de week"],
  ];
  for (const [key, label, sub] of vlaggen) {
    if (sell[key].enabled && sell[key].value > 0) add("toeslagen", label, toeslagWaarde(sell[key]), sub);
  }
  if (p.kmRateSell > 0) {
    add(
      "toeslagen",
      "Kilometers",
      `${formatCurrency(p.kmRateSell)} / km`,
      p.kmRateBuy > 0 && p.kmRateBuy !== p.kmRateSell ? `wij betalen ${formatCurrency(p.kmRateBuy)} / km` : undefined,
    );
  }

  // --- Wat er op de factuur moet --------------------------------------------
  if (p.poNumber?.trim()) add("factuur", "PO-nummer", p.poNumber.trim(), "moet op elke factuur staan");
  if (p.invoiceAttention?.trim()) add("factuur", "T.a.v.", p.invoiceAttention.trim());
  if (p.projectManager?.trim()) add("factuur", "Projectleider", p.projectManager.trim());
  add("factuur", "Btw naar de klant", p.salesVatReverseCharge ? "Btw verlegd" : "21% btw");
  if (p.isZZP !== false) {
    add("factuur", "Btw op zijn eigen factuur", p.vatReverseCharge ? "Btw verlegd" : "21% btw");
  }

  return regels;
}

/** Eén uitzonderings-vinkje per persoon (mockup `mockups/a1-afspraken.html`). */
export type AfspraakVinkje = {
  key: "herinnering" | "portaal" | "loon" | "btw" | "zelf";
  label: string;
  sub: string;
  aan: boolean;
  /** Ligt deze keuze al in de database vast? Zo niet: v2 toont hem, nog zonder opslag. */
  vastgelegd: boolean;
};

/**
 * De vijf uitzonderingen per persoon. Twee ervan staan al in de database (btw
 * verlegd en loondienst); de andere drie krijgen hun kolom pas bij de overstap
 * (zie "Bij livegang nodig" in docs/processen/A1-week-verwerken.md). Die staan
 * daarom op hun standaardwaarde met `vastgelegd: false` — zo liegt het scherm
 * niet over wat er bewaard is.
 */
export function afspraakVinkjes(x: {
  isZZP: boolean;
  vatReverseCharge: boolean;
  herinnering?: boolean;
  viaPortaal?: boolean;
  altijdZelf?: boolean;
}): AfspraakVinkje[] {
  return [
    {
      key: "herinnering",
      label: "Herinnering sturen op woensdag 08:00",
      sub: "Uitzetten als je deze persoon zelf belt",
      aan: x.herinnering ?? true,
      vastgelegd: false,
    },
    {
      key: "portaal",
      label: "Uren komen via het klantportaal",
      sub: "Geen handtekening op de timesheet nodig; de portaal-export is het bewijs",
      aan: x.viaPortaal ?? false,
      vastgelegd: false,
    },
    {
      key: "loon",
      label: "Loon in plaats van factuur",
      sub: "Geen ZZP-factuur verwacht (detachering in loondienst)",
      aan: !x.isZZP,
      vastgelegd: true,
    },
    {
      key: "btw",
      label: "Btw verlegd",
      sub: "De factuur van deze persoon is 0% btw",
      aan: x.vatReverseCharge,
      vastgelegd: true,
    },
    {
      key: "zelf",
      label: "Altijd zelf controleren",
      sub: "Nooit automatisch doorzetten, ook niet als alles klopt",
      aan: x.altijdZelf ?? false,
      vastgelegd: false,
    },
  ];
}

// ===========================================================================
// Landcode uit de klantkaart
// ===========================================================================

/** Landnaam → landcode, in NL, EN en de eigen taal. */
const LANDEN: Record<string, string> = {
  nederland: "NL", netherlands: "NL", holland: "NL", "the netherlands": "NL",
  belgie: "BE", "belgië": "BE", belgium: "BE", belgique: "BE",
  duitsland: "DE", germany: "DE", deutschland: "DE",
  frankrijk: "FR", france: "FR",
  "verenigd koninkrijk": "GB", "united kingdom": "GB", engeland: "GB", england: "GB",
  denemarken: "DK", denmark: "DK", danmark: "DK",
  noorwegen: "NO", norway: "NO", norge: "NO",
  zweden: "SE", sweden: "SE", sverige: "SE",
  finland: "FI", suomi: "FI",
  polen: "PL", poland: "PL", polska: "PL",
  spanje: "ES", spain: "ES", espana: "ES", "españa": "ES",
  italie: "IT", "italië": "IT", italy: "IT", italia: "IT",
  portugal: "PT",
  oostenrijk: "AT", austria: "AT", "österreich": "AT",
  zwitserland: "CH", switzerland: "CH", schweiz: "CH",
  luxemburg: "LU", luxembourg: "LU",
  ierland: "IE", ireland: "IE",
  tsjechie: "CZ", "tsjechië": "CZ", czechia: "CZ", "czech republic": "CZ",
  slowakije: "SK", slovakia: "SK",
  roemenie: "RO", "roemenië": "RO", romania: "RO",
  hongarije: "HU", hungary: "HU",
  "verenigde arabische emiraten": "AE", "united arab emirates": "AE",
};

/**
 * De landcode van een klant. `Client.country` is een vrij veld met een
 * landNAAM ("Nederland"), terwijl de btw-controle in verzendcontrole.ts een
 * CODE verwacht ("NL") — zonder deze omzetting zou elke Nederlandse klant als
 * buitenlands gelden. Leeg = geen land vastgelegd, en dan is het onze eigen
 * (Nederlandse) klant. Een onbekend land laten we staan: dan zegt de controle
 * er wél iets over in plaats van het stil goed te keuren.
 */
export function landCode(land: string | null | undefined): string {
  const raw = (land ?? "").trim();
  if (!raw) return "NL";
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  return LANDEN[raw.toLowerCase()] ?? raw.toUpperCase();
}

// ===========================================================================
// Nieuwe facturatie (v2): labels, bron per controle, voorstellen
// ===========================================================================

/** Wat er op de stappenbalk van "Deze week" staat (openstaand is een eigen pagina). */
export const STAP_LABEL = {
  inleveren: "Binnen",
  uitzonderingen: "Controleren",
  versturen: "Versturen",
  betalen: "Betalen",
} as const satisfies Partial<Record<StapKey, string>>;

export type CheckBron = "urenstaat" | "factuur" | "contract" | "klantprofiel" | "dossier";

/** Waar een controle zijn "zo hoort het" vandaan haalt — getoond naast elke fout. */
export function bronVanCheck(c: { id: string; group: CheckGroup }): CheckBron {
  if (c.group === "contract" || /tarief|overuren|toeslagen|marge/.test(c.id)) return "contract";
  if (c.id === "timesheet-handtekening" || c.id === "factuur-geadresseerde") return "klantprofiel";
  if (c.group === "timesheet") return "urenstaat";
  if (c.group === "factuur" || c.group === "fraude") return "factuur";
  return "dossier";
}

/**
 * "Leren": hetzelfde veld bij dezelfde plaatsing ≥2× met de hand gecorrigeerd →
 * voorstel om de afspraak bij te werken. Nooit stil automatisch.
 */
export function afspraakVoorstellen(
  correcties: readonly { placementId: string; velden: readonly string[] }[],
): { placementId: string; veld: string; aantal: number }[] {
  const tel = new Map<string, { placementId: string; veld: string; aantal: number }>();
  for (const c of correcties) {
    for (const veld of new Set(c.velden)) {
      const k = `${c.placementId}\u0000${veld}`;
      const t = tel.get(k) ?? { placementId: c.placementId, veld, aantal: 0 };
      t.aantal += 1;
      tel.set(k, t);
    }
  }
  return [...tel.values()].filter((t) => t.aantal >= 2).sort((a, b) => b.aantal - a.aantal);
}

/** Aantekening-soort voor weggeklikte voorstellen (zelfde mechaniek als een weeknotitie). */
export const VOORSTEL_ENTITY = "facturatie-voorstel";
export const NEGEER_KEY = "negeer";

/**
 * De sleutel waaronder één voorstel bewaard wordt (plaatsing + veld). Dezelfde
 * vorm als `weekEntityId`: wat vóór de laatste dubbele punt staat is de plaatsing.
 */
export function voorstelKey(placementId: string, veld: string): string {
  return `${placementId}:${veld}`;
}

/**
 * Haal de voorstellen weg die iemand met "Negeren" heeft weggeklikt. Het
 * voorstel zélf blijft kloppen (de correcties staan er nog); we tonen het alleen
 * niet meer. Komt er daarna een NIEUWE correctie bij, dan telt `aantal` hoger dan
 * toen hij genegeerd werd en verschijnt hij opnieuw — zo blijft wegklikken een
 * "niet nu" en geen "nooit meer".
 */
export function zonderGenegeerd<T extends { placementId: string; veld: string; aantal: number }>(
  voorstellen: readonly T[],
  /** Sleutel (`voorstelKey`) → bij welk aantal correcties hij weggeklikt is. */
  genegeerd: Readonly<Record<string, number>>,
): T[] {
  return voorstellen.filter((v) => {
    const bij = genegeerd[voorstelKey(v.placementId, v.veld)];
    return bij === undefined || v.aantal > bij;
  });
}
