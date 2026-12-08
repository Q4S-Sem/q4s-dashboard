import Link from "next/link";
import { Plane, CheckCircle2, AlertTriangle, ChevronDown } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { startOfDay } from "@/lib/agenda";
import { LEAVE_TYPES } from "@/lib/domain";
import { totalen, type AfwezigRij } from "@/lib/afwezigheid-lijst";
import { AgendaKop } from "../AgendaKop";
import { AfwezigheidTable } from "./AfwezigheidTable";
import { addAbsence } from "./actions";

export const metadata = { title: "Afwezigheid" };
export const dynamic = "force-dynamic";

function volledigeNaam(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}

const FOUT: Record<string, string> = {
  persoon: "Kies een geldige collega.",
  datum: "Vul een geldige begindatum in.",
};

export default async function AfwezigheidPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const nu = new Date();
  const vandaag = startOfDay(nu);

  const [employees, leaves] = await Promise.all([
    db.employee.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
    db.employeeLeave.findMany({
      where: { endDate: { gte: vandaag } },
      orderBy: { startDate: "asc" },
      include: { employee: true },
    }),
  ]);

  const rijen: AfwezigRij[] = leaves.map((lv) => ({
    id: lv.id,
    naam: volledigeNaam(lv.employee),
    opmerking: lv.notes,
    soort: lv.type,
    van: lv.startDate.toISOString(),
    tot: lv.endDate.toISOString(),
    dagen: lv.days,
  }));
  const som = totalen(rijen, nu);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <AgendaKop
        titel="Afwezigheid"
        aantal={som.aantal}
        omschrijving={
          <>
            Vakantie, ziekte en ander verlof van collega&apos;s — meteen zichtbaar in de kalender
            {som.nu > 0 && <> · <span className="font-semibold text-emerald-700">{som.nu} nu afwezig</span></>}
            {som.ziek > 0 && <> · <span className="font-semibold text-red-700">{som.ziek} ziek</span></>}.
          </>
        }
        actief="afwezigheid"
      />

      <div className="space-y-3 px-6 pb-3.5">
        {sp.ok && (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> Afwezigheid opgeslagen en zichtbaar in de agenda.
          </p>
        )}
        {sp.error && FOUT[sp.error] && (
          <p className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {FOUT[sp.error]}
          </p>
        )}

        {employees.length === 0 ? (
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
          <details open={Boolean(sp.error)}>
            <summary
              className={buttonVariants({
                size: "sm",
                className: "list-none [&::-webkit-details-marker]:hidden",
              })}
            >
              <Plane className="h-4 w-4" /> Afwezigheid melden
              <ChevronDown className="h-4 w-4" />
            </summary>
            <form action={addAbsence} className="mt-3 grid gap-4 rounded-[10px] border border-ink-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
              <Field label="Collega" htmlFor="employeeId">
                <Select id="employeeId" name="employeeId" required defaultValue="">
                  <option value="" disabled>
                    Kies…
                  </option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {volledigeNaam(e)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Soort" htmlFor="type">
                <Select id="type" name="type" defaultValue="VAKANTIE">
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
