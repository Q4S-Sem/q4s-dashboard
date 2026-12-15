import {Analyse,type Query} from "./Analyse";
export const metadata={title:"Bedrijfsoverzicht"};
export default function Pagina({searchParams}:{searchParams:Query}) {
  return <Analyse query={searchParams}/>;
}
