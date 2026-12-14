"use client";

import { createContext, Suspense, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cmsImageUrl, cmsPage, cmsPages, normalizeCms, type CmsImageRef, type LiveCms, type CmsDocument } from "@/lib/cmsModel";

const CmsContext = createContext<LiveCms>({ documents: {}, media: {} });

type Draft = { key: string; document: CmsDocument; media: Record<string, string> };
type Preview = { path: string; message: string; draft?: Draft } | null;

function CmsPreviewRequest({ setPreview }: { setPreview: (preview: Preview) => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const key = params.get("cms-preview");
  const version = params.get("v");
  const studio = params.get("studio") === "1";
  useEffect(() => {
    if (!key || cmsPage(key)?.path !== pathname) {
      setPreview(null);
      return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams({ key });
    if (version !== null) query.set("v", version);
    if (studio && window.parent !== window) query.set("studio", "1");
    let receiveDraft: ((event: MessageEvent) => void) | undefined;
    setPreview({ path: pathname, message: "Loading draft preview…" });
    fetch(`/api/website-preview?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 409) {
          if (!controller.signal.aborted) setPreview({ path: pathname, message: "A newer draft is available. Reopen the preview from Website CMS." });
          return;
        }
        if (!response.ok) throw new Error("Draft unavailable");
        const draft: Draft = await response.json();
        if (controller.signal.aborted) return;
        setPreview({ path: pathname, message: "Draft preview", draft });
        if (query.has("studio")) {
          const origin = window.location.origin;
          let selected = "";
          let highlighted: Element | null = null;
          receiveDraft = (event) => {
            if (event.origin !== origin || event.source !== window.parent ||
                event.data?.type !== "taazivo:studio-draft" || event.data.key !== key) return;
            setPreview({ path: pathname, message: "Draft preview", draft: { ...draft, document: normalizeCms(event.data.document) } });
            const section = event.data.section;
            if (typeof section !== "string" || selected === section) return;
            selected = section;
            highlighted?.removeAttribute("data-cms-highlight");
            requestAnimationFrame(() => {
              if (section !== selected || controller.signal.aborted) return;
              const target = section === "hero" ? document.querySelector("main h1")?.closest("section")
                : section === "shared" ? document.querySelector(key === "footer" ? "footer" : "header")
                : document.getElementById(`cms-section-${section}`);
              highlighted = target ?? null;
              highlighted?.setAttribute("data-cms-highlight", "");
              highlighted?.scrollIntoView({ block: "nearest" });
            });
          };
          window.addEventListener("message", receiveDraft);
          window.parent.postMessage({ type: "taazivo:studio-ready", key }, origin);
        }
      }).catch(() => {
        if (!controller.signal.aborted) setPreview({ path: pathname, message: "Draft preview unavailable. Open it from Website CMS while signed in." });
      });
    return () => {
      controller.abort();
      if (receiveDraft) window.removeEventListener("message", receiveDraft);
      document.querySelector("[data-cms-highlight]")?.removeAttribute("data-cms-highlight");
    };
  }, [key, pathname, setPreview, studio, version]);
  return null;
}

export function WebsiteCmsProvider({ published, children }: { published: LiveCms; children: ReactNode }) {
  const pathname = usePathname();
  const [preview, setPreview] = useState<Preview>(null);
  const current = preview?.path === pathname ? preview : null;
  const draft = current?.draft;
  const cms = draft ? {
    documents: { ...published.documents, [draft.key]: draft.document },
    media: { ...published.media, ...draft.media },
  } : published;
  const theme = cms.documents.theme?.theme;
  return <CmsContext.Provider value={cms}>
    <Suspense fallback={null}><CmsPreviewRequest setPreview={setPreview} /></Suspense>
    {current && <p className="cms-preview-status" role="status">{current.message}</p>}
    <div className="site-theme" data-color={theme?.color} data-heading={theme?.heading} data-body={theme?.body} data-radius={theme?.radius}>{children}</div>
  </CmsContext.Provider>;
}

export function useWebsiteCms(key: string) {
  return useContext(CmsContext).documents[key];
}

export function CmsText({ page, field, children }: { page: string; field: "heading" | "description" | "label"; children: ReactNode }) {
  return useWebsiteCms(page)?.hero[field] || children;
}

export function CmsHeroPhoto({ page, src, mobileSrc, alt = "", className, pictureClassName }: {
  page: string; src: string; mobileSrc?: string; alt?: string; className?: string; pictureClassName?: string;
}) {
  const hero = useWebsiteCms(page)?.hero;
  const { media } = useContext(CmsContext);
  const desktop = hero?.desktop;
  const mobile = hero?.mobile;
  const img = <img src={desktop ? cmsImageUrl(desktop) : src} alt={desktop?.mediaId ? media[desktop.mediaId] ?? "" : alt}
    fetchPriority="high" className={className} />;
  if (!mobile && !mobileSrc && !pictureClassName) return img;
  const source = mobile ? cmsImageUrl(mobile) : mobileSrc;
  return <picture className={pictureClassName ?? "cms-picture"}>{source && <source media="(max-width: 760px)" srcSet={source} />}{img}</picture>;
}

export function CmsAsset({ desktop, mobile }: { desktop?: CmsImageRef; mobile?: CmsImageRef }) {
  const { media } = useContext(CmsContext);
  const base = desktop ?? mobile;
  if (!base) return null;
  return <picture className="cms-picture">
    {mobile && <source media="(max-width: 760px)" srcSet={cmsImageUrl(mobile)} />}
    <img src={cmsImageUrl(base)} alt={base.mediaId ? media[base.mediaId] ?? "" : ""} />
  </picture>;
}

export function CmsAction({ page, variant = "primary", className, href, children }: {
  page: string; variant?: "primary" | "secondary"; className: string; href: string; children: ReactNode;
}) {
  const action = useWebsiteCms(page)?.hero[variant];
  return <a className={className} href={action?.href || href}>{action?.label || children}</a>;
}

export function CmsSections() {
  const path = usePathname();
  const key = cmsPages.find((page) => page.path === path)?.key ?? (path.startsWith("/products/") ? "product" : "");
  const sections = useWebsiteCms(key)?.sections.filter((section) => section.enabled);
  if (!sections?.length) return null;
  return <div className="taazivo-home cms-section-list">
    {sections.map((section) => <section key={section.id} id={`cms-section-${section.id}`} className={`site-shell cms-section cms-${section.kind} cms-${section.tone} cms-${section.spacing}`}>
      <div>
        {section.heading && <h2>{section.heading}</h2>}
        {section.body && <p>{section.body}</p>}
        {section.button.label && section.button.href && <a className="home-button home-primary" href={section.button.href}>{section.button.label}</a>}
      </div>
      <CmsAsset desktop={section.desktop} mobile={section.mobile} />
    </section>)}
  </div>;
}

export function CmsLogo({ children, page = "navigation" }: { children: ReactNode; page?: "navigation" | "footer" }) {
  const logo = useWebsiteCms(page)?.logo;
  const { media } = useContext(CmsContext);
  return logo ? <img className="site-logo-image" src={cmsImageUrl(logo)} alt={(logo.mediaId && media[logo.mediaId]) || "Taazivo"} width={760} height={225} /> : children;
}

export function CmsSlotImage({ page, slot, src, alt }: { page: string; slot: string; src: string; alt: string }) {
  const asset = useWebsiteCms(page)?.assets[slot];
  const { media } = useContext(CmsContext);
  return <img src={asset ? cmsImageUrl(asset) : src} alt={asset?.mediaId ? media[asset.mediaId] || alt : alt} loading="lazy" />;
}

export function CmsSlotText({ page, slot, children }: { page: string; slot: string; children: ReactNode }) {
  return useWebsiteCms(page)?.slots[slot]?.label || children;
}

export function CmsOptionalLabel({ page }: { page: string }) {
  const label = useWebsiteCms(page)?.hero.label;
  return label ? <span className="home-eyebrow cms-custom-label">{label}</span> : null;
}

export function CmsOptionalActions({ page, primary = true, secondary = true }: { page: string; primary?: boolean; secondary?: boolean }) {
  const hero = useWebsiteCms(page)?.hero;
  const actions = [primary ? hero?.primary : undefined, secondary ? hero?.secondary : undefined];
  if (!actions.some((action) => action?.label && action.href)) return null;
  return <div className="cms-hero-actions">{actions.map((action, index) => action?.label && action.href
    ? <a key={index} className={`home-button ${index === 0 ? "home-primary" : "home-secondary"}`} href={action.href}>{action.label}</a>
    : null)}</div>;
}

export function CmsOptionalHeroAsset({ page }: { page: string }) {
  const hero = useWebsiteCms(page)?.hero;
  if (!hero?.desktop && !hero?.mobile) return null;
  return <div className="cms-optional-photo"><CmsAsset desktop={hero.desktop} mobile={hero.mobile} /></div>;
}
