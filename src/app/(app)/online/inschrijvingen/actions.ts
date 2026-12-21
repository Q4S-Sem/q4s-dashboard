"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";

const PAD = "/online/inschrijvingen";

/** Uitschrijven: de rij blijft bestaan (bewijs van eerdere toestemming), maar telt niet meer mee. */
export async function schrijfUit(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await db.newsletterSubscriber.update({ where: { id }, data: { unsubscribedAt: new Date() } }).catch(() => null);
  revalidatePath(PAD);
}

/** AVG-verwijderverzoek: helemaal weg. */
export async function verwijderInschrijving(formData: FormData) {
  await db.newsletterSubscriber.delete({ where: { id: String(formData.get("id") ?? "") } }).catch(() => null);
  revalidatePath(PAD);
}
