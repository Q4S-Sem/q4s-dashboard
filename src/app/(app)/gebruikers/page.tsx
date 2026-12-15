import { db } from "@/lib/db";
import { parseHrefList } from "@/lib/session";
import { migrateAccessHrefs } from "@/components/nav";
import { beheerder } from "./toegang";
import { Team } from "./Team";

export const metadata = { title: "Gebruikers" };

export default async function GebruikersPage() {
  const me = await beheerder();
  const users = await db.appUser.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, jobTitle: true, phone: true, role: true,
      active: true, lastLoginAt: true, allowedHubs: true, allowedPages: true },
  });
  return <Team me={me.id} users={users.map(u => ({ ...u,
    allowedHubs: migrateAccessHrefs(parseHrefList(u.allowedHubs)),
    allowedPages: migrateAccessHrefs(parseHrefList(u.allowedPages)),
  }))} />;
}
