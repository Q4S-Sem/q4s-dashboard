import Link from "next/link";
import { CalendarDays, ListTodo, Plane } from "lucide-react";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";

/** De drie weergaven van de agenda; de kalender zelf blijft ongewijzigd. */
export type AgendaWeergave = "kalender" | "taken" | "afwezigheid";

const WEERGAVEN: { id: AgendaWeergave; label: string; href: string; icon: React.ReactNode }[] = [
  { id: "kalender", label: "Kalender", href: "/agenda", icon: <CalendarDays /> },
  { id: "taken", label: "Taken", href: "/agenda/taken", icon: <ListTodo /> },
  { id: "afwezigheid", label: "Afwezigheid", href: "/agenda/afwezigheid", icon: <Plane /> },
];

/**
 * Eén kop voor de hele agenda: titel met aantal, de omschrijving, de
 * segment-knop die tussen kalender, taken en afwezigheid schakelt, en rechts de
 * knoppen van dat scherm. Zo voelen de drie schermen als één agenda.
 */
export function AgendaKop({
  titel,
  aantal,
  omschrijving,
  actief,
  acties,
}: {
  titel: string;
  /** Het getal naast de titel; laat weg als er niets te tellen is. */
  aantal?: number;
  omschrijving: React.ReactNode;
  actief: AgendaWeergave;
  acties?: React.ReactNode;
}) {
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel}
            {aantal !== undefined && <span className="ml-2 font-semibold text-ink-300">{aantal}</span>}
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">{omschrijving}</p>
        </div>
        {acties && <div className="ml-auto flex flex-wrap gap-2">{acties}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-6 pb-3">
        <nav aria-label="Agenda-weergave" className={SEGMENT_GROEP}>
          {WEERGAVEN.map((w) => (
            <Link
              key={w.id}
              href={w.href}
              aria-current={w.id === actief ? "page" : undefined}
              className={segmentVariants(w.id === actief)}
            >
              {w.icon}
              {w.label}
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}
