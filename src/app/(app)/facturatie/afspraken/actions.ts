"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { NEGEER_KEY, VOORSTEL_ENTITY, voorstelKey } from "@/lib/facturatie-flow";
import { currentUser } from "@/lib/session";

// ---------------------------------------------------------------------------
// De acties van Afspraken (/facturatie/afspraken).
//
// De afspraken zélf worden hier niet aangeraakt: "Afspraak maken" stuurt naar de
// bestaande tarievenpagina van de plaatsing. Het enige dat dit scherm bewaart is
// welk VOORSTEL iemand heeft weggeklikt — een aantekening, geen afspraak.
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
