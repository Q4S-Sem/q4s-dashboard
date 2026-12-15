"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { pullInboxMail } from "@/lib/mail-intake";
import { authRequired, currentUser } from "@/lib/session";

const PAD = "/facturatie/bonnetjes";

/** Terug naar de lijst met de ECHTE gegevens — daar staat de knop ook. */
function terug(params: Record<string, string>): string {
  return `${PAD}?${new URLSearchParams({ bron: "echt", ...params })}`;
}

async function ingelogd() {
  if (authRequired() && !(await currentUser())) redirect("/login");
}

/** "Mail nu ophalen": dezelfde intake als de dagelijkse cron (bonnetjes, urenstaten, CV's). */
export async function haalMailOp() {
  await ingelogd();
  const r = await pullInboxMail({ max: 30 });
  revalidatePath(PAD);
  revalidatePath("/facturatie");
  redirect(
    terug(
      r.connected
        ? { opgehaald: String(r.receipts), mails: String(r.mails), ...(r.reason ? { reden: r.reason } : {}) }
        : { fout: "niet-gekoppeld", ...(r.reason ? { reden: r.reason } : {}) },
    ),
  );
}

/** Een niet-herkende bon op naam zetten — van een persoon of van Q4S zelf. */
export async function wijsBonToe(formData: FormData) {
  await ingelogd();
  const id = String(formData.get("id") ?? "");
  const keuze = String(formData.get("consultantId") ?? "");
  // Zonder keuze niets overschrijven: anders maakt een per ongeluk ingediend
  // formulier een al toegewezen bon weer naamloos.
  if (!id || !keuze) redirect(terug({ fout: "toewijzen" }));
  const data =
    keuze === "Q4S"
      ? { consultantId: null, forQ4S: true, rebill: false }
      : { consultantId: keuze, forQ4S: false };
  await db.expense.update({ where: { id }, data });
  revalidatePath(PAD);
  revalidatePath("/facturatie/inkoop");
  redirect(terug({ toegewezen: "1" }));
}
