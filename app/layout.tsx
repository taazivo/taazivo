import type { Metadata } from "next";
import { DM_Sans, Libre_Baskerville } from "next/font/google";
import { readLiveCms } from "@/lib/cmsData";
import { RootFrame } from "@/components/RootFrame";
import "./globals.css";
import "./home.css";
import "./site.css";
import "./account-ui.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const libreBaskerville = Libre_Baskerville({
  subsets: ["latin"],
  weight: "700",
  variable: "--font-libre-baskerville",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Taazivo — Fresh Produce, Delivered Tomorrow",
  description: "Fresh fruits and vegetables at fair, market-linked prices with next-day delivery.",
};

export const revalidate = 60;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const published = await readLiveCms();
  return <html lang="en" className={`${dmSans.variable} ${libreBaskerville.variable}`}><body><RootFrame published={published}>{children}</RootFrame></body></html>;
}
