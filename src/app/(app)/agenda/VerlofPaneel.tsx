import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, Plane } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { LEAVE_TYPES } from "@/lib/domain";
import { totalen, type AfwezigRij } from "@/lib/afwezigheid-lijst";
import { formatHours } from "@/lib/utils";
import type { Person } from "./taken/AssigneeSelect";
import { AfwezigheidTable } from "./afwezigheid/AfwezigheidTable";
import { addAbsence } from "./afwezigheid/actions";

/**
 * Het verlofoverzicht (HR) zoals het in het zijpaneel van de agenda staat.
 * Was een eigen pagina (/agenda/afwezigheid); het meldformulier en de lijst
 * zijn ongewijzigd — alleen de schil is nu een paneel.
 */

const FOUT: Record<string, string> = {
  persoon: "Kies een geldige collega.",
  datum: "Vul een geldige begindatum in.",
};

export function VerlofPaneel({
  rijen,
  collegas,
  nu,
  ok,
  fout,
  /** Vooraf gekozen soort verlof: "ZIEK" bij ziek melden. */
  soort = "VAKANTIE",
}: {
  rijen: AfwezigRij[];
  collegas: Person[];
  nu: Date;
  ok?: boolean;
  fout?: string;
  soort?: string;
}) {
  const som = totalen(rijen, nu);
  return (
    <div>
      <div className="space-y-3 px-6 pb-3.5">
        <p className="text-[13px] text-ink-500">
          {som.aantal} gepland · {formatHours(som.dagen)} dagen
          {som.nu > 0 && (
            <>
              {" "}
              · <span className="font-semibold text-emerald-700">{som.nu} nu afwezig</span>
            </>
          )}
          {som.ziek > 0 && (
            <>
              {" "}
              · <span className="font-semibold text-red-700">{som.ziek} ziek</span>
            </>
          )}
        </p>

        {ok && (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> Afwezigheid opgeslagen en zichtbaar in de agenda.
          </p>
        )}
        {fout && FOUT[fout] && (
          <p className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {FOUT[fout]}
          </p>
        )}

        {collegas.length === 0 ? (
          <EmptyState
            icon={<Plane className="h-6 w-6" />}
            title="Nog geen medewerkers"
            description="Voeg eerst je team toe bij Gegevens → Medewerkers om afwezigheid te kunnen melden."
            action={
              <Link href="/medewerkers/nieuw" className={buttonVariants()}>
                Naar Medewerkers
              </Link>
            }
          />
        ) : (
          /* Het meldformulier staat standaard dicht: de lijst is wat je meestal komt halen. */
          <details open={Boolean(fout)}>
            <summary
              className={buttonVariants({
                size: "sm",
                className: "list-none [&::-webkit-details-marker]:hidden",
              })}
            >
              <Plane className="h-4 w-4" /> Afwezigheid melden
              <ChevronDown className="h-4 w-4" />
            </summary>
            <form
              action={addAbsence}
              className="mt-3 grid gap-4 rounded-[10px] border border-ink-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
            >
              <Field label="Collega" htmlFor="employeeId">
                <Select id="employeeId" name="employeeId" required defaultValue="">
                  <option value="" disabled>
                    Kies…
                  </option>
                  {collegas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Soort" htmlFor="type">
                <Select id="type" name="type" defaultValue={soort}>
                  {LEAVE_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Van" htmlFor="startDate">
                <Input id="startDate" name="startDate" type="date" required />
              </Field>
              <Field label="Tot en met" htmlFor="endDate">
                <Input id="endDate" name="endDate" type="date" />
              </Field>
              <div className="flex">
                <SubmitButton className="w-full">
                  <Plane className="h-4 w-4" /> Melden
                </SubmitButton>
              </div>
              <div className="sm:col-span-2 lg:col-span-5">
                <Field label="Opmerking (optioneel)" htmlFor="notes">
                  <Input id="notes" name="notes" placeholder="bijv. wintersport / doktersbezoek" />
                </Field>
              </div>
            </form>
          </details>
        )}
      </div>

      <AfwezigheidTable rijen={rijen} nu={nu.toISOString()} />
    </div>
  );
}
