import { redirect } from "next/navigation";

/**
 * De CV's zijn één pagina geworden: "CV opmaak" (`/cv-opmaak`). Deze route
 * blijft bestaan als redirect, zodat oude links en bookmarks niet op een 404
 * belanden.
 */
export default function CvIndexPage() {
  redirect("/cv-opmaak");
}
