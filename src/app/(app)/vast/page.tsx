import { BeoordeelScherm } from "../kandidaten/BeoordeelScherm";

export const metadata = { title: "Beoordelen — vast" };
export const dynamic = "force-dynamic";

/**
 * Het oude adres van het spoor WNS+Deta vast: hetzelfde scherm Beoordelen, met
 * de chip Vast aan. Bookmarks blijven dus werken; in het menu staat Beoordelen
 * nog maar één keer (zie src/components/nav.ts).
 */
export default function Page() {
  return <BeoordeelScherm spoor="VAST" sp={{}} />;
}
