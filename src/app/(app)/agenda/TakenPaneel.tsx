import type { TaakRij } from "@/lib/taken-lijst";
import { totalen } from "@/lib/taken-lijst";
import type { Person } from "./taken/AssigneeSelect";
import { TaskListView } from "./taken/TaskListView";
import { CreateTaskModal } from "./taken/CreateTaskModal";

/**
 * De volledige takenlijst zoals die in het zijpaneel van de agenda staat
 * ("Alle taken"). Dit was een eigen pagina (/agenda/taken); de lijst en de
 * knoppen zijn exact dezelfde onderdelen, alleen de schil is nu een paneel.
 */
export function TakenPaneel({
  rijen,
  collegas,
  nu,
}: {
  rijen: TaakRij[];
  collegas: Person[];
  nu: Date;
}) {
  const som = totalen(rijen, nu);
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 px-6 pb-3.5">
        <p className="min-w-0 flex-1 text-[13px] text-ink-500">
          {som.open} open
          {som.telaat > 0 && (
            <>
              {" "}
              · <span className="font-semibold text-red-700">{som.telaat} te laat</span>
            </>
          )}
          {som.vandaag > 0 && (
            <>
              {" "}
              · <span className="font-semibold text-amber-700">{som.vandaag} vandaag</span>
            </>
          )}
          {som.klaar > 0 && <> · {som.klaar} afgerond</>}
        </p>
        <CreateTaskModal people={collegas} />
      </div>
      <TaskListView rijen={rijen} people={collegas} nu={nu.toISOString()} />
    </div>
  );
}
