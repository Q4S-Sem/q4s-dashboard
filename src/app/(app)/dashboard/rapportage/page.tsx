import {Analyse,type Query} from "../Analyse";
export const metadata={title:"Omzet per klant"};
export default function Pagina({searchParams}:{searchParams:Query}) {
  return <Analyse slug="rapportage" query={searchParams}/>;
}
