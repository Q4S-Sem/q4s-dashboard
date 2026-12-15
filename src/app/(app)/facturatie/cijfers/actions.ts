"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mirrorToCloud } from "@/lib/cloud";
import { vulSjabloon } from "@/lib/excel-sjabloon";
import { factuuroverzicht } from "@/lib/factuuroverzicht";
import { isAdminSession } from "@/lib/session";

// ---------------------------------------------------------------------------
// De enige actie van Cijfers: het factuuroverzicht als Excel in de cloudmap
// zetten. Er wordt niets aan de administratie veranderd — het is een EXPORT.
//
// Alles eronder bestaat al: `factuuroverzicht()` rekent, `vulSjabloon()` vult het
// Q4S-sjabloon en `mirrorToCloud()` zet hem in dezelfde gekoppelde map waar elke
// upload al heen gaat (met een CloudSyncLog-regel erbij). Staat er geen cloud
// gekoppeld, dan logt mirrorToCloud SIMULATED en gaat er niets de deur uit.
//
// Dezelfde file is ook te downloaden via /api/facturatie/excel — dat is de weg
// zonder cloud.
// ---------------------------------------------------------------------------

/** Alleen een beheerder: dit overzicht bevat tarieven en marges. */
export async function exportNaarOneDrive(formData: FormData) {
  const jaarIn = String(formData.get("jaar") ?? "");
  const jaar = /^\d{4}$/.test(jaarIn) ? Number(jaarIn) : new Date().getFullYear();
  const terug = (params: Record<string, string>) =>
    `/facturatie/cijfers?${new URLSearchParams({ bron: "echt", ...params })}`;

  if (!(await isAdminSession())) redirect(terug({ fout: "geen-rechten" }));

  let naam: string;
  let bytes: Uint8Array;
  try {
    const overzicht = await factuuroverzicht(jaar, null);
    naam = overzicht.naam;
    bytes = vulSjabloon(overzicht.vulling);
  } catch {
    redirect(terug({ fout: "export" }));
  }

  await mirrorToCloud({
    category: "facturatie",
    subfolder: String(jaar),
    storedFileName: naam,
    originalName: naam,
    bytes,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  revalidatePath("/facturatie/cijfers");
  revalidatePath("/data/cloud");
  redirect(terug({ geexporteerd: naam }));
}
