import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { portaalVelden, portaalWijziging } from "@/lib/portaal-bewerken";

export async function POST(request: Request) {
  const error = (status: number, message: string) => Response.json({message}, {status});
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type") !== "application/json") return error(403, "Ongeldig verzoek.");
  const user = await currentUser();
  if (user?.role !== "ADMIN") return error(403, "Log in als beheerder.");
  const parsed = portaalWijziging.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400, "Controleer de link en het nieuwe wachtwoord.");
  const { id, updatedAt, password } = parsed.data;
  const where = { id, updatedAt: new Date(updatedAt) };
  const conflict = () => error(409, "Dit portaal is gewijzigd of verwijderd. Ververs de pagina.");
  let bewijs: string | undefined;
  if (password) {
    const portal = await db.portalLogin.findFirst({ where, select: {passwordEnc:true} });
    if (!portal) return conflict();
    bewijs = portal.passwordEnc || (await db.portalLogin.findFirst({
      where: {passwordEnc: {not:""}}, select: {passwordEnc:true},
    }))?.passwordEnc;
  }
  let data;
  try { data = portaalVelden(parsed.data, bewijs); }
  catch { return error(409, "De lokale kluissleutel kon niet worden bevestigd. Niets opgeslagen. Je kunt de link apart opslaan."); }
  const result = await db.portalLogin.updateMany({ where, data });
  if (result.count !== 1) return conflict();
  revalidatePath("/gebruikers/wachtwoorden");
  return new Response(null, {status:204});
}
