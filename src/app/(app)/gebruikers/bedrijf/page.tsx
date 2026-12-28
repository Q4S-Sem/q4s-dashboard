import { metAdres } from "@/lib/bedrijfsadres";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { Gegevens } from "../Gegevens";
import { beheerder } from "../toegang";

export const metadata = { title: "Bedrijfsgegevens" };
export default async function Bedrijf() {
  await beheerder();
  const rij = await db.companySettings.findUnique({ where: {id:"default"}, select: {
    companyName:true, address:true, postalCode:true, city:true, country:true, email:true, phone:true,
    kvkNumber:true, vatNumber:true, website:true, emailSigAddress:true, emailSigWebsite:true, emailSigDisclaimer:true,
  }});
  const s = rij && metAdres(rij);
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="Bedrijfsgegevens" description="Gegevens voor facturen en contracten · alleen-lezen."/>
    {!s ? <p>Nog geen bedrijfsgegevens ingevuld.</p> : <>
      <Gegevens velden={{ Bedrijfsnaam:s.companyName, Adres:s.address, Plaats:[s.postalCode,s.city].join(" ").trim(), Land:s.country,
        "KvK-nummer":s.kvkNumber, "Btw-identificatienummer":s.vatNumber, "E-mail":s.email, Telefoon:s.phone, Website:s.website }}/>
      <h2 className="font-semibold">E-mailhandtekening voor het hele team</h2>
      <Gegevens velden={{ Adres:s.emailSigAddress, Website:s.emailSigWebsite, Disclaimer:s.emailSigDisclaimer }}/>
    </>}
  </div>;
}
