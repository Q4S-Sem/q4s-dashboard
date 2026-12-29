"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canAccessPath } from "@/components/nav";
import { db } from "@/lib/db";
import { kennisPlek, MAX_TEKENS, NOTITIES, REGELS_SINDS } from "@/lib/kennis";
import { bewaarDocument } from "@/lib/kennis-db";
import { authRequired, currentUser, vereisBeheerder } from "@/lib/session";

/** Wat er al in het brein zit, zodat de browser ongewijzigde bestanden overslaat. */
export async function bekendeBestanden(): Promise<{ pad: string; gewijzigd: number; grootte: number }[]> {
  await vereisBeheerder();
  const rijen = await db.kennisDocument.findMany({ where: { map: { not: NOTITIES.id } }, select: { pad: true, gewijzigd: true, grootte: true, uitgesloten: true, updatedAt: true } });
  return rijen.filter((r) => r.uitgesloten || r.updatedAt >= REGELS_SINDS).map((r) => ({ pad: r.pad, gewijzigd: r.uitgesloten ? -1 : r.gewijzigd.getTime(), grootte: r.grootte }));
}

const bestanden = z
  .array(z.object({ pad: z.string().min(1).max(1000), tekst: z.string().max(MAX_TEKENS * 2), gewijzigd: z.number().int().positive(), grootte: z.number().int().min(0).max(2_000_000_000) }))
  .max(10);

/** Gelezen bestanden opslaan. Het filter draait hier opnieuw: de browser vertrouwen we niet. */
export async function bewaarBestanden(invoer: z.infer<typeof bestanden>): Promise<{ mislukt: string[] }> {
  await vereisBeheerder();
  const mislukt: string[] = [];
  for (const b of bestanden.parse(invoer)) {
    const plek = kennisPlek(b.pad);
    try {
      if (!plek) throw new Error("map niet toegestaan");
      await bewaarDocument({ pad: plek.pad, naam: plek.pad.split("/").at(-1)!, map: plek.map.id, tekst: b.tekst, gewijzigd: new Date(b.gewijzigd), grootte: b.grootte });
    } catch (e) {
      console.error("[brein] opslaan mislukt:", e instanceof Error ? e.message.slice(0, 200) : e);
      mislukt.push(b.pad);
    }
  }
  return { mislukt };
}

/** Na het bijwerken: wat volgens het filter niet (meer) in het brein hoort, gaat eruit. */
export async function breinBijgewerkt() {
  await vereisBeheerder();
  const rijen = await db.kennisDocument.findMany({ where: { map: { not: NOTITIES.id }, uitgesloten: false }, select: { id: true, pad: true } });
  const weg = rijen.filter((r) => !kennisPlek(r.pad)).map((r) => r.id);
  if (weg.length) await db.kennisDocument.deleteMany({ where: { id: { in: weg } } });
  revalidatePath("/data");
}

/** Iets zelf aan het brein vertellen. */
export async function onthoud(formData: FormData) {
  const user = await currentUser();
  if ((authRequired() && !user) || !canAccessPath("/data", user)) redirect("/login");
  const titel = String(formData.get("titel") ?? "").trim().slice(0, 200);
  const tekst = String(formData.get("tekst") ?? "").trim();
  if (!titel || !tekst) redirect("/data?fout=leeg");
  await bewaarDocument({ pad: `${NOTITIES.label}/${randomUUID()}`, naam: titel, map: NOTITIES.id, tekst, gewijzigd: new Date(), grootte: tekst.length });
  revalidatePath("/data");
  redirect(`/data?map=${NOTITIES.id}`);
}

/** Uit het brein halen: de tekst is weg en het bestand komt bij bijwerken niet terug. */
export async function haalEruit(formData: FormData) {
  await vereisBeheerder();
  const id = String(formData.get("id") ?? "");
  const doc = await db.kennisDocument.findUnique({ where: { id }, select: { map: true } });
  if (doc) {
    await db.$transaction([
      db.kennisStuk.deleteMany({ where: { documentId: id } }),
      db.kennisDocument.update({ where: { id }, data: { uitgesloten: true, tekens: 0 } }),
    ]);
  }
  revalidatePath("/data");
  redirect(doc ? `/data?map=${doc.map}` : "/data");
}
