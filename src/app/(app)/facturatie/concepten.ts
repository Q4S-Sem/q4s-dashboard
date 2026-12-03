import { db } from "@/lib/db";
import { landCode, type ConceptFactuur } from "@/lib/facturatie-flow";
import { round2 } from "@/lib/utils";

// ---------------------------------------------------------------------------
// DE CONCEPT-VERKOOPFACTUREN voor "Versturen" (A2) — en de teller daarvan op de
// hub. Haalt alleen op en legt naast elkaar: het oordeel komt uit de pure
// machine `verzendControle()` (src/lib/verzendcontrole.ts).
//
// Dit is GEEN server-action-bestand: er wordt hier niets geschreven. Eén plek
// voor deze vraag, zodat de hub-teller en de lijst nooit kunnen verschillen.
//
// Wat niet uit de database te halen is, laten we leeg en benoemen we op het
// scherm (`nietTeBepalen`) — dan valt die controle weg in plaats van stilletjes
// "ok" te zeggen over iets dat we niet weten.
// ---------------------------------------------------------------------------

/** Een urenstaat telt als bewijs zodra hij is vastgelegd. */
const VASTGELEGD = ["APPROVED", "INVOICED"];
/** Statussen die betekenen: deze week is al naar de klant (of op weg). */
const AL_GEFACTUREERD = ["READY", "SENT", "PAID"];

/** "week 48" / "week 45 – 48" / "" als er geen weeknummers op de regels staan. */
function weekLabel(weken: number[]): string {
  if (weken.length === 0) return "";
  if (weken.length === 1) return `week ${weken[0]}`;
  return `week ${weken[0]} – ${weken[weken.length - 1]}`;
}

/** De periode-sleutel die in de dubbel-melding van `verzendControle` komt. */
function periodeKey(jaar: number, maand: number, weken: number[]): string {
  if (weken.length === 1) return `${jaar}-W${weken[0]}`;
  if (weken.length > 1) return `${jaar}-W${weken[0]}…W${weken[weken.length - 1]}`;
  return `${jaar}-${String(maand + 1).padStart(2, "0")}`;
}

/**
 * Alle conceptfacturen (DRAFT) met de volledige invoer voor de verzendcontrole.
 * Nieuwste eerst, net als op Verkoopfacturen.
 */
