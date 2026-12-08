import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Pencil, MapPin, Building2, Factory, User, FileText, CheckCircle2, RotateCcw, Ban,
  MoreHorizontal, Clock, CalendarDays, Tag, Inbox, StickyNote, Users,
} from "lucide-react";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Initiaal, Pil, Eigenschap, Sectie } from "@/components/ui/lijst";
import { formatTime } from "@/lib/agenda";
import { EVENT_TYPES, EVENT_STATUSES, EVENT_SOURCES, labelFor } from "@/lib/domain";
import { type Toon } from "@/lib/lijst";
import { deleteEvent, setEventStatus } from "../actions";

export const metadata = { title: "Afspraak" };

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

const STATUS_TOON: Record<string, Toon> = { PLANNED: "amber", DONE: "groen", CANCELLED: "grijs" };

/** "ma 8 dec · 09:00 – 10:30", of een meerdaagse reeks. */
function wanneer(start: Date, end: Date | null, heleDag: boolean): string {
  const zelfdeDag =
    end &&
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();
  if (heleDag) {
    if (end && !zelfdeDag) return `${formatDate(start)} – ${formatDate(end)} (hele dag)`;
    return `${formatDate(start)} · hele dag`;
  }
  if (!end) return `${formatDate(start)} · ${formatTime(start)}`;
  if (zelfdeDag) return `${formatDate(start)} · ${formatTime(start)} – ${formatTime(end)}`;
  return `${formatDate(start)} ${formatTime(start)} – ${formatDate(end)} ${formatTime(end)}`;
}

/**
 * Eén afspraak in dossier-opzet: kop met wanneer, soort en status, links het
 * gespreksverslag en waar de afspraak over gaat, rechts een rail met alle
 * details en de koppelingen (klant, opdrachtgever, kandidaat, vacature).
 */
