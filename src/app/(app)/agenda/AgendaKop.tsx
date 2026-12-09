/** Welk scherm de kop toont (alleen nog informatief: er is één agenda-pagina). */
export type AgendaWeergave = "kalender" | "taken" | "afwezigheid";

/**
 * Kop van de agenda: titel met aantal, omschrijving en rechts de knoppen.
 * Geen Kalender/Taken/Afwezigheid-schakelaar meer — taken en afwezigheid staan
 * in de rechterkolom van de agenda zelf.
 */
export function AgendaKop({
  titel,
  aantal,
  omschrijving,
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
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel}
            {aantal !== undefined && <span className="ml-2 font-semibold text-ink-300">{aantal}</span>}
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">{omschrijving}</p>
        </div>
        {acties && <div className="ml-auto flex flex-wrap gap-2">{acties}</div>}
      </div>
    </>
  );
}
