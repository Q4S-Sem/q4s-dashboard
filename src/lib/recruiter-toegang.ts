import { db } from "./db";
import { eigenMedewerker, doelRecruiter } from "./recruiter-uren";
import type { SessionUser } from "./session";

export async function recruiterVoor(user:SessionUser, gevraagd?:string) {
  if (user.role === "ADMIN" && gevraagd) {
    const medewerker = await db.employee.findFirst({where:{id:gevraagd,active:true},select:{id:true}});
    if (!medewerker) return null;
    return doelRecruiter(true,null,medewerker.id);
  }
  if (!user.email.trim()) return null;
  const matches = await db.employee.findMany({
    where:{active:true,email:{equals:user.email.trim(),mode:"insensitive"}},select:{id:true},take:2,
  });
  return doelRecruiter(false,eigenMedewerker(matches),gevraagd);
}
