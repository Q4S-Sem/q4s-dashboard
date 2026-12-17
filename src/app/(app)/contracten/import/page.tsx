import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { db } from "@/lib/db";
import { isAdminSession } from "@/lib/session";
import { dedupeSleutel, type ImportDoel } from "@/lib/contract-import";
import { ImportKiezer } from "./ImportKiezer";

export const metadata = { title: "Contracten importeren" };
export const dynamic = "force-dynamic";

/**
 * Bestaande contractmappen van schijf in de dossiers zetten.
 *
 * Alleen voor een beheerder — en dat wordt hier op de SERVER gecontroleerd, niet
 * in de browser; de server action (`importeerDossierBestand`) kijkt er nog een
 * keer naar, want een action is een eigen endpoint.
 *
 * De pagina stuurt alleen de namen van de bestaande dossiers naar de browser.
 * Het kiezen van de map, het lezen van de (optionele) inventaris-JSON en het
 * koppelen gebeurt lokaal: de inventaris en de niet-gekozen bestanden komen
 * nooit op de server. Pas na een expliciete bevestiging gaan de aangevinkte
 * bestanden één voor één naar de server.
 */
export default async function ContractenImportPage() {
  if (!(await isAdminSession())) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <ShieldAlert className="mx-auto h-7 w-7 text-amber-600" />
        <h1 className="mt-3 text-[20px] font-bold text-ink-900">Alleen voor een beheerder</h1>
        <p className="mt-1.5 text-[13.5px] text-ink-500">
          Importeren zet bestanden in de dossiers van personen en bedrijven. Vraag een beheerder om dit te doen.
        </p>
        <Link href="/contracten" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Terug naar Contracten
        </Link>
      </div>
    );
  }

  const [mensen, personeel, klanten, docs, medewerkerDocs, klantDocs] = await Promise.all([
    db.consultant.findMany({
      where: { OR: [{ active: true }, { contracts: { some: {} } }] },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
    db.employee.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
    db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
    // Wat er al ligt — zodat een tweede keer importeren niets dubbel doet.
    db.document.findMany({ select: { consultantId: true, originalName: true, size: true } }),
    db.employeeDocument.findMany({ select: { employeeId: true, originalName: true, fileSize: true } }),
    db.clientDocument.findMany({ select: { clientId: true, originalName: true, size: true } }),
  ]);

  const doelen: ImportDoel[] = [
    ...mensen.map((m) => ({ soort: "consultant" as const, id: m.id, naam: `${m.firstName} ${m.lastName}`.trim() })),
    ...personeel.map((e) => ({ soort: "employee" as const, id: e.id, naam: `${e.firstName} ${e.lastName}`.trim() })),
    ...klanten.map((k) => ({ soort: "client" as const, id: k.id, naam: k.companyName })),
  ];

  const sleutel = (soort: ImportDoel["soort"], id: string, naam: string, grootte: number) =>
    dedupeSleutel({ soort, id, naam: "" }, naam, grootte);
  const alAanwezig = [
    ...docs.map((d) => sleutel("consultant", d.consultantId, d.originalName, d.size)),
    ...medewerkerDocs.map((d) => sleutel("employee", d.employeeId, d.originalName, d.fileSize)),
    ...klantDocs.map((d) => sleutel("client", d.clientId, d.originalName, d.size)),
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link href="/contracten" className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Contracten
        </Link>
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">Contracten importeren</h1>
        <p className="mt-1 max-w-[80ch] text-[13.5px] text-ink-500">
          Kies de map Q4S – Contracten &amp; Overeenkomsten en de bijbehorende JSON-inventaris. Het koppelen gebeurt in deze browser; er gaat niets naar de server tot je onderaan
          bevestigt — en dan alleen de bestanden die je hebt aangevinkt.
        </p>
      </div>
      <ImportKiezer doelen={doelen} alAanwezig={alAanwezig} />
    </div>
  );
}
