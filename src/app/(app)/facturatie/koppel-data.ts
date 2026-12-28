import { db } from "@/lib/db";
import { inkoopVervaldatum, type InkoopLijstRij, type VerkoopLijstRij } from "@/lib/facturatie-lijsten";
import { verkoopWeek } from "@/lib/weekcijfers";
import {
  koppelTimesheets,
  wekenVanFactuur,
  wekenVanRegels,
  type TimesheetWeek,
} from "@/lib/inkoop-timesheet";
import { zzpTermijn } from "@/lib/betalingen";
import { computeTimesheetMoney } from "@/lib/toeslag";
import { formatDate, round2 } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { mondayVanIsoWeek, ontleedWeekKey, weekKeyVanDatum } from "@/lib/wizard-weeknav";

// ---------------------------------------------------------------------------
// De ECHTE gegevens achter /facturatie/inkoop en /facturatie/verkoop, in de vorm
// die `src/lib/facturatie-lijsten.ts` beschrijft. Eén plek, omdat de twee lijsten
// elkaars tegenhanger tonen: wat de één "periode" noemt moet de ander exact zo
// noemen, anders vinden ze elkaar niet.
//
// Hier wordt alleen OPGEHAALD en in vorm gebracht. De koppeling, de marge en de
// voorcontrole gebeuren in `src/lib/factuur-koppel.ts`, de koppeling met de
// urenstaten in `src/lib/inkoop-timesheet.ts`; de weergaven en de statuspil in
// `src/lib/facturatie-lijsten.ts`.
// ---------------------------------------------------------------------------

/** Nooit de hele administratie inlezen: de laatste N facturen per lijst. */
const MAX_RIJEN = 400;

/** "week 48", "week 46–48" of de datums als er geen week bekend is. */
function periodeLabelVan(periodes: readonly string[], start: Date | null, eind: Date | null): string {
  const nummers = periodes.flatMap((p) => {
    const d = ontleedWeekKey(p);
    return d ? [d.isoWeek] : [];
  });
  if (nummers.length === 1) return `week ${nummers[0]}`;
  if (nummers.length > 1) return `week ${Math.min(...nummers)}–${Math.max(...nummers)}`;
  if (start && eind && start.getTime() !== eind.getTime()) return `${formatDate(start)} – ${formatDate(eind)}`;
  if (start) return formatDate(start);
  return "onbekend";
}

type Gelezen = {
  hours: number | null;
  hourlyRate: number | null;
  kilometers: number | null;
  iban: string | null;
  poNumber: string | null;
};

/** De velden uit `ReceivedInvoice.extractedJson` die de lijst nodig heeft. */
function gelezenVelden(json: string | null): Gelezen {
  const leeg: Gelezen = { hours: null, hourlyRate: null, kilometers: null, iban: null, poNumber: null };
  if (!json) return leeg;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const getal = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const tekst = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
    return {
      // 0 = niet kunnen lezen, geen echt tarief of aantal.
      hours: getal(raw.hours) || null,
      hourlyRate: getal(raw.hourlyRate) || null,
      kilometers: getal(raw.kilometers),
      iban: tekst(raw.iban),
      poNumber: tekst(raw.poNumber),
    };
  } catch {
    // Kapotte JSON = niets uitgelezen; nooit de pagina laten vallen.
    return leeg;
  }
}

type PlaatsingKeuze = {
  id: string;
  startDate: Date;
  endDate: Date | null;
  status: string;
  costRate: number;
  rateUnit: string;
  poNumber: string | null;
  client: { companyName: string } | null;
};

/**
 * Welke plaatsing hoort bij deze factuur? Een ontvangen factuur kent alleen de
 * persoon, dus we zoeken de plaatsing die in de gefactureerde periode liep.
 * Lukt dat niet, dan de actieve plaatsing — en anders de meest recente.
 */