export async function conceptFacturen(): Promise<ConceptFactuur[]> {
  const facturen = await db.invoice.findMany({
    where: { status: "DRAFT" },
    orderBy: [{ issueDate: "desc" }, { number: "desc" }],
    include: {
      client: {
        select: {
          companyName: true,
          country: true,
          vatNumber: true,
          invoiceEmail: true,
          email: true,
        },
      },
      lines: {
        select: {
          quantity: true,
          lineKind: true,
          weekNumber: true,
          placementId: true,
          placement: {
            select: {
              poNumber: true,
              invoiceAttention: true,
              projectManager: true,
              salesVatReverseCharge: true,
              consultant: { select: { firstName: true, lastName: true } },
            },
          },
          timesheet: { select: { status: true, entries: { select: { hours: true } } } },
        },
      },
    },
  });
  if (facturen.length === 0) return [];

  // Staat een week van deze plaatsing al op een factuur die de deur uit is (of
  // klaarstaat)? Dat is de zwaarste controle: nooit twee keer dezelfde week.
  const plaatsingIds = [
    ...new Set(facturen.flatMap((f) => f.lines.flatMap((l) => (l.placementId ? [l.placementId] : [])))),
  ];
  const eerder = plaatsingIds.length
    ? await db.invoiceLine.findMany({
        where: {
          placementId: { in: plaatsingIds },
          weekNumber: { not: null },
          invoice: { status: { in: AL_GEFACTUREERD } },
        },
        select: { placementId: true, weekNumber: true },
      })
    : [];
  const alGefactureerd = new Set(eerder.map((l) => `${l.placementId}:${l.weekNumber}`));

  return facturen.map((f) => {
    const namen = [
      ...new Set(
        f.lines
          .map((l) => l.placement?.consultant)
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => `${c.firstName} ${c.lastName}`.trim()),
      ),
    ];
    const weken = [
      ...new Set(f.lines.map((l) => l.weekNumber).filter((n): n is number => n != null)),
    ].sort((a, b) => a - b);

    // De urenregels van de factuur (basis + uitgesplitste meeruren/za/zo).
    const factuurUren = round2(
      f.lines.filter((l) => l.lineKind === "HOURS").reduce((s, l) => s + l.quantity, 0),
    );
    // Wat er aan vastgelegde urenstaten tegenover staat.
    const gekoppeld = f.lines.filter((l) => l.timesheet);
    const vastgelegd = gekoppeld.filter((l) => VASTGELEGD.includes(l.timesheet!.status));
    const goedgekeurdeUren = round2(
      vastgelegd.reduce((s, l) => s + l.timesheet!.entries.reduce((t, e) => t + e.hours, 0), 0),
    );
    const zonderBewijs = [
      ...new Set(
        f.lines
          .filter((l) => l.weekNumber != null && !(l.timesheet && VASTGELEGD.includes(l.timesheet.status)))
          .map((l) => l.weekNumber as number),
      ),
    ].sort((a, b) => a - b);

    const plaatsing = f.lines.find((l) => l.placement)?.placement ?? null;
    const nietTeBepalen: string[] = [
      "Bedrag vergeleken met eerdere facturen van deze persoon bij deze klant",
    ];
    // Een handmatige factuur heeft geen urenstaat om tegen te houden: dan is de
    // urencontrole niet uit te voeren (niet "goed").
    const geenUrenstaat = gekoppeld.length === 0;
    if (geenUrenstaat) {
      nietTeBepalen.push("Uren en bijlagen: aan deze factuur hangt geen urenstaat");
    }

    const dubbel = f.lines.some(
      (l) => l.placementId && l.weekNumber != null && alGefactureerd.has(`${l.placementId}:${l.weekNumber}`),
    );

    return {
      id: f.id,
      naam: namen.join(", ") || f.subject?.trim() || "Onbekende persoon",
      klantNaam: f.client.companyName,
      periodeLabel: weekLabel(weken) || `factuur ${f.number}`,
      bedrag: f.total,
      href: `/facturatie/verkoop/${f.id}`,
      nietTeBepalen,
      invoer: {
        factuur: {
          emailTo: f.emailTo?.trim() || f.client.invoiceEmail?.trim() || f.client.email?.trim() || null,
          purchaseOrder: f.purchaseOrder,
          attention: f.attention,
          projectManager: f.projectManager,
          vatReverseCharge: f.vatReverseCharge,
          uren: factuurUren,
          total: f.total,
          periode: periodeKey(f.issueDate.getFullYear(), f.issueDate.getMonth(), weken),
        },
        klant: { land: landCode(f.client.country), btwNummer: f.client.vatNumber },
        plaatsing: {
          poNumber: plaatsing?.poNumber ?? null,
          invoiceAttention: plaatsing?.invoiceAttention ?? null,
          projectManager: plaatsing?.projectManager ?? null,
          salesVatReverseCharge: plaatsing?.salesVatReverseCharge ?? f.vatReverseCharge,
        },
        // Zonder urenstaat is er niets om tegen te vergelijken: dan laten we de
        // urencontrole wegvallen (en staat hij bij "niet te bepalen").
        goedgekeurdeUren: geenUrenstaat ? factuurUren : goedgekeurdeUren,
        wekenZonderTimesheet: geenUrenstaat ? [] : zonderBewijs.map((w) => `week ${w}`),
        // Niet opgehaald: dat is een eigen vraag met eigen historie (zie boven).
        vorigeTotalen: [],
        zelfdePeriodeAlGefactureerd: dubbel,
      },
    };
  });
}
