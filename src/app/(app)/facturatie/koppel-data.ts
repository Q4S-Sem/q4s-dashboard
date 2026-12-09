import { db } from "@/lib/db";
import { inkoopVervaldatum, type InkoopLijstRij, type VerkoopLijstRij } from "@/lib/facturatie-lijsten";
import { weekSleutel } from "@/lib/factuur-koppel";
import { ZZP_PAYMENT_TERM_DAYS } from "@/lib/betalingen";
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
// voorcontrole gebeuren in `src/lib/factuur-koppel.ts`; de weergaven en de
// statuspil in `src/lib/facturatie-lijsten.ts`.
// ---------------------------------------------------------------------------

/** Nooit de hele administratie inlezen: de laatste N facturen per lijst. */
const MAX_RIJEN = 400;
/** Een periode van meer dan een kwartaal is bijna zeker een leesfout. */
const MAX_WEKEN = 14;

/** Alle weeksleutels tussen twee datums (maandagen geteld), nieuwste laatst. */
function wekenTussen(start: Date | null, eind: Date | null): string[] {
  if (!start || !eind || start.getTime() > eind.getTime()) return [];
  const uit: string[] = [];
  const d = new Date(start);
  for (let i = 0; i <= MAX_WEKEN && d.getTime() <= eind.getTime(); i++) {
    const k = weekKeyVanDatum(ymd(d));
    if (k && !uit.includes(k)) uit.push(k);
    d.setDate(d.getDate() + 7);
  }
  return uit;
}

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

type Gelezen = { hours: number | null; hourlyRate: number | null; iban: string | null; poNumber: string | null };

/** De velden uit `ReceivedInvoice.extractedJson` die de lijst nodig heeft. */
function gelezenVelden(json: string | null): Gelezen {
  const leeg: Gelezen = { hours: null, hourlyRate: null, iban: null, poNumber: null };
  if (!json) return leeg;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const getal = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const tekst = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
    return {
      hours: getal(raw.hours),
      hourlyRate: getal(raw.hourlyRate),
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

/** Uren + verwacht inkoopbedrag per plaatsing-week, uit de vastgelegde urenstaten. */
async function urenPerWeek(sleutels: Set<string>): Promise<Map<string, { uren: number; inkoop: number }>> {
  const uit = new Map<string, { uren: number; inkoop: number }>();
  const paren = [...sleutels].flatMap((s) => {
    const [placementId, weekKey] = s.split("|");
    const d = ontleedWeekKey(weekKey);
    return d ? [{ placementId, weekKey, monday: mondayVanIsoWeek(d.year, d.isoWeek) }] : [];
  });
  if (paren.length === 0) return uit;

  // Exact op de maandag, net als de unieke sleutel placementId_weekStart die de
  // app zelf schrijft. Zou een geïmporteerde week op een ander tijdstip staan,
  // dan vindt hij hem niet en blijft "verwacht" leeg — liever niets dan een
  // bedrag van de verkeerde week.
  const staten = await db.timesheet.findMany({
    where: {
      placementId: { in: [...new Set(paren.map((p) => p.placementId))] },
      weekStart: { in: paren.map((p) => p.monday) },
      status: { not: "DRAFT" },
    },
    include: { entries: { select: { date: true, hours: true } }, placement: true },
  });
  for (const t of staten) {
    const key = weekKeyVanDatum(ymd(t.weekStart));
    if (!key) continue;
    const geld = computeTimesheetMoney(
      { entries: t.entries, overtimeHours: t.overtimeHours, kilometers: t.kilometers },
      t.placement,
    );
    const s = [t.placementId, key].join("|");
    const vorig = uit.get(s) ?? { uren: 0, inkoop: 0 };
    uit.set(s, { uren: round2(vorig.uren + geld.hours), inkoop: round2(vorig.inkoop + geld.buy.total) });
  }
  return uit;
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
      fileName: true,
      extractedJson: true,
      consultant: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          iban: true,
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

  // Eerst de plaatsing + perioden bepalen, dan in één keer de urenstaten erbij.
  const basis = facturen.map((f) => {
    const periodes = f.weekKey ? [f.weekKey] : wekenTussen(f.periodStart, f.periodEnd);
    const plaatsing = plaatsingVoorPeriode(f.consultant.placements, f.periodStart ?? f.issueDate);
    return { f, periodes, plaatsing };
  });
  const sleutels = new Set(
    basis.flatMap(({ periodes, plaatsing }) => (plaatsing ? periodes.map((p) => [plaatsing.id, p].join("|")) : [])),
  );
  const perWeek = await urenPerWeek(sleutels);

  return basis.map(({ f, periodes, plaatsing }): InkoopLijstRij => {
    const gelezen = gelezenVelden(f.extractedJson);
    const staat = plaatsing
      ? periodes.reduce(
          (som, p) => {
            const w = perWeek.get([plaatsing.id, p].join("|"));
            return w ? { uren: round2(som.uren + w.uren), inkoop: round2(som.inkoop + w.inkoop), gevonden: true } : som;
          },
          { uren: 0, inkoop: 0, gevonden: false },
        )
      : { uren: 0, inkoop: 0, gevonden: false };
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
      exclBtw,
      datum: f.issueDate,
      vervalt: inkoopVervaldatum(f.issueDate, ZZP_PAYMENT_TERM_DAYS),
      heeftBestand: Boolean(f.fileName),
      status: f.status,
      // `matched` wordt hier NIET opnieuw uitgerekend: zonder vastgelegde urenstaat
      // valt er niets te vergelijken (null = onbekend, zoals received-invoices.ts).
      matched: staat.gevonden ? Math.abs(round2(exclBtw - staat.inkoop)) <= 1 : null,
      urenFactuur: gelezen.hours,
      tariefFactuur: gelezen.hourlyRate,
      urenStaat: staat.gevonden ? staat.uren : null,
      tariefContract: plaatsing && plaatsing.costRate > 0 ? plaatsing.costRate : null,
      verwachtExcl: staat.gevonden ? staat.inkoop : null,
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

  return facturen.map((f): VerkoopLijstRij => {
    // De week van een regel staat het hardst in de gekoppelde urenstaat; anders
    // het weeknummer op de regel met het jaar van de factuurdatum.
    const periodes: string[] = [];
    for (const l of f.lines) {
      const key = l.timesheet
        ? weekKeyVanDatum(ymd(l.timesheet.weekStart))
        : l.weekNumber
          ? weekSleutel(f.issueDate.getFullYear(), l.weekNumber)
          : null;
      if (key && !periodes.includes(key)) periodes.push(key);
    }
    periodes.sort();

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
      placementId: f.lines.find((l) => l.placementId)?.placementId ?? null,
      periodes,
      periodeLabel: periodeLabelVan(periodes, f.issueDate, f.issueDate),
      bedrag: f.total,
      exclBtw: f.subtotal,
      datum: f.issueDate,
      dueDate: f.dueDate,
      status: f.status,
      uren,
      tarief: basis.length === 1 ? basis[0].unitPrice : null,
    };
  });
}