export default async function AfspraakDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await db.calendarEvent.findUnique({
    where: { id },
    include: { client: true, targetClient: true, candidate: true, vacancy: true, assignee: true },
  });
  if (!event) notFound();

  const tijd = wanneer(event.start, event.end, event.allDay);
  const koppelingen: { icoon: React.ReactNode; label: string; naam: string; href: string }[] = [
    ...(event.client
      ? [{ icoon: <Building2 />, label: "Klant", naam: event.client.companyName, href: `/klanten/${event.client.id}` }]
      : []),
    ...(event.targetClient
      ? [{ icoon: <Factory />, label: "Opdrachtgever", naam: event.targetClient.name, href: `/opdrachtgevers/${event.targetClient.id}` }]
      : []),
    ...(event.candidate
      ? [{
          icoon: <User />,
          label: "Kandidaat",
          naam: `${event.candidate.firstName} ${event.candidate.lastName}`.trim(),
          href: `/kandidaten/${event.candidate.id}`,
        }]
      : []),
    ...(event.vacancy
      ? [{ icoon: <FileText />, label: "Vacature", naam: event.vacancy.title, href: `/vacatures/${event.vacancy.id}` }]
      : []),
  ];

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/agenda" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Agenda
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={event.title} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{event.title}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  <span className="flex items-center gap-1.5"><Clock />{tijd}</span>
                  <span className="flex items-center gap-1.5"><Tag />{labelFor(EVENT_TYPES, event.type)}</span>
                  {event.location && <span className="flex items-center gap-1.5"><MapPin />{event.location}</span>}
                  <Pil toon={STATUS_TOON[event.status] ?? "grijs"}>{labelFor(EVENT_STATUSES, event.status)}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {event.status !== "DONE" && (
                  <form action={setEventStatus}>
                    <input type="hidden" name="id" value={event.id} />
                    <input type="hidden" name="status" value="DONE" />
                    <SubmitButton size="sm" pendingLabel="…">
                      <CheckCircle2 className="h-4 w-4" /> Afgerond
                    </SubmitButton>
                  </form>
                )}
                {event.status !== "PLANNED" && (
                  <form action={setEventStatus}>
                    <input type="hidden" name="id" value={event.id} />
                    <input type="hidden" name="status" value="PLANNED" />
                    <SubmitButton size="sm" variant="outline" pendingLabel="…">
                      <RotateCcw className="h-4 w-4" /> Heropenen
                    </SubmitButton>
                  </form>
                )}
                <Link href={`/agenda/${event.id}/bewerken`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Pencil className="h-4 w-4" /> Bewerken
                </Link>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    {event.status !== "CANCELLED" && (
                      <form action={setEventStatus}>
                        <input type="hidden" name="id" value={event.id} />
                        <input type="hidden" name="status" value="CANCELLED" />
                        <button
                          type="submit"
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-ink-700 hover:bg-canvas"
                        >
                          <Ban className="h-4 w-4 text-ink-400" /> Afspraak annuleren
                        </button>
                      </form>
                    )}
                    <ConfirmSubmit
                      action={deleteEvent}
                      id={event.id}
                      message={`Afspraak "${event.title}" verwijderen?`}
                    >
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <div className="h-4" />
          </div>

          <div className="space-y-6 px-6 py-6 lg:px-7">
            <Sectie titel="Notities / gespreksverslag" link={{ href: `/agenda/${event.id}/bewerken`, label: "Bijwerken" }}>
              {event.notes ? (
                <p className="rounded-[10px] border border-ink-200 bg-white px-4 py-3.5 text-[13.5px] whitespace-pre-wrap text-ink-700">
                  {event.notes}
                </p>
              ) : (
                <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
                  Nog geen notities.{" "}
                  <Link href={`/agenda/${event.id}/bewerken`} className="font-semibold text-brand-700 hover:underline">
                    Voeg een gespreksverslag toe
                  </Link>
                  .
                </p>
              )}
            </Sectie>

            <Sectie titel="Waar gaat het over" aantal={koppelingen.length}>
              {koppelingen.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
                  Deze afspraak is aan niemand gekoppeld.
                </p>
              ) : (
                <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
                  {koppelingen.map((k) => (
                    <li key={k.label}>
                      <Link href={k.href} className="flex h-[46px] items-center gap-3 px-3.5 text-[13px] hover:bg-ink-50">
                        <span className="text-ink-400 [&_svg]:h-4 [&_svg]:w-4">{k.icoon}</span>
                        <span className="w-28 shrink-0 text-ink-500">{k.label}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{k.naam}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Sectie>
          </div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>
              Afspraak
              <Link href={`/agenda/${event.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<Tag />} label="Soort">{labelFor(EVENT_TYPES, event.type)}</Eigenschap>
            <Eigenschap icoon={<CheckCircle2 />} label="Status">{labelFor(EVENT_STATUSES, event.status)}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Wanneer">
              <span title={tijd}>{tijd}</span>
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Hele dag">{event.allDay ? "Ja" : "Nee"}</Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Locatie">{event.location}</Eigenschap>
            <Eigenschap icoon={<Users />} label="Van">
              {event.assignee ? `${event.assignee.firstName} ${event.assignee.lastName}`.trim() : null}
            </Eigenschap>
            <Eigenschap icoon={<Inbox />} label="Bron">{labelFor(EVENT_SOURCES, event.source)}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Koppelingen</h2>
            {koppelingen.length === 0 ? (
              <p className="text-[12.5px] text-ink-400">Aan niemand gekoppeld.</p>
            ) : (
              koppelingen.map((k) => (
                <Eigenschap key={k.label} icoon={k.icoon} label={k.label}>
                  <Link href={k.href} title={k.naam} className="text-brand-700 hover:underline">{k.naam}</Link>
                </Eigenschap>
              ))
            )}
          </section>
          <section>
            <h2 className={RAILKOP}>Verslag</h2>
            <Eigenschap icoon={<StickyNote />} label="Notities">
              {event.notes ? `${event.notes.length} tekens` : null}
            </Eigenschap>
          </section>
        </aside>
      </div>
    </div>
  );
}
