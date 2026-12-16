"use client";

import type { ReactNode } from "react";
import { BookOpen, LayoutGrid, Leaf, Sprout, TrendingUp } from "lucide-react";
import { bannerDefaults, produceBanners, type BannerPage } from "@/lib/produceBanners";
import { CmsHeroPhoto, CmsText, useWebsiteCms } from "./WebsiteCms";
import styles from "./ProduceBanner.module.css";

const icons = { shop: Leaf, categories: LayoutGrid, farmers: Sprout, tracker: TrendingUp, blog: BookOpen };

function Accent({ page }: { page: BannerPage }) {
  if (page === "blog") return <svg aria-hidden="true" className={styles.vine} viewBox="0 0 360 60" preserveAspectRatio="none">
    <path d="M0 57Q42 42 182 50T311 42Q300 62 184 54T0 59Z M310 43Q310 9 358 3Q347 45 313 43L342 18Z" fill="currentColor" />
  </svg>;
  return <>
    <svg aria-hidden="true" className={styles.swoop} viewBox="0 0 200 12" preserveAspectRatio="none">
      <path d="M2 8Q90 -7 199 7Q200 9 197 9Q95 1 3 12Q-2 12 2 8" fill="currentColor" />
    </svg>
    <svg aria-hidden="true" className={styles.sprig} viewBox="0 0 52 52" fill="currentColor">
      <path d="M2 31C0 11 17 -2 20 3S10 25 2 31M10 34C25 13 47 10 47 17S25 35 10 34" />
      {page !== "shop" && <path d="M12 40C29 36 50 40 49 46S25 49 12 40" />}
    </svg>
  </>;
}

export function ProduceBanner({ page, headingId, children }: {
  page: BannerPage; headingId: string; children?: ReactNode;
}) {
  const Icon = icons[page];
  const { title, accent } = produceBanners[page];
  const defaults = bannerDefaults(page);
  const heading = useWebsiteCms(page)?.hero.heading;
  return <section className={`${styles.banner} ${styles[page]}`} aria-labelledby={headingId}>
    <div className={styles.copy}>
      <span className={styles.label}><Icon aria-hidden="true" /><CmsText page={page} field="label">{defaults.label}</CmsText></span>
      <h1 id={headingId}>{heading && heading !== defaults.heading ? heading : <>
        {title}{page === "shop" ? " " : <br />}{page === "tracker" && "for "}
        <em>{accent}<Accent page={page} /></em>
      </>}</h1>
      <p><CmsText page={page} field="description">{defaults.description}</CmsText></p>
    </div>
    <div className={styles.art}>
      <CmsHeroPhoto page={page} pictureClassName={styles.photo} src={defaults.desktop.assetPath}
        mobileSrc={defaults.mobile === defaults.desktop ? undefined : defaults.mobile.assetPath}
        alt={page === "farmers" ? "Three farmers with a basket of fresh vegetables" : ""} />
    </div>
    {children}
  </section>;
}
