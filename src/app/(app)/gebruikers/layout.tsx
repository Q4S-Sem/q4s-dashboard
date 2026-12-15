import { eigenAccount } from "./toegang";

export default async function Instellingen({ children }: { children: React.ReactNode }) {
  await eigenAccount();
  return <div className="min-w-0 [&_h1]:tracking-tight [&_input]:min-w-0 [&_fieldset]:min-w-0">
    {children}
  </div>;
}
