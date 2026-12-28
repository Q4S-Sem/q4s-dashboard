import { db } from "@/lib/db";
import { currentUser, type SessionUser } from "@/lib/session";
import { isFullAccess } from "@/components/nav";
import { getNotifications } from "@/lib/notifications";
import { MAX_ZZP_TERMIJN, zzpTermijn } from "@/lib/betalingen";
import { docWaarden, vrijeDatum } from "@/lib/contracten-lijst";
import { duurInMaanden } from "@/lib/arbeidsovereenkomst";
import { cadansVanKlant } from "@/lib/facturatie-flow";
import { herinneringVandaag } from "@/lib/inleverritme";
import { periodeVan } from "@/lib/factuur-periode";
import { outlookAgenda, type OutlookStand } from "@/lib/graph-agenda";
import {
  bouwLagen,
  dagKey,
  zichtbareLagen,
  type AgendaItem,
  type BronAfspraak,
  type BronPersoon,
  type BronUrenstaat,
  type LaagId,
  type LagenBron,
  type Venster,
} from "@/lib/agenda-lagen";
import type { TaakRij } from "@/lib/taken-lijst";
import type { AfwezigRij } from "@/lib/afwezigheid-lijst";
import type { Person } from "./taken/AssigneeSelect";

// ---------------------------------------------------------------------------
// De gegevens áchter de agenda-lagen: hier staan de queries, in
// `src/lib/agenda-lagen.ts` staat de regel. Eén plek die alles ophaalt, zodat
// de kalender, de rechterkolom en straks de telefoonfeed (T3) uit dezelfde
// lijst items lezen.
//
// Alles is alleen-lezen en gaat over het zichtbare venster; wat jaarlijks
// terugkomt (verjaardagen, jubilea, feestdagen) rekent de lagenbron zelf uit.
// ---------------------------------------------------------------------------

const dag0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plusDag = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const naam = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
/** Een opgeslagen arbeidsovereenkomst opent weer in zijn invulscherm. */
const arbeidsHref = (id: string) => `/contracten/nieuw/arbeidsovereenkomst?doc=${id}`;

export type AgendaData = {
  /** Alles wat in het venster op de kalender hoort. */
  items: AgendaItem[];
  /** De afspraken zelf — het snel-paneel bewerkt/rondt ze af. */
  afspraken: BronAfspraak[];
  /** De medewerker achter de ingelogde gebruiker (via zijn e-mailadres), of null. */
  mij: string | null;
  /** De ingelogde gebruiker zelf (AppUser), voor zijn persoonlijke agenda-feed. */
  gebruikerId: string | null;
  /** De lagen die deze gebruiker mag zien. */
  lagen: LaagId[];
  /** De stand van de eigen Outlook-agenda (laag "Mijn Outlook"). */
  outlook: OutlookStand;
  /** De hele takenlijst (open + de laatste 50 afgeronde) voor het zijpaneel. */
  taakRijen: TaakRij[];
  /** Vakantie/verlof vanaf vandaag, voor het verlofoverzicht in het zijpaneel. */
  verlofRijen: AfwezigRij[];
  /** De collega's die een taak toegewezen kunnen krijgen. */
  collegas: Person[];
};

export type AgendaDataOpties = {
  /**
   * De gebruiker, als die niet uit de sessie-cookie komt. De telefoonfeed
   * (`/api/agenda/feed/[token].ics`) heeft geen cookie maar een ondertekend
   * token, en geeft de gebruiker daarom zelf mee.
   */
  gebruiker?: SessionUser | null;
  /**
   * De eigen Outlook-agenda meenemen (laag "Mijn Outlook"). Uit voor de
   * telefoonfeed: die abonneer je júist IN Outlook, dus dan zou je je eigen
   * afspraken dubbel zien.
   */
  outlook?: boolean;
};

/**
 * Alle agenda-items tussen `vanaf` (incl.) en `tot` (excl.). `nu` bepaalt wat
 * "te laat" is. Leest alleen; schrijft nooit.
 */
