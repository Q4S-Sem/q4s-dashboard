import {redirect} from "next/navigation";
import {canAccessPath} from "@/components/nav";
import {groepen} from "@/lib/analyse";
import {currentUser} from "@/lib/session";
export const metadata={title:"Analytics"};
/** Geen eigen overzicht: door naar de eerste analyse die je mag zien. */
export default async function Pagina() {
  const user=await currentUser();
  if(!user) redirect("/login");
  const id=groepen.flatMap(g=>g.ids).find(k=>canAccessPath(`/dashboard/${k}`,user));
  if(id) redirect(`/dashboard/${id}`);
  return <p className="text-sm text-ink-600">Er zijn geen analyses beschikbaar voor je toegangsrechten. Vraag een beheerder om toegang.</p>;
}
