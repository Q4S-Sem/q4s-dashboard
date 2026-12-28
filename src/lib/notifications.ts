import { zzpTermijn } from "./betalingen";
import { db } from "@/lib/db";
import { docWaarden, vervalMelding, vrijeDatum, VERVAL_WAARSCHUWING_DAGEN } from "@/lib/contracten-lijst";
import { eindeStatus } from "@/lib/plaatsing-einde";
import { weekSlotVanDatum } from "@/lib/week-koppeling";
import { countReceivedDiscrepancies } from "@/lib/received-invoices";

// ---------------------------------------------------------------------------
// Meldingencentrum. Aggregeert openstaande acties uit de hele back-office in
// één "activiteiten"-overzicht, gesplitst in Te laat / Vandaag / Later — net als
// het activiteiten-belletje in klassieke ERP's. Puur tellingen (geen zware
// joins), zodat dit goedkoop in de layout op elke pagina kan draaien.
// ---------------------------------------------------------------------------

export type NotifGroup = {
  /** Stabiele sleutel; de client kiest hierop het icoon. */
  key: string;
  label: string;
  /** Waar het rijtje naartoe linkt. */
  href: string;
  late: number;
  today: number;
  future: number;
};

export type Notifications = {
  groups: NotifGroup[];
  totalLate: number;
  totalToday: number;
  /** Rode-badge-getal: wat nú aandacht vraagt (te laat + vandaag). */
  urgent: number;
};

function dayStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export async function getNotifications(): Promise<Notifications> {
  const now = new Date();
  const startToday = dayStart(now);
  const endToday = addDays(startToday, 1); // exclusief
  const in30 = addDays(startToday, 30);
  const in90 = addDays(startToday, 90);
  // Grove voorselectie voor het contractverval; de dagen zelf rekent
  // `vervalMelding` uit, dus deze grens mag de 30e dag ruim meenemen.
  const vervalVoor = addDays(startToday, VERVAL_WAARSCHUWING_DAGEN + 1);
  const staleBefore = addDays(startToday, -7); // NEW-sollicitaties ouder dan 7 dagen

  const [
    // Agenda (geplande afspraken)
    agLate,
    agToday,
    agFuture,
    // Taken (nog niet afgerond)
    tkLate,
    tkToday,
    tkFuture,
    // Sollicitaties (nieuw binnengekomen)
    solLate,
    solToday,
    // Certificaten (verloop)
    certLate,
    certToday,
    certFuture,
    // Facturen (verzonden, nog niet betaald)
    facLate,
    facToday,
    facFuture,
    // Timesheet-inbox (te verwerken)
    inboxCount,
    // MSP-intake (ongelezen recruiter-meldingen)
    mspUnread,
    // Ontvangen facturen die niet kloppen met het plaatsingstarief (afwijking)
    invoiceMismatches,
    // Opvolging (CRM): deals met een opvolgdatum + contact/kandidaat-notities
    // met een openstaande opvolgvlag. Gesplitst in te laat / vandaag / later.
    dealFollowLate,
    dealFollowToday,
    dealFollowFuture,
    noteFollowLate,
    noteFollowToday,
    noteFollowFuture,
  ] = await Promise.all([
    db.calendarEvent.count({ where: { status: "PLANNED", start: { lt: startToday } } }),
    db.calendarEvent.count({ where: { status: "PLANNED", start: { gte: startToday, lt: endToday } } }),
    db.calendarEvent.count({ where: { status: "PLANNED", start: { gte: endToday } } }),

    db.task.count({ where: { done: false, dueDate: { lt: startToday } } }),
    db.task.count({ where: { done: false, dueDate: { gte: startToday, lt: endToday } } }),
    db.task.count({
      where: { done: false, OR: [{ dueDate: { gte: endToday } }, { dueDate: null }] },
    }),

    db.application.count({ where: { status: "NEW", createdAt: { lt: staleBefore } } }),
    db.application.count({ where: { status: "NEW", createdAt: { gte: staleBefore } } }),

    db.certificate.count({ where: { expiryDate: { lt: startToday } } }),
    db.certificate.count({ where: { expiryDate: { gte: startToday, lt: in30 } } }),
    db.certificate.count({ where: { expiryDate: { gte: in30, lt: in90 } } }),

    db.invoice.count({
      where: { status: { in: ["SENT", "OVERDUE"] }, paidDate: null, dueDate: { lt: startToday } },
    }),
    db.invoice.count({
      where: {
        status: { in: ["SENT", "OVERDUE"] },
        paidDate: null,
        dueDate: { gte: startToday, lt: endToday },
      },
    }),
    db.invoice.count({
      where: { status: { in: ["SENT", "OVERDUE"] }, paidDate: null, dueDate: { gte: endToday } },
    }),

    db.timesheetInbox.count({ where: { status: { in: ["NEW", "EXTRACTED"] } } }),

    db.recruiterAlert.count({ where: { read: false } }),

    countReceivedDiscrepancies(),

    // Opvolging — deals (opvolgdatum, alleen open deals) gesplitst op datum.
    db.deal.count({ where: { status: "OPEN", nextFollowUpAt: { lt: startToday } } }),
    db.deal.count({ where: { status: "OPEN", nextFollowUpAt: { gte: startToday, lt: endToday } } }),
    db.deal.count({ where: { status: "OPEN", nextFollowUpAt: { gte: endToday } } }),
    // Opvolging — contact/kandidaat-notities met een openstaande opvolgvlag
    // (dealId null zodat deal-opvolgingen niet dubbel tellen).
    db.crmNote.count({ where: { dealId: null, followUpDone: false, followUpAt: { lt: startToday } } }),
    db.crmNote.count({ where: { dealId: null, followUpDone: false, followUpAt: { gte: startToday, lt: endToday } } }),
    db.crmNote.count({ where: { dealId: null, followUpDone: false, followUpAt: { gte: endToday } } }),
  ]);

  // Een melding brengt je naar de plek waar het werk ligt — niet naar een
  // algemeen overzicht van een andere week. Oudste open scan eerst.
  const scan = inboxCount
    ? await db.timesheetInbox.findFirst({
        where: { status: { in: ["NEW", "EXTRACTED"] }, timesheetId: null },
        orderBy: [{ extractedWeekStart: "asc" }, { createdAt: "asc" }],
        select: { placementId: true, consultantId: true, extractedWeekStart: true },
      })
    : null;
  const scanWeek = weekSlotVanDatum(scan?.extractedWeekStart)?.key;
  const inboxHref = !scanWeek
    ? "/facturatie?tab=bestanden"
    : scan?.placementId
      ? `/facturatie/${scan.placementId}/${scanWeek}`
      : `/facturatie?week=${scanWeek}${scan?.consultantId ? "" : "&tab=bestanden"}`;

  // ZZP-facturen betalen: melding vanaf 2 dagen vóór de vervaldatum
  // (factuurdatum + de termijn van die persoon), en rood zodra hij voorbij is.
  const openInkoop = await db.receivedInvoice.findMany({
    where: { status: { in: ["NEW", "APPROVED"] }, issueDate: { not: null } },
    select: { issueDate: true, consultant: { select: { paymentTermDays: true } } },
  });
  const betaaldagen = openInkoop.map((f) => addDays(f.issueDate!, zzpTermijn(f.consultant)));
  const betaalLate = betaaldagen.filter((d) => d < startToday).length;
  const betaalBinnenkort = betaaldagen.filter((d) => d >= startToday && d < addDays(startToday, 3)).length;

  // Plaatsingen in hun laatste maand (of al over de einddatum maar nog actief).
  const lopend = await db.placement.findMany({
    where: { status: { in: ["ACTIVE", "INCOMPLETE"] }, endDate: { not: null, lte: addDays(startToday, 32) } },
    select: { id: true, endDate: true },
  });
  const eindes = lopend.map((p) => ({ id: p.id, e: eindeStatus(p.endDate, now) })).filter((x) => x.e);
  const eindLate = eindes.filter((x) => x.e!.status === "verlopen").length;
  const eindToday = eindes.length - eindLate;

  // Contracten in hun laatste maand (of al over de einddatum terwijl ze nog
  // lijken te gelden). Alleen verstuurde en getekende stukken: een concept
  // geldt nog niet, dus dat is geen melding.
  const [eindContracten, eindArbeid] = await Promise.all([
    db.contract.findMany({
      where: { status: { in: ["SENT", "SIGNED"] }, endDate: { not: null, lt: vervalVoor } },
      select: { id: true, endDate: true },
    }),
    // De einddatum van een arbeidsovereenkomst staat als vrije tekst in de JSON
    // van het document, dus daar kan de query niet op filteren.
    db.docConcept.findMany({
      where: { soort: "arbeidsovereenkomst", status: { in: ["SENT", "SIGNED"] } },
      select: { id: true, data: true },
    }),
  ]);
  const verval = vervalMelding(
    [
      ...eindContracten.map((c) => ({
        href: `/contracten/${c.id}`,
        eind: c.endDate!.toISOString(),
        geldend: true,
      })),
      ...eindArbeid.map((d) => ({
        href: `/contracten/nieuw/arbeidsovereenkomst?doc=${d.id}`,
        eind: vrijeDatum(docWaarden(d.data).einddatum),
        geldend: true,
      })),
    ],
    now,
  );

  const all: NotifGroup[] = [
    { key: "agenda", label: "Agenda", href: "/agenda", late: agLate, today: agToday, future: agFuture },
    // De takenlijst is een zijpaneel van de agenda; dit adres opent het.
    { key: "taken", label: "Taken", href: "/agenda?paneel=taken", late: tkLate, today: tkToday, future: tkFuture },
    { key: "sollicitaties", label: "Sollicitaties", href: "/sollicitaties?status=NEW", late: solLate, today: solToday, future: 0 },
    {
      key: "plaatsing-einde",
      label: "Plaatsing loopt af",
      href: eindes.length === 1 ? `/plaatsingen/${eindes[0].id}` : "/plaatsingen",
      late: eindLate,
      today: eindToday,
      future: 0,
    },
    {
      key: "contract-verval",
      label: "Contract vervalt",
      // Eén stuk? Dan meteen naar dat contract. Meer? Naar de lijst met de
      // weergave "Verloopt binnen 30 dagen" al aan.
      href: verval.href,
      late: verval.verlopen,
      today: verval.binnenkort,
      future: 0,
    },
    { key: "certificeringen", label: "Certificaten", href: "/certificeringen", late: certLate, today: certToday, future: certFuture },
    {
      key: "facturen",
      label: "Facturen",
      // Te late facturen staan op hun eigen tabblad — één klik, meteen de lijst
      // waar de betalingsherinnering bij staat.
      href: facLate > 0 ? "/facturatie/verkoop?tab=telaat" : "/facturatie/verkoop?tab=verzonden",
      late: facLate,
      today: facToday,
      future: facFuture,
    },
    // De teller gaat over urenstaten die nog VERWERKT moeten worden — dus naar
    // het weekscherm. Sleutel blijft "inbox": hij telt nog steeds de
    // TimesheetInbox-regels (zie ook hubActionCounts hieronder).
    { key: "betalen", label: "Freelancers betalen", href: "/facturatie/inkoop", late: betaalLate, today: betaalBinnenkort, future: 0 },
    { key: "inbox", label: "Urenstaten verwerken", href: inboxHref, late: 0, today: inboxCount, future: 0 },
    { key: "msp", label: "Vacature-intake", href: "/vacaturehub", late: 0, today: mspUnread, future: 0 },
    {
      key: "factuur-afwijking",
      label: "Factuur wijkt af van tarief",
      href: "/facturatie/inkoop?tab=afwijking",
      late: invoiceMismatches,
      today: 0,
      future: 0,
    },
    {
      key: "opvolging",
      label: "Opvolging",
      href: "/crm/opvolging",
      late: dealFollowLate + noteFollowLate,
      today: dealFollowToday + noteFollowToday,
      future: dealFollowFuture + noteFollowFuture,
    },
  ];

  // Alleen rijen tonen waar iets speelt.
  const groups = all.filter((g) => g.late + g.today + g.future > 0);
  const totalLate = groups.reduce((s, g) => s + g.late, 0);
  const totalToday = groups.reduce((s, g) => s + g.today, 0);

  return { groups, totalLate, totalToday, urgent: totalLate + totalToday };
}

