import type { Metadata } from "next";
import { Figtree, Gabarito } from "next/font/google";
import { appUrl } from "@/server/env";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-gabarito" });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "TeleJam – Filmabende mit Host", template: "%s – TeleJam" },
  description: "Einer drückt Play, alle jammen mit. Schau Filme mit anderen zur selben Zeit, mit Chat und einem Host, den alle live hören.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html suppressHydrationWarning lang="de" className={`${figtree.variable} ${gabarito.variable}`}>
      <body>{children}</body>
    </html>
  );
}
