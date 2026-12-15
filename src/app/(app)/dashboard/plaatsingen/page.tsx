import {Analyse,type Query} from "../Analyse";
export const metadata={title:"Plaatsingen & marges"};
export default function Pagina({searchParams}:{searchParams:Query}) {
  return <Analyse slug="plaatsingen" query={searchParams}/>;
}
