import { db } from "@/lib/db";
import { vrijeWeken, weekEntityId } from "@/lib/facturatie-week";
import { wekenInPeriode } from "@/lib/facturatie-volgende";
import { recenteWeken, weekSlotVanDatum } from "@/lib/week-koppeling";
import { celStatus, type CelStatus } from "@/lib/weekmatrix";
import { afspraakStand } from "@/lib/afspraken-overzicht";

// shortcut: een jaar terug; ouder open werk alleen nog via Inkoop/Verkoop, langer maken als dat voorkomt.
const WEKEN_TERUG = 53;

export type MatrixRij = {
  placementId: string;
  consultantId: string;
  persoon: string;
  klant: string | null;
  /** Er mist iets bij Afspraken waardoor er niet gefactureerd kan worden. */
  onvolledig: boolean;
  cellen: Record<string, CelStatus>;
};

/** Alle plaatsingen × weken van het laatste jaar, in vier lichte queries. */
export async function weekMatrix(nu: Date): Promise<{ weken: string[]; rijen: MatrixRij[] }> {
  const slots = recenteWeken(nu, WEKEN_TERUG);
  const weken = slots.map((s) => s.key);
  const begin = new Date(`${slots[0].monday}T00:00:00`);
  const ruim = new Date(begin.getTime() - 12 * 3_600_000);

  const [plaatsingen, urenstaten, scans, facturen, vrij] = await Promise.all([
    db.placement.findMany({
      where: { startDate: { lte: nu }, OR: [{ endDate: null }, { endDate: { gte: begin } }] },
      select: {
        id: true, consultantId: true, status: true, startDate: true, endDate: true, costRate: true, chargeRate: true,
        client: { select: { companyName: true } },
        consultant: true,
      },
      orderBy: [{ consultant: { firstName: "asc" } }, { startDate: "asc" }],
    }),
    db.timesheet.findMany({
      where: { weekStart: { gte: ruim } },
      select: { placementId: true, weekStart: true, status: true, invoiceLine: { select: { id: true } } },
    }),
    db.timesheetInbox.findMany({
      where: { status: { not: "REJECTED" }, consultantId: { not: null }, extractedWeekStart: { gte: ruim } },
      select: { consultantId: true, placementId: true, extractedWeekStart: true },
    }),
    db.receivedInvoice.findMany({ select: { consultantId: true, weekKey: true, periodStart: true, periodEnd: true } }),
    vrijeWeken(),
  ]);

  // +12 uur: een maandag die in een andere tijdzone is opgeslagen valt zo in de goede week.
  const week = (d: Date) => weekSlotVanDatum(new Date(d.getTime() + 12 * 3_600_000))!.key;
  const staat = new Map(urenstaten.map((t) => [`${t.placementId}|${week(t.weekStart)}`, t]));
  // Zonder plaatsing op de scan of factuur telt hij voor alle plaatsingen van die persoon.
  const scan = new Set(scans.map((s) => `${s.placementId ?? s.consultantId}|${week(s.extractedWeekStart!)}`));
  const factuur = new Set(
    facturen.flatMap((f) => (f.weekKey ? [f.weekKey] : wekenInPeriode(f.periodStart, f.periodEnd)).map((w) => `${f.consultantId}|${w}`)),
  );
  const huidig = weken[weken.length - 1];

  const rijen = plaatsingen.map((p): MatrixRij => {
    const eerste = weekSlotVanDatum(p.startDate)!.key;
    const eigenStaten = weken.filter((w) => staat.has(`${p.id}|${w}`));
    // Gestopt zonder einddatum: loopt tot de laatste urenstaat.
    const laatste = p.endDate ? weekSlotVanDatum(p.endDate)!.key : ["ENDED", "ARCHIVED"].includes(p.status) ? (eigenStaten.at(-1) ?? "") : huidig;
    const zzp = p.consultant.employmentType.toUpperCase() === "ZZP";
    return {
      placementId: p.id,
      consultantId: p.consultantId,
      persoon: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
      klant: p.client?.companyName ?? null,
      onvolledig: afspraakStand({ heeftKlant: Boolean(p.client), costRate: p.costRate, chargeRate: p.chargeRate }, p.consultant).blokkeert.length > 0,
      cellen: Object.fromEntries(
        weken.map((w): [string, CelStatus] => {
          const t = staat.get(`${p.id}|${w}`);
          if (!t && (w < eerste || w > laatste)) return [w, "nvt"];
          return [
            w,
            celStatus({
              timesheet: Boolean(t) || scan.has(`${p.id}|${w}`) || scan.has(`${p.consultantId}|${w}`),
              factuur: factuur.has(`${p.consultantId}|${w}`),
              factuurNodig: zzp,
              status: t?.status ?? null,
              opVerkoopfactuur: Boolean(t?.invoiceLine),
              nietGewerkt: vrij.has(weekEntityId(p.id, w)),
              loopt: w === huidig,
            }),
          ];
        }),
      ),
    };
  });
  return { weken, rijen };
}
