"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { TASK_PRIORITY_VALUES } from "@/lib/domain";

/** De takenlijst is een zijpaneel van de agenda; dit adres opent het. */
const TAKEN = "/agenda?paneel=taken";

function revalidate() {
  revalidatePath("/agenda");
}

/**
 * Only allow a same-origin internal path as a redirect target. Resolving against
 * a dummy origin rejects protocol-relative ("//evil.com") and backslash
 * ("/\\evil.com") payloads that would otherwise pass a naive startsWith("/").
 */
function safeInternalPath(raw: string, fallback = TAKEN): string {
  try {
    const u = new URL(raw, "http://x.invalid");
    return u.origin === "http://x.invalid" ? u.pathname + u.search + u.hash : fallback;
  } catch {
    return fallback;
  }
}

/** Alleen een bestaande medewerker-id doorlaten (voorkomt een FK-fout bij insert). */
async function validEmployeeId(id: string | null): Promise<string | null> {
  const trimmed = id?.trim() || null;
  if (!trimmed) return null;
  const e = await db.employee.findUnique({ where: { id: trimmed }, select: { id: true } });
  return e?.id ?? null;
}

export async function createTask(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  if (!title) redirect(TAKEN);

  const dueRaw = String(formData.get("dueDate") ?? "").trim();
  const dueTime = String(formData.get("dueTime") ?? "").trim();
  const priority = String(formData.get("priority") ?? "MEDIUM");
  const notes = String(formData.get("notes") ?? "").trim();
  const assigneeId = await validEmployeeId(String(formData.get("assigneeId") ?? ""));

  // Datum + optionele tijd (HH:MM) samen tot één moment; zonder tijd = dag zelf.
  let dueDate: Date | null = null;
  if (dueRaw) {
    dueDate = /^\d{2}:\d{2}$/.test(dueTime) ? new Date(`${dueRaw}T${dueTime}`) : new Date(dueRaw);
    if (Number.isNaN(dueDate.getTime())) dueDate = null;
  }

  await db.task.create({
    data: {
      title,
      dueDate,
      priority: TASK_PRIORITY_VALUES.includes(priority) ? priority : "MEDIUM",
      notes: notes || null,
      assigneeId,
    },
  });

  revalidate();
  redirect(TAKEN);
}

/** Wijs een taak (opnieuw) toe aan een collega, of haal de toewijzing weg
 *  (assigneeId leeg). Aangeroepen vanuit de inline AssigneeSelect (client). */
export async function reassignTask(taskId: string, assigneeId: string | null) {
  if (!taskId) return;
  const valid = await validEmployeeId(assigneeId);
  await db.task.update({ where: { id: taskId }, data: { assigneeId: valid } });
  revalidate();
}

/** Flip a task done/undone. `redirectTo` lets the agenda side-panel toggle in place. */
export async function toggleTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const redirectTo = safeInternalPath(String(formData.get("redirectTo") ?? TAKEN));

  const task = await db.task.findUnique({ where: { id } });
  if (!task) return;

  await db.task.update({
    where: { id },
    data: { done: !task.done, doneAt: !task.done ? new Date() : null },
  });

  revalidate();
  redirect(redirectTo);
}

export async function deleteTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.task.delete({ where: { id } });
  revalidate();
  redirect(TAKEN);
}
