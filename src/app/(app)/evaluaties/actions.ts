"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { EVALUATION_TYPES, labelFor } from "@/lib/domain";
import { getCompanySettings } from "@/lib/settings";
import { renderEvaluationPdf } from "@/lib/evaluation-pdf";
import { saveUpload } from "@/lib/uploads";

export async function deleteEvaluation(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.evaluation.delete({ where: { id } });
  revalidatePath("/evaluaties");
  revalidatePath("/", "layout");
  redirect("/evaluaties");
}

/**
 * Generate the filled-in VCU PDF and archive it in the medewerker's dossier
 * (a Document, category EVALUATIE) — the "ingevuld bestand bewaren in de DB".
 */
export async function archiveEvaluationToDossier(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/evaluaties");

  const [ev, settings] = await Promise.all([
    db.evaluation.findUnique({
      where: { id },
      include: { consultant: { select: { firstName: true, lastName: true } } },
    }),
    getCompanySettings(),
  ]);
  if (!ev) redirect("/evaluaties");

  const name = `${ev.consultant.firstName} ${ev.consultant.lastName}`;
  const pdf = await renderEvaluationPdf(ev, name, {
    name: settings.companyName,
    email: settings.email,
    phone: settings.phone,
    address: settings.address,
    postalCode: settings.postalCode,
    city: settings.city,
    kvkNumber: settings.kvkNumber,
    vatNumber: settings.vatNumber,
    website: settings.website,
  });
  const safeName = `evaluatie-${name}-Q${ev.quarter}-${ev.year}.pdf`.replace(
    /[^\w.-]+/g,
    "-",
  );
  const file = new File([Buffer.from(pdf)], safeName, { type: "application/pdf" });
  const stored = await saveUpload(ev.consultantId, file);
  await db.document.create({
    data: {
      consultantId: ev.consultantId,
      category: "EVALUATIE",
      title: `Evaluatie ${labelFor(EVALUATION_TYPES, ev.type)} — Q${ev.quarter} ${ev.year}`,
      fileName: stored,
      originalName: safeName,
      mimeType: "application/pdf",
      size: pdf.length,
    },
  });

  revalidatePath(`/evaluaties/${id}`);
  revalidatePath(`/werknemers/${ev.consultantId}`);
  revalidatePath("/", "layout");
  redirect(`/evaluaties/${id}?saved=1`);
}