export async function agendaData(
  vanaf: Date,
  tot: Date,
  nu: Date,
  opties?: AgendaDataOpties,
): Promise<AgendaData> {
  const venster: Venster = { van: dagKey(vanaf), tot: dagKey(plusDag(tot, -1)) };

  const [
    events,
    leaves,
    taken,
    meldingen,
    medewerkers,
    gedetacheerden,
    contracten,
    arbeidsdocs,
    certificaten,
    plaatsingen,
    evaluaties,
    facturen,
    inkoop,
    lopendePlaatsingen,
    kandidaten,
    gebruiker,
    openTaken,
    klaarTaken,
    verlofVanafVandaag,
    collegas,
  ] = await Promise.all([
    db.calendarEvent.findMany({
      where: { start: { gte: vanaf, lt: tot } },
      orderBy: { start: "asc" },
      include: { client: true, targetClient: true, candidate: true, vacancy: true, assignee: true },
    }),
    db.employeeLeave.findMany({
      where: { startDate: { lt: tot }, endDate: { gte: vanaf } },
      orderBy: { startDate: "asc" },
      include: { employee: true },
    }),
    db.task.findMany({
      where: { dueDate: { gte: vanaf, lt: tot } },
      include: { assignee: true },
    }),
    getNotifications(),
    // Verjaardagen en jubilea rekenen per jaar terug, dus niet op datum filteren.
    db.employee.findMany({
      where: { active: true, OR: [{ dateOfBirth: { not: null } }, { startDate: { not: null } }] },
      select: { id: true, firstName: true, lastName: true, dateOfBirth: true, startDate: true },
    }),
    db.consultant.findMany({
      where: { active: true, OR: [{ dateOfBirth: { not: null } }, { startDate: { not: null } }] },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        startDate: true,
        employeeId: true,
      },
    }),
    // Alleen verstuurde/getekende stukken: een concept geldt nog niet.
    db.contract.findMany({
      where: { status: { in: ["SENT", "SIGNED"] }, endDate: { gte: vanaf, lt: tot } },
      select: { id: true, endDate: true, contractorName: true, projectDuration: true },
    }),
    // De einddatum van een arbeidsovereenkomst staat als vrije tekst in de JSON
    // van het document, dus daar kan de query niet op filteren.
    db.docConcept.findMany({
      where: { soort: "arbeidsovereenkomst", status: { in: ["SENT", "SIGNED"] } },
      select: { id: true, data: true },
    }),
    db.certificate.findMany({
      where: { expiryDate: { gte: vanaf, lt: tot } },
      include: { consultant: true },
    }),
    db.placement.findMany({
      where: {
        OR: [{ startDate: { gte: vanaf, lt: tot } }, { endDate: { gte: vanaf, lt: tot } }],
      },
      include: { consultant: true, client: true },
    }),
    db.evaluation.findMany({
      where: { evaluationDate: { gte: vanaf, lt: tot } },
      include: { consultant: true },
    }),
    db.invoice.findMany({
      where: { status: { in: ["SENT", "OVERDUE"] }, dueDate: { gte: vanaf, lt: tot } },
      include: { client: true },
    }),
    // Betaaldag = factuurdatum + de termijn van die persoon. Ruim ophalen; hieronder
    // blijft alleen over wat echt in het venster valt.
    db.receivedInvoice.findMany({
      where: {
        status: { in: ["NEW", "APPROVED"] },
        issueDate: {
          gte: plusDag(vanaf, -MAX_ZZP_TERMIJN),
          lt: tot,
        },
      },
      include: { consultant: true },
    }),
    // Voor de inleverdagen van de urenstaten: wie er nu werkt, in welk ritme.
    db.placement.findMany({
      where: { status: { in: ["ACTIVE", "INCOMPLETE"] } },
      select: { id: true, startDate: true, client: { select: { billingCycle: true } } },
    }),
    db.candidate.findMany({
      where: { interviewDate: { gte: vanaf, lt: tot } },
      select: { id: true, firstName: true, lastName: true, interviewDate: true, interviewStatus: true },
    }),
    opties && "gebruiker" in opties ? Promise.resolve(opties.gebruiker ?? null) : currentUser(),
    // De takenlijst en het verlofoverzicht staan als zijpaneel op deze pagina,
    // dus die komen compleet mee (niet alleen het zichtbare venster).
    db.task.findMany({
      where: { done: false },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      include: { assignee: true },
    }),
    db.task.findMany({ where: { done: true }, orderBy: { doneAt: "desc" }, take: 50, include: { assignee: true } }),
    db.employeeLeave.findMany({
      where: { endDate: { gte: dag0(nu) } },
      orderBy: { startDate: "asc" },
      include: { employee: true },
    }),
    db.employee.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);

  // --- Wie ben ik? De gebruiker en de medewerker zijn aan elkaar te knopen via
  // het e-mailadres; er is geen veld dat ze koppelt.
  const mij = gebruiker?.email
    ? (
        await db.employee.findFirst({
          where: { email: { equals: gebruiker.email } },
          select: { id: true },
        })
      )?.id ?? null
    : null;

  // --- Mijn Outlook: alleen het eigen @q4s.nl-adres, nooit dat van een
  // collega. Staat de koppeling er niet, dan komt dit meteen leeg terug (geen
  // netwerk); verder zit er een cache van vijf minuten op.
  const outlook: OutlookStand =
    (opties?.outlook ?? true)
      ? await outlookAgenda(gebruiker?.email, vanaf, tot, nu)
      : { ok: false, gekoppeld: false, melding: null, afspraken: [] };

  const afspraken: BronAfspraak[] = events.map((ev) => ({
    id: ev.id,
    titel: ev.title,
    soort: ev.type,
    status: ev.status,
    heleDag: ev.allDay,
    start: ev.start.toISOString(),
    eind: ev.end?.toISOString() ?? null,
    locatie: ev.location,
    gekoppeld:
      ev.client?.companyName ??
      ev.targetClient?.name ??
      (ev.candidate ? naam(ev.candidate) : null) ??
      ev.vacancy?.title ??
      null,
    toegewezenId: ev.assigneeId,
    toegewezen: ev.assignee ? naam(ev.assignee) : null,
    notitie: ev.notes,
  }));

  const mensen: BronPersoon[] = [
    ...medewerkers.map((e) => ({
      id: `mw-${e.id}`,
      naam: naam(e),
      geboortedatum: e.dateOfBirth?.toISOString() ?? null,
      sinds: e.startDate?.toISOString() ?? null,
      href: `/medewerkers/${e.id}`,
      medewerkerId: e.id,
    })),
    ...gedetacheerden.map((c) => ({
      id: `dt-${c.id}`,
      naam: naam(c),
      geboortedatum: c.dateOfBirth?.toISOString() ?? null,
      sinds: c.startDate?.toISOString() ?? null,
      href: `/werknemers/${c.id}`,
      // Is hij ook eigen personeel? Dan telt hij mee bij "Alleen ik".
      medewerkerId: c.employeeId,
    })),
  ];

  // Dezelfde vorm als een regel in de contractenlijst, zodat de vervalregel
  // (30 dagen) daar kan blijven staan.
  const vervalbaar = [
    ...contracten.map((c) => ({
      id: c.id,
      naam: c.contractorName || "Zonder naam",
      href: `/contracten/${c.id}`,
      eind: c.endDate?.toISOString() ?? null,
      duur: c.projectDuration || null,
      geldend: true,
    })),
    ...arbeidsdocs.flatMap((d) => {
      const w = docWaarden(d.data);
      const eind = vrijeDatum(w.einddatum);
      if (!eind) return [];
      return [
        {
          id: `doc-${d.id}`,
          naam: w.naam?.trim() || "Arbeidsovereenkomst",
          href: arbeidsHref(d.id),
          eind,
          duur: null,
          geldend: true,
        },
      ];
    }),
  ];

  // --- Proeftijd: "Datum in dienst" + "Proeftijd" (1 of 2 maanden) staan als
  // vrije tekst in de arbeidsovereenkomst; de laatste dag is de dag ervóór.
  const proeftijden = arbeidsdocs.flatMap((d) => {
    const w = docWaarden(d.data);
    const start = vrijeDatum(w.startdatum);
    const maanden = duurInMaanden(w.proeftijd);
    if (!start || !maanden) return [];
    const einde = new Date(start);
    einde.setMonth(einde.getMonth() + Math.round(maanden));
    einde.setDate(einde.getDate() - 1);
    return [
      {
        id: `doc-${d.id}`,
        naam: w.naam?.trim() || "Arbeidsovereenkomst",
        href: arbeidsHref(d.id),
        einde: einde.toISOString(),
      },
    ];
  });

  // --- Inleverdagen van de urenstaten: per ritme (het ritme komt van de klant).
  const perRitme = new Map<string, { cycle: string; vanaf: Date; aantal: number }>();
  for (const p of lopendePlaatsingen) {
    const cycle = (p.client?.billingCycle || "WEEK").toUpperCase();
    const g = perRitme.get(cycle);
    if (g) {
      g.aantal += 1;
      if (p.startDate < g.vanaf) g.vanaf = p.startDate;
    } else {
      perRitme.set(cycle, { cycle, vanaf: p.startDate, aantal: 1 });
    }
  }
  const urenstaten: BronUrenstaat[] = [];
  for (const g of perRitme.values()) {
    const cadans = cadansVanKlant(g.cycle, g.vanaf);
    for (let d = dag0(vanaf); d < tot; d = plusDag(d, 1)) {
      const einde = herinneringVandaag(cadans, d);
      if (!einde) continue;
      urenstaten.push({
        sleutel: `${g.cycle}-${dagKey(d)}`,
        dag: d.toISOString(),
        periode: periodeVan(einde, g.cycle).label,
        aantal: g.aantal,
        href: "/facturatie",
      });
    }
  }

  const bron: LagenBron = {
    afspraken,
    outlook: outlook.afspraken,
    verlof: leaves.map((lv) => ({
      id: lv.id,
      naam: naam(lv.employee),
      medewerkerId: lv.employeeId,
      soort: lv.type,
      van: lv.startDate.toISOString(),
      tot: lv.endDate.toISOString(),
      opmerking: lv.notes,
    })),
    taken: taken.map((t) => ({
      id: t.id,
      titel: t.title,
      deadline: t.dueDate?.toISOString() ?? null,
      prioriteit: t.priority,
      klaar: t.done,
      toegewezenId: t.assigneeId,
      toegewezen: t.assignee ? naam(t.assignee) : null,
    })),
    meldingen: meldingen.groups,
    mensen,
    contracten: vervalbaar,
    proeftijden,
    certificaten: certificaten.map((c) => ({
      id: c.id,
      naam: c.name,
      persoon: naam(c.consultant),
      href: `/werknemers/${c.consultantId}`,
      verloopt: (c.expiryDate as Date).toISOString(),
    })),
    plaatsingen: plaatsingen.map((p) => ({
      id: p.id,
      naam: naam(p.consultant),
      klant: p.client?.companyName ?? p.title,
      href: `/plaatsingen/${p.id}`,
      start: p.startDate.toISOString(),
      eind: p.endDate?.toISOString() ?? null,
    })),
    evaluaties: evaluaties.map((e) => ({
      id: e.id,
      persoon: naam(e.consultant),
      href: `/evaluaties/${e.id}`,
      datum: (e.evaluationDate as Date).toISOString(),
      definitief: e.status === "DEFINITIEF",
    })),
    facturen: facturen.map((f) => ({
      id: f.id,
      nummer: f.number,
      klant: f.client.companyName,
      href: `/facturatie/verkoop/${f.id}`,
      vervalt: f.dueDate.toISOString(),
      betaald: f.paidDate !== null,
    })),
    betalingen: inkoop.flatMap((p) => {
      const betaaldag = p.issueDate && plusDag(p.issueDate, zzpTermijn(p.consultant));
      return betaaldag && betaaldag >= vanaf && betaaldag < tot
        ? [
            {
              id: p.id,
              nummer: p.number,
              persoon: naam(p.consultant),
              href: `/facturatie/inkoop/${p.id}`,
              betaaldag: betaaldag.toISOString(),
            },
          ]
        : [];
    }),
    urenstaten,
    interviews: kandidaten.map((k) => ({
      id: k.id,
      naam: naam(k),
      href: `/kandidaten/${k.id}`,
      datum: (k.interviewDate as Date).toISOString(),
      gehouden: k.interviewStatus === "DONE",
    })),
  };

  return {
    items: bouwLagen(bron, venster, nu),
    afspraken,
    mij,
    gebruikerId: gebruiker?.id ?? null,
    lagen: zichtbareLagen(isFullAccess(gebruiker) ? null : gebruiker!.allowedHubs),
    outlook,
    taakRijen: [...openTaken, ...klaarTaken].map((t) => ({
      id: t.id,
      titel: t.title,
      klaar: t.done,
      deadline: t.dueDate?.toISOString() ?? null,
      afgerondOp: t.doneAt?.toISOString() ?? null,
      prioriteit: t.priority,
      toegewezenId: t.assigneeId,
      toegewezen: t.assignee ? naam(t.assignee) : null,
      aangemaakt: t.createdAt.toISOString(),
    })),
    verlofRijen: verlofVanafVandaag.map((lv) => ({
      id: lv.id,
      naam: naam(lv.employee),
      opmerking: lv.notes,
      soort: lv.type,
      van: lv.startDate.toISOString(),
      tot: lv.endDate.toISOString(),
      dagen: lv.days,
    })),
    collegas: collegas.map((e) => ({ id: e.id, name: naam(e) })),
  };
}
