import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { MotionProvider } from "@/components/MotionProvider";

const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const jetBrainsMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "TREMOR-GRIP | Workspace Sesi",
  description: "Pemantauan latihan genggaman berbasis sensor untuk terapis.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id" data-theme="light" className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}><body><MotionProvider><AuthProvider>{children}</AuthProvider></MotionProvider></body></html>;
}