function plaatsingVoorPeriode(plaatsingen: PlaatsingKeuze[], op: Date | null): PlaatsingKeuze | null {
  if (plaatsingen.length === 0) return null;
  if (op) {
    const t = op.getTime();
    const raakt = plaatsingen.find((p) => p.startDate.getTime() <= t && (!p.endDate || p.endDate.getTime() >= t));
    if (raakt) return raakt;
  }
  return plaatsingen.find((p) => p.status === "ACTIVE") ?? plaatsingen[0];
}

/**
 * De urenstaat van elke gevraagde plaatsing-week ("<placementId>|2026-W48"), in
 * de vorm die `src/lib/inkoop-timesheet.ts` koppelt: uren, km, status, wat wij
 * over die week verwachten te betalen, en of de week al op een eigen inkoop- of
 * verkoopfactuur staat (`purchaseLine` / `invoiceLine`).
 *
 * Een CONCEPT-urenstaat (DRAFT) telt wel als "er is een urenstaat" — je ziet hem
 * met zijn status — maar levert geen verwacht bedrag: dat is niet vastgelegd en
 * zou de bedrag-vergelijking laten liegen.
 */
async function urenstatenPerWeek(sleutels: Set<string>): Promise<Map<string, TimesheetWeek>> {
  const uit = new Map<string, TimesheetWeek>();
  const paren = [...sleutels].flatMap((s) => {
    const [placementId, weekKey] = s.split("|");
    const d = ontleedWeekKey(weekKey);
    return d ? [{ placementId, weekKey, monday: mondayVanIsoWeek(d.year, d.isoWeek) }] : [];
  });
  if (paren.length === 0) return uit;

  // Exact op de maandag, net als de unieke sleutel placementId_weekStart die de
  // app zelf schrijft. Zou een geïmporteerde week op een ander tijdstip staan,
  // dan vindt hij hem niet en blijft de week "ontbreekt" — liever dat dan de
  // uren van de verkeerde week.
  const staten = await db.timesheet.findMany({
    where: {
      placementId: { in: [...new Set(paren.map((p) => p.placementId))] },
      weekStart: { in: paren.map((p) => p.monday) },
    },
    include: {
      entries: { select: { date: true, hours: true, kilometers: true } },
      placement: true,
      purchaseLine: { select: { purchaseInvoice: { select: { id: true, number: true } } } },
      invoiceLine: { select: { invoice: { select: { id: true, number: true } } } },
    },
  });
  for (const t of staten) {
    const key = weekKeyVanDatum(ymd(t.weekStart));
    if (!key) continue;
    const geld = computeTimesheetMoney(
      { entries: t.entries, overtimeHours: t.overtimeHours, kilometers: t.kilometers },
      t.placement,
    );
    // Km staan op de week, of (als dat veld leeg is) opgeteld uit de dagen.
    const dagKm = round2(t.entries.reduce((s, e) => s + (e.kilometers ?? 0), 0));
    const inkoop = t.purchaseLine?.purchaseInvoice ?? null;
    const verkoop = t.invoiceLine?.invoice ?? null;
    uit.set([t.placementId, key].join("|"), {
      week: key,
      timesheetId: t.id,
      uren: round2(t.entries.reduce((s, e) => s + e.hours, 0)),
      km: t.kilometers ?? (dagKm > 0 ? dagKm : null),
      status: t.status,
      verwachtExcl: t.status === "DRAFT" ? null : round2(geld.buy.total),
      opInkoopfactuur: inkoop ? { id: inkoop.id, nummer: inkoop.number } : null,
      opVerkoopfactuur: verkoop ? { id: verkoop.id, nummer: verkoop.number } : null,
      href: `/facturatie/${t.placementId}/${key}`,
    });
  }
  return uit;
}

/** De zoeker die `koppelTimesheets` nodig heeft, voor één plaatsing. */
function zoekerVoor(perWeek: Map<string, TimesheetWeek>, placementId: string | null) {
  return (week: string): TimesheetWeek | null =>
    placementId ? (perWeek.get([placementId, week].join("|")) ?? null) : null;
}

