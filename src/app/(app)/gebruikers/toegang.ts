import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";

export async function eigenAccount() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function beheerder() {
  const user = await eigenAccount();
  if (user.role !== "ADMIN") redirect("/gebruikers/profiel");
  return user;
}
