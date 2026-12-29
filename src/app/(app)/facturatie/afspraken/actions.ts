"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { NEGEER_KEY, VOORSTEL_ENTITY, voorstelKey } from "@/lib/facturatie-flow";
import { FACTURATIE_ENTITY, VRIJ_KEY, weekEntityId } from "@/lib/facturatie-week";
import { UIT_TEKST, wekenErtussen } from "@/lib/plaatsing-schakelaar";
import { currentUser } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { weekSlotVanDatum } from "@/lib/week-koppeling";
import { ymd } from "@/lib/week-nav";

// ---------------------------------------------------------------------------
// De acties van Afspraken (/facturatie/afspraken).
//
// De afspraken zélf slaat `updatePlacement` (plaatsingen/actions.ts) op, dezelfde
// actie als bij de plaatsing. Het enige dat hier bewaard wordt is
// welk VOORSTEL iemand heeft weggeklikt — een aantekening, geen afspraak — en of
// iemand aan of uit staat (`schakelPersoon`: de laatste werkdag).
// ---------------------------------------------------------------------------

const PAD = "/facturatie/afspraken";

/**
 * "Negeren": dit voorstel nu niet. We leggen vast BIJ WELK AANTAL correcties hij
 * is weggeklikt, zodat hij terugkomt zodra hetzelfde veld opnieuw met de hand
 * gecorrigeerd wordt (zie `zonderGenegeerd`). Niets aan de plaatsing of de
 * tarieven verandert.
 */
export async function negeerVoorstel(formData: FormData) {
  const placementId = String(formData.get("placementId") ?? "").trim();
  const veld = String(formData.get("veld") ?? "").trim();
  const aantal = Number(formData.get("aantal"));
  const terug = (params: Record<string, string>) =>
    `${PAD}?${new URLSearchParams({ bron: "echt", ...params })}`;
  if (!placementId || !veld || !Number.isFinite(aantal) || aantal < 0) {
    redirect(terug({ fout: "negeren" }));
  }

  const user = await currentUser();
  if (!user) redirect("/login");

  const entityId = voorstelKey(placementId, veld);
  const body = String(Math.trunc(aantal));
  const bestaand = await db.activity.findFirst({
    where: { entityType: VOORSTEL_ENTITY, entityId, sourceKey: NEGEER_KEY },
    select: { id: true },
  });
  if (bestaand) {
    await db.activity.update({ where: { id: bestaand.id }, data: { body, authorId: user.id } });
  } else {
    await db.activity.create({
      data: {
        entityType: VOORSTEL_ENTITY,
        entityId,
        kind: "LOG",
        type: "NOTE",
        body,
        sourceKey: NEGEER_KEY,
        authorId: user.id,
      },
    });
  }

  revalidatePath(PAD);
  redirect(terug({ genegeerd: "1" }));
}

export type SchakelState = { fout?: string; klaar?: number };

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const alsDatum = (s: string) => (DATUM.test(s) && ymd(new Date(`${s}T00:00:00`)) === s ? new Date(s) : null);

/**
 * Iemand uit- of weer inschakelen in de facturatie. Uit = een laatste werkdag; weken
 * daarna worden niet meer verwacht, weken ervoor blijven gewoon te factureren. Weer
 * aan = verder op dezelfde afspraken, met de weken ertussen op "niet gewerkt".
 */
export async function schakelPersoon(_prev: SchakelState, formData: FormData): Promise<SchakelState> {
  if (!(await currentUser())) redirect("/login");
  const id = String(formData.get("id") ?? "");
  const aan = formData.get("aan") === "1";
  const datumTekst = String(formData.get("datum") ?? "");
  const totTekst = String(formData.get("tot") ?? "");
  const datum = alsDatum(datumTekst);
  const tot = totTekst ? alsDatum(totTekst) : null;
  if (!datum || (totTekst && !tot)) return { fout: "Vul een geldige datum in." };

  const p = await db.placement.findUnique({ where: { id }, select: { startDate: true, endDate: true, status: true } });
  if (!p || !["ACTIVE", "INCOMPLETE"].includes(p.status)) return { fout: "Deze plaatsing is beëindigd of gearchiveerd. Zet hem eerst terug bij Plaatsingen." };

  const einde = aan ? tot : datum;
  if (einde && ymd(einde) < (aan ? datumTekst : ymd(p.startDate))) {
    return { fout: aan ? "De laatste werkdag ligt vóór de eerste." : `Hij begon pas op ${formatDate(p.startDate)}. Kies een latere datum.` };
  }
  if (einde) {
    const later = await db.timesheetEntry.findFirst({
      where: { hours: { gt: 0 }, date: { gte: new Date(einde.getTime() + 86_400_000) }, timesheet: { placementId: id } },
      orderBy: { date: "desc" },
      select: { date: true },
    });
    if (later) return { fout: `Er staan al uren op ${formatDate(later.date)}. Kies die dag of later als laatste werkdag.` };
  }

  const vrij = { entityType: FACTURATIE_ENTITY, sourceKey: VRIJ_KEY };
  if (aan) {
    if (datum.getTime() > Date.now() + 366 * 86_400_000) return { fout: "Kies een eerste werkdag binnen een jaar." };
    const weken = p.endDate ? wekenErtussen(ymd(p.endDate), datumTekst) : [];
    const [eigen, bestaand] = await Promise.all([
      db.activity.findMany({ where: { ...vrij, body: UIT_TEKST, entityId: { startsWith: `${id}:` } }, select: { id: true, entityId: true } }),
      db.activity.findMany({ where: { ...vrij, entityId: { in: weken.map((w) => weekEntityId(id, w)) } }, select: { entityId: true } }),
    ]);
    const staatAl = new Set(bestaand.map((b) => b.entityId));
    const eerste = weekEntityId(id, weekSlotVanDatum(datumTekst)!.key);
    await db.$transaction([
      db.placement.update({ where: { id }, data: { endDate: tot } }),
      // Eerder dan gepland terug: die weken verwachten we nu wél.
      db.activity.deleteMany({ where: { id: { in: eigen.filter((e) => e.entityId! >= eerste).map((e) => e.id) } } }),
      db.activity.createMany({
        data: weken
          .map((w) => weekEntityId(id, w))
          .filter((entityId) => !staatAl.has(entityId))
          .map((entityId) => ({ ...vrij, entityId, kind: "LOG", type: "NOTE", body: UIT_TEKST })),
      }),
    ]);
  } else {
    await db.placement.update({ where: { id }, data: { endDate: datum } });
  }

  revalidatePath("/facturatie", "layout");
  revalidatePath("/plaatsingen", "layout");
  return { klaar: Date.now() };
}

/** Bij welk aantal correcties elk voorstel is weggeklikt (sleutel → aantal). */
export async function genegeerdeVoorstellen(): Promise<Record<string, number>> {
  const rijen = await db.activity.findMany({
    where: { entityType: VOORSTEL_ENTITY, sourceKey: NEGEER_KEY },
    select: { entityId: true, body: true },
  });
  const uit: Record<string, number> = {};
  for (const r of rijen) {
    const n = Number(r.body);
    if (Number.isFinite(n)) uit[r.entityId] = n;
  }
  return uit;
}
