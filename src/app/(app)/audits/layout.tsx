import { beheerder } from "../gebruikers/toegang";

export default async function AuditsLayout({children}:{children:React.ReactNode}) {
  await beheerder();
  return children;
}
