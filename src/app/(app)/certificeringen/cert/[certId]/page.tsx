import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Award, Hash, Building2, CalendarDays, FileText, BellRing, User, Wrench, X,
} from "lucide-react";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { buttonVariants } from "@/components/ui/button";
import { vervalPil } from "@/lib/certificeringen-lijst";
import { CertFileButton } from "../../CertFileButton";
import { updateCertificate, deleteCertificateFile, uploadCertificateFile } from "../../actions";

export const metadata = { title: "Certificaat bewerken" };
export const dynamic = "force-dynamic";

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/** Datum als `yyyy-mm-dd` voor een `<input type="date">`. */
function iso(d: Date | null): string {
  if (!d) return "";
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/**
 * Eén certificaat, in dezelfde dossier-opzet als de map: kop met de persoon en
 * de vervalpil, links het formulier, rechts een rail met de certificaat- en
 * bestandsgegevens.
 */
export default async function CertificaatPage({
  params,
  searchParams,
}: {
  params: Promise<{ certId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { certId } = await params;
  const { error } = await searchParams;

  const cert = await db.certificate.findUnique({
    where: { id: certId },
    include: { consultant: { select: { id: true, firstName: true, lastName: true, discipline: true } } },
  });
  if (!cert) notFound();

  const naam = `${cert.consultant.firstName} ${cert.consultant.lastName}`.trim();
  const mapHref = `/certificeringen/${cert.consultantId}`;
  const pil = vervalPil(cert.expiryDate?.toISOString() ?? null);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href={mapHref} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Certificatenmap {naam}
            </Link>
            <div className="flex flex-wrap items-center gap-3.5 pb-4">
              <Initiaal naam={naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{cert.name}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  <Link href={mapHref} className="flex items-center gap-1.5 hover:text-ink-900">
                    <User />{naam}
                  </Link>
                  <span className="flex items-center gap-1.5">
                    <Wrench />{labelFor(DISCIPLINES, cert.consultant.discipline)}
                  </span>
                  <Pil toon={pil.toon}>{pil.label}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {cert.fileName && (
                  <a
                    href={`/api/certificates/${cert.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <FileText className="h-4 w-4" /> Bestand bekijken
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="px-6 py-6 lg:px-7">
            {error === "naam" && (
              <p className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                Geef een naam voor het certificaat op.
              </p>
            )}

            <form action={updateCertificate} className="max-w-2xl space-y-5 rounded-[10px] border border-ink-200 bg-white p-5">
              <input type="hidden" name="id" value={cert.id} />
              <Field label="Certificaat" htmlFor="name" required>
                <Input id="name" name="name" defaultValue={cert.name} required />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Nummer" htmlFor="number">
                  <Input id="number" name="number" defaultValue={cert.number ?? ""} />
                </Field>
                <Field label="Uitgever" htmlFor="issuer">
                  <Input id="issuer" name="issuer" defaultValue={cert.issuer ?? ""} placeholder="Bijv. Hobéon SKO" />
                </Field>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Afgegeven" htmlFor="issuedDate">
                  <Input id="issuedDate" name="issuedDate" type="date" defaultValue={iso(cert.issuedDate)} />
                </Field>
                <Field label="Vervaldatum" htmlFor="expiryDate">
                  <Input id="expiryDate" name="expiryDate" type="date" defaultValue={iso(cert.expiryDate)} />
                </Field>
              </div>

              <Field label="Notitie" htmlFor="notes">
                <Textarea id="notes" name="notes" defaultValue={cert.notes ?? ""} />
              </Field>

              <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
                <Link href={mapHref} className={buttonVariants({ variant: "outline" })}>
                  Annuleren
                </Link>
                <SubmitButton>Opslaan</SubmitButton>
              </div>
            </form>
          </div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>Certificaat</h2>
            <Eigenschap icoon={<Award />} label="Naam">{cert.name}</Eigenschap>
            <Eigenschap icoon={<Hash />} label="Nummer">{cert.number}</Eigenschap>
            <Eigenschap icoon={<Building2 />} label="Uitgever">{cert.issuer}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Afgegeven">
              {cert.issuedDate ? formatDate(cert.issuedDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Vervalt">
              {cert.expiryDate ? formatDate(cert.expiryDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<BellRing />} label="Laatst herinnerd">
              {cert.reminderSentAt ? formatDate(cert.reminderSentAt) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Toegevoegd">{formatDate(cert.createdAt)}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Bestand</h2>
            {cert.fileName ? (
              <>
                <Eigenschap icoon={<FileText />} label="Scan/PDF">
                  <a
                    href={`/api/certificates/${cert.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={cert.originalName ?? undefined}
                    className="text-brand-700 hover:underline"
                  >
                    {cert.originalName ?? "Bekijken"}
                  </a>
                </Eigenschap>
                <Eigenschap icoon={<Hash />} label="Grootte">
                  {cert.fileSize ? `${Math.max(1, Math.round(cert.fileSize / 1024))} kB` : null}
                </Eigenschap>
                <div className="mt-2">
                  <ConfirmSubmit
                    action={deleteCertificateFile}
                    id={cert.id}
                    message="Bestand verwijderen?"
                    description="Het certificaat zelf blijft staan, alleen de scan gaat weg."
                    trigger="button"
                    variant="outline"
                    size="sm"
                  >
                    <X className="h-4 w-4" /> Bestand verwijderen
                  </ConfirmSubmit>
                </div>
              </>
            ) : (
              <>
                <p className="mb-2 text-[12.5px] text-ink-500">Er hangt nog geen scan of PDF aan dit certificaat.</p>
                <CertFileButton
                  certId={cert.id}
                  action={uploadCertificateFile}
                  label="Bestand uploaden"
                  className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full sm:w-auto" })}
                />
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
