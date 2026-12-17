import { createHash } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { productie } from "@/lib/livegang";
import { getObject, putObject, usingR2 } from "@/lib/storage";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Actie } from "../TestBron";
import Bronnen from "./Bronnen";

// Only the locally verified snapshot is accepted. No arbitrary uploads or live invoice writes.
const digest = "1dfc8fee43ab662ad6853aa439894b60aa97c61c8a4c85339ccaabcab292032f";
const key = `finance-review/2026/${digest}.json`;
const url = "/facturatie/broncontrole";
const geldig = (b: Buffer) => createHash("sha256").update(b).digest("hex") === digest;

async function beheerder() {
  if (!productie(process.env.VERCEL_ENV) || (await currentUser())?.role !== "ADMIN") notFound();
}

async function bewaar(form: FormData) {
  "use server";
  await beheerder();
  const file = form.get("bron");
  if (!usingR2() || !(file instanceof File) || file.size > 500000) redirect(url + "?fout=1");
  const b = Buffer.from(await file.arrayBuffer());
  if (!geldig(b)) redirect(url + "?fout=1");
  await putObject(key, b, "application/json");
  redirect(url);
}

export default async function Broncontrole({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  await beheerder();
  const { fout } = await searchParams;
  let bytes: Buffer | undefined;
  try {
    if (usingR2()) bytes = await getObject(key);
  } catch (e) {
    if (!(e instanceof Error && e.name === "NoSuchKey")) throw e;
  }
  return <div className="space-y-5">
    <PageHeader title="Broncontrole 2026" description="Factuur overzicht 2026 · 17 december 2026 · Alleen ter controle, niet geboekt. Bedragen in euro, exclusief btw." actions={<Actie href="/facturatie">Deze week</Actie>} />
    {!usingR2() ? <p>Documentopslag niet aangesloten.</p> : bytes ? (
      geldig(bytes) ? <Bronnen data={JSON.parse(bytes.toString("utf8"))} /> : <p role="alert">Bestandscontrole mislukt.</p>
    ) : <form action={bewaar} data-no-persist="" className="space-y-3">
      <label className="block">Gecontroleerd bronbestand van 17 december<input className="block" required type="file" name="bron" accept=".json" /></label>
      <button className={buttonVariants({ variant: "primary" })}>Brongegevens opslaan</button>
      {fout && <p role="alert">Bestand komt niet overeen met de gecontroleerde versie.</p>}
    </form>}
  </div>;
}
