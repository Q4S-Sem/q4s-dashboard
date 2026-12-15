import type { JaarQuery } from "../JaarDossier";
import { NormPage } from "../NormPage";

export const metadata = { title: "VCU" };

export default function VcuPage({searchParams}:{searchParams:JaarQuery}) {
  return (
    <NormPage
      title="VCU"
      description="Veiligheid, gezondheid en milieu bij uitzenden en detacheren: veilig plaatsen, VCA-bevoegd personeel en evalueren op de werkplek."
      norm="VCU" query={searchParams}
      links={[
        { href: "/evaluaties/vcu", label: "VG-evaluaties", uitleg: "Veiligheidsevaluaties per plaatsing" },
        { href: "/certificeringen", label: "Certificeringen", uitleg: "VCA en overige certificaten met vervaldatum" },
        { href: "/audits/nen-4400", label: "Dossiercheck", uitleg: "Welke dossierstukken ontbreken of verlopen" },
        { href: "/plaatsingen", label: "Plaatsingen", uitleg: "Lopende plaatsingen per inlener" },
      ]}
    />
  );
}
