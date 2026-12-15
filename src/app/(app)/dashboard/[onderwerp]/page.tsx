import {Analyse,type Query} from "../Analyse";
export const metadata={title:"Analytics"};
export default async function Pagina({params,searchParams}:{params:Promise<{onderwerp:string}>;searchParams:Query}) {
  return <Analyse slug={(await params).onderwerp} query={searchParams}/>;
}
