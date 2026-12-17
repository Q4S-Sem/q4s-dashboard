import type { Metadata, Viewport } from "next";
import { Manrope, Geist_Mono } from "next/font/google";
import "./globals.css";

// Manrope — hetzelfde lettertype als Funnelbricks: strak, iets ronder en
// rustiger dan Geist, goed leesbaar in dichte tabellen.
const sans = Manrope({
  variable: "--font-sans-family",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = { interactiveWidget: "resizes-content", themeColor: "#ffffff" };

export const metadata: Metadata = {
  appleWebApp: { capable: true, title: "Q4S" },
  title: {
    default: "Q4S Dashboard",
    template: "%s · Q4S Dashboard",
  },
  description:
    "Het interne platform van Q4S voor detachering: werknemers, plaatsingen, urenregistratie, marges en facturatie.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="nl"
      className={`${sans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