// ---------------------------------------------------------------------------
// Openstaande acties per hub — voor het cijfer-badge op de app-launcher, zodat
// je in één oogopslag ziet wáár nog werk ligt. Puur afgeleid uit de al opgehaalde
// nav-badges + meldingen; geen extra database-queries.
// ---------------------------------------------------------------------------

export type NavBadges = {
  verwerken: number;
  facturen: number;
  inkoop: number;
  ontvangen: number;
  verzenden: number;
  teDoen: number;
};

/** Aantal openstaande actie-items per hub (sleutel = hub-href). Alleen hubs met
 *  een zinvolle telling staan erin; de rest krijgt geen badge. */
export function hubActionCounts(badges: NavBadges, notifs: Notifications): Record<string, number> {
  // Volledige werkvoorraad van een meldingengroep (te laat + vandaag + later).
  const all = (key: string) => {
    const g = notifs.groups.find((x) => x.key === key);
    return g ? g.late + g.today + g.future : 0;
  };
  // Alleen wat nú aandacht vraagt (te laat + vandaag) — voor tijdgevoelige items.
  const urgent = (key: string) => {
    const g = notifs.groups.find((x) => x.key === key);
    return g ? g.late + g.today : 0;
  };
  return {
    "/dashboard": badges.teDoen,
    // Facturatie: opeenvolgende stappen die op actie wachten (geen overlap).
    // Sleutel = de echte hub-href (/facturatie), anders mist de tegel de teller.
    // `verzenden` = vrijgegeven verkoopfacturen die nog verstuurd moeten worden.
    "/facturatie": badges.verwerken + badges.ontvangen + badges.verzenden + all("inbox"),
    // Personeelsgegevens: certificaten die (bijna) verlopen.
    "/klanten": urgent("certificeringen") + urgent("plaatsing-einde"),
    // Contracten: wat binnen een maand vervalt of al verlopen is.
    "/contracten": urgent("contract-verval"),
    // Agenda: afspraken + taken die te laat zijn of vandaag spelen.
    "/agenda": urgent("agenda") + urgent("taken"),
    // Recruitment: nieuwe sollicitaties + openstaande CRM-opvolgingen.
    // + ongelezen meldingen uit de vacature-intake (vacaturehub, nu onder Recruitment).
    "/recruitment": all("sollicitaties") + all("opvolging") + all("msp"),
  };
}
