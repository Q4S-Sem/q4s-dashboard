import { db } from "@/lib/db";
import type { TaakRij } from "@/lib/taken-lijst";
import { totalen } from "@/lib/taken-lijst";
import type { Person } from "./AssigneeSelect";
import { TaskListView } from "./TaskListView";
import { CreateTaskModal } from "./CreateTaskModal";
import { AgendaKop } from "../AgendaKop";

export const metadata = { title: "Takenlijst" };
export const dynamic = "force-dynamic";

function volledigeNaam(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}

export default async function TakenPage() {
  const nu = new Date();

  const [employees, open, afgerond] = await Promise.all([
    db.employee.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
    db.task.findMany({
      where: { done: false },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      include: { assignee: true },
    }),
    db.task.findMany({
      where: { done: true },
      orderBy: { doneAt: "desc" },
      take: 50,
      include: { assignee: true },
    }),
  ]);
  const people: Person[] = employees.map((e) => ({ id: e.id, name: volledigeNaam(e) }));

  const rijen: TaakRij[] = [...open, ...afgerond].map((t) => ({
    id: t.id,
    titel: t.title,
    klaar: t.done,
    deadline: t.dueDate?.toISOString() ?? null,
    afgerondOp: t.doneAt?.toISOString() ?? null,
    prioriteit: t.priority,
    toegewezenId: t.assigneeId,
    toegewezen: t.assignee ? volledigeNaam(t.assignee) : null,
    aangemaakt: t.createdAt.toISOString(),
  }));
  const som = totalen(rijen, nu);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <AgendaKop
        titel="Taken"
        aantal={som.open}
        omschrijving={
          <>
            Wijs to-do&apos;s toe aan collega&apos;s — wie doet wat. Taken met een deadline verschijnen ook in de
            kalender
            {som.telaat > 0 && <> · <span className="font-semibold text-red-700">{som.telaat} te laat</span></>}
            {som.vandaag > 0 && <> · <span className="font-semibold text-amber-700">{som.vandaag} vandaag</span></>}.
          </>
        }
        actief="taken"
        acties={<CreateTaskModal people={people} />}
      />
      <TaskListView rijen={rijen} people={people} nu={nu.toISOString()} />
    </div>
  );
}