/** De facturen die freelancers ons stuurden, klaar voor /facturatie/inkoop. */
export async function echteInkoopRijen(): Promise<InkoopLijstRij[]> {
  const facturen = await db.receivedInvoice.findMany({
    orderBy: { createdAt: "desc" },
    take: MAX_RIJEN,
    select: {
      id: true,
      number: true,
      status: true,
      amount: true,
      vatAmount: true,
      issueDate: true,
      periodStart: true,
      periodEnd: true,
      weekKey: true,
      kilometers: true,
      fileName: true,
      extractedJson: true,
      consultant: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          iban: true,
          paymentTermDays: true,
          placements: {
            orderBy: { startDate: "desc" },
            select: {
              id: true,
              startDate: true,
              endDate: true,
              status: true,
              costRate: true,
              rateUnit: true,
              poNumber: true,
              client: { select: { companyName: true } },
            },
          },
        },
      },
    },
  });

  // Eerst de plaatsing + de weken bepalen (de koppelregel uit inkoop-timesheet.ts),
  // dan in één keer de urenstaten van al die weken erbij.
  const basis = facturen.map((f) => {
    const plaatsing = plaatsingVoorPeriode(f.consultant.placements, f.periodStart ?? f.issueDate);
    const weken = wekenVanFactuur({
      placementId: plaatsing?.id ?? null,
      weekKey: f.weekKey,
      periodStart: f.periodStart,
      periodEnd: f.periodEnd,
    });
    return { f, weken, plaatsing };
  });
  const sleutels = new Set(
    basis.flatMap(({ weken, plaatsing }) => (plaatsing ? weken.weken.map((p) => [plaatsing.id, p].join("|")) : [])),
  );
  const perWeek = await urenstatenPerWeek(sleutels);

  return basis.map(({ f, weken, plaatsing }): InkoopLijstRij => {
    const gelezen = gelezenVelden(f.extractedJson);
    const timesheets = koppelTimesheets(weken, zoekerVoor(perWeek, plaatsing?.id ?? null));
    // De "zo hoort het"-kant komt uit de gekoppelde urenstaten; is er geen enkele,
    // dan blijft hij leeg (null) — dan valt er niets te vergelijken.
    const staat = { uren: timesheets.uren, inkoop: timesheets.verwachtExcl };
    const periodes = weken.weken;
    const exclBtw = f.vatAmount != null ? round2(f.amount - f.vatAmount) : f.amount;

    return {
      id: f.id,
      nummer: f.number,
      naam: `${f.consultant.firstName} ${f.consultant.lastName}`.trim(),
      klantNaam: plaatsing?.client?.companyName ?? null,
      placementId: plaatsing?.id ?? null,
      periodes,
      periodeLabel: periodeLabelVan(periodes, f.periodStart, f.periodEnd),
      bedrag: f.amount,
      btwOnbekend: f.vatAmount == null,
      verdeling: periodes.length > 1 ? timesheets.weken.map(w => ({
        week: w.week, bedrag: w.status === "APPROVED" || w.status === "INVOICED" ? w.verwachtExcl : null,
      })) : undefined,
      exclBtw,
      datum: f.issueDate,
      vervalt: inkoopVervaldatum(f.issueDate, zzpTermijn(f.consultant)),
      heeftBestand: Boolean(f.fileName),
      status: f.status,
      // `matched` wordt hier NIET opnieuw uitgerekend: zonder vastgelegde urenstaat
      // valt er niets te vergelijken (null = onbekend, zoals received-invoices.ts).
      matched: staat.inkoop === null ? null : Math.abs(round2(exclBtw - staat.inkoop)) <= 1,
      urenFactuur: gelezen.hours,
      tariefFactuur: gelezen.hourlyRate,
      kmFactuur: f.kilometers ?? gelezen.kilometers,
      timesheets,
      urenStaat: staat.uren,
      tariefContract: plaatsing && plaatsing.costRate > 0 ? plaatsing.costRate : null,
      verwachtExcl: staat.inkoop,
      dagtarief: plaatsing?.rateUnit === "DAY",
      poContract: plaatsing?.poNumber ?? null,
      poFactuur: gelezen.poNumber,
      ibanDossier: f.consultant.iban,
      ibanFactuur: gelezen.iban,
    };
  });
}

