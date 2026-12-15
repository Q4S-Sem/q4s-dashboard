import type { JaarQuery } from "../JaarDossier";
import { NormPage } from "../NormPage";

export const metadata = { title: "ISO 9001" };

export default function Iso9001Page({searchParams}:{searchParams:JaarQuery}) {
  return (
    <NormPage
      title="ISO 9001"
      description="Kwaliteitsmanagement: laten zien dat we werken volgens vaste processen, klanttevredenheid meten en blijven verbeteren."
      norm="ISO" query={searchParams}
      links={[
        { href: "/evaluaties/inlener", label: "Inlener-evaluaties", uitleg: "Klanttevredenheid per plaatsing" },
        { href: "/certificeringen", label: "Certificeringen", uitleg: "Geldigheid van certificaten per medewerker" },
        { href: "/contracten", label: "Contracten", uitleg: "Overeenkomsten per plaatsing" },
        { href: "/agenda?paneel=taken", label: "Takenlijst", uitleg: "Verbeteracties en opvolging" },
      ]}
    />
  );
}
