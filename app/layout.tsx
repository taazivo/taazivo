import type { Metadata } from "next";
import { DM_Sans, Libre_Baskerville } from "next/font/google";
import { defaultSiteDescription, defaultSiteTitle } from "@/lib/siteTheme";
import { cmsImageUrl } from "@/lib/cmsModel";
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

export async function generateMetadata(): Promise<Metadata> {
  const { documents } = await readLiveCms();
  const document = documents.theme;
  const title = document?.theme?.title || defaultSiteTitle;
  const description = document?.theme?.description || defaultSiteDescription;
  const reference = document?.assets["social-preview"];
  const image = reference && cmsImageUrl(reference);
  if (!image) return { title, description };
  const images = [image];
  return {
    title, description,
    metadataBase: new URL(process.env.TAAZIVO_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")),
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const revalidate = 60;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const published = await readLiveCms();
  return <html lang="en" className={`${dmSans.variable} ${libreBaskerville.variable}`}><body><RootFrame published={published}>{children}</RootFrame></body></html>;
}