/** Onze facturen aan de klant, klaar voor /facturatie/verkoop. */
export async function echteVerkoopRijen(): Promise<VerkoopLijstRij[]> {
  const facturen = await db.invoice.findMany({
    orderBy: { issueDate: "desc" },
    take: MAX_RIJEN,
    select: {
      id: true,
      number: true,
      status: true,
      subtotal: true,
      total: true,
      issueDate: true,
      dueDate: true,
      client: { select: { companyName: true } },
      lines: {
        select: {
          placementId: true,
          amount: true,
          weekNumber: true,
          quantity: true,
          unitPrice: true,
          lineKind: true,
          timesheet: { select: { weekStart: true } },
          placement: { select: { consultant: { select: { firstName: true, lastName: true } } } },
        },
      },
    },
  });

  // Eerst per factuur de weken en de plaatsing, dan in één keer de urenstaten van
  // die weken: ook onze eigen factuur hangt aan dezelfde urenstaten (invoiceLine),
  // zodat inkoop ↔ timesheets ↔ verkoop één keten is.
  const basisRijen = facturen.map((f) => {
    const ankers = new Set(f.lines.flatMap(l => l.timesheet ? [weekKeyVanDatum(ymd(l.timesheet.weekStart))] : []));
    const periodes: string[] = [];
    const verdeling = f.lines.map(l => {
      const key = l.timesheet
        ? weekKeyVanDatum(ymd(l.timesheet.weekStart))
        : verkoopWeek(l.weekNumber, ankers);
      if (key && !periodes.includes(key)) periodes.push(key);
      return { week: key, bedrag: l.amount };
    });
    periodes.sort();
    return { f, periodes, verdeling, placementId: f.lines.find((l) => l.placementId)?.placementId ?? null };
  });
  const perWeek = await urenstatenPerWeek(
    new Set(
      basisRijen.flatMap(({ periodes, placementId }) =>
        placementId ? periodes.map((p) => [placementId, p].join("|")) : [],
      ),
    ),
  );

  return basisRijen.map(({ f, periodes, verdeling, placementId }): VerkoopLijstRij => {
    const urenRegels = f.lines.filter((l) => l.lineKind === "HOURS");
    const basis = urenRegels.length > 0 ? urenRegels : f.lines.slice(0, 1);
    const uren = basis.length > 0 ? round2(basis.reduce((s, l) => s + l.quantity, 0)) : null;
    const namen = [
      ...new Set(
        f.lines.flatMap((l) =>
          l.placement ? [`${l.placement.consultant.firstName} ${l.placement.consultant.lastName}`.trim()] : [],
        ),
      ),
    ];

    return {
      id: f.id,
      nummer: f.number,
      klantNaam: f.client.companyName,
      persoonNaam: namen.length === 1 ? namen[0] : namen.length > 1 ? `${namen.length} personen` : null,
      placementId,
      periodes,
      periodeLabel: periodeLabelVan(periodes, f.issueDate, f.issueDate),
      bedrag: f.total,
      verdeling,
      exclBtw: f.subtotal,
      datum: f.issueDate,
      dueDate: f.dueDate,
      status: f.status,
      uren,
      tarief: basis.length === 1 ? basis[0].unitPrice : null,
      timesheets: koppelTimesheets(
        placementId ? wekenVanRegels(periodes) : { weken: periodes, bron: "geen", reden: "geen plaatsing op de factuurregels" },
        zoekerVoor(perWeek, placementId),
      ),
    };
  });
}
