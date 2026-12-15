import { JaarDossier, type JaarQuery } from "./JaarDossier";
export const metadata={title:"Auditoverzicht"};
export default function AuditsIndex({searchParams}:{searchParams:JaarQuery}) {
  return <JaarDossier query={searchParams}/>;
}
