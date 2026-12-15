import {Analyse,type Query} from "../Analyse";
export const metadata={title:"Recruitment"};
export default function Pagina({searchParams}:{searchParams:Query}) {
  return <Analyse slug="recruitment" query={searchParams}/>;
}