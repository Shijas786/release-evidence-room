import type { Metadata } from "next";
import { Geist, Host_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const host = Host_Grotesk({ subsets: ["latin"], variable: "--font-host" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Release Evidence Room",
  description: "A review workspace for release checks, quoted sources, and ship decisions.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${host.variable} ${geist.variable} ${mono.variable}`}><body>{children}</body></html>;
}
