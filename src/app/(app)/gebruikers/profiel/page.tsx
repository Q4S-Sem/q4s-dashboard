import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader } from "@/components/ui/page-header";
import { db } from "@/lib/db";
import { eigenAccount } from "../toegang";
import { Gegevens } from "../Gegevens";

export const metadata = { title: "Mijn profiel" };
export default async function Profiel() {
  const me = await eigenAccount();
  const [account, medewerker] = await Promise.all([
    db.appUser.findUniqueOrThrow({ where: { id: me.id }, select: { phone: true, jobTitle: true } }),
    db.employee.findUnique({ where: { email: me.email.toLowerCase() }, select: { phone: true, jobTitle: true } }),
  ]);
  return <div className="max-w-4xl space-y-6">
    <PageHeader title="Mijn profiel" description="Deze gegevens staan ook in je e-mailhandtekening." actions={<Avatar name={me.name} size="md"/>}/>
    <Gegevens velden={{ Naam: me.name, Functie: medewerker?.jobTitle || account.jobTitle,
      "E-mailadres": me.email, Telefoon: medewerker?.phone || account.phone, Rol: me.role === "ADMIN" ? "Beheerder" : "Gebruiker" }}/>
    <p className="text-sm text-ink-600">Klopt er iets niet? Vraag een beheerder je account of medewerkerskaart bij te werken.</p>
    <div className="divide-y divide-ink-100 rounded-lg border border-ink-200">
      {[["beveiliging","Beveiliging"],["meldingen","Meldingen"],["handtekening","E-mailhandtekening"]].map(([pad,naam]) =>
        <Link key={pad} className="flex items-center justify-between p-4 text-sm font-medium hover:bg-ink-50" href={`/gebruikers/${pad}`}>{naam}<ChevronRight size={16}/></Link>)}
    </div>
  </div>;
}
