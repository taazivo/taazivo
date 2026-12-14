import { normalizeSiteTheme } from "./siteTheme";
import { CATALOG_CATEGORIES } from "./catalogData";
import { isStorefrontAsset } from "./storefrontMedia";

export const cmsPages = [
  { key: "home", title: "Homepage", path: "/" },
  { key: "shop", title: "Shop", path: "/shop" },
  { key: "categories", title: "All Categories", path: "/categories" },
  ...CATALOG_CATEGORIES.map(({ slug, name }) => ({ key: `category:${slug}`, title: `Category · ${name}`, path: `/categories/${slug}` })),
  { key: "product", title: "Product details template", path: "/products/tomato" },
  { key: "tracker", title: "Price Tracker", path: "/price-tracker" },
  { key: "farmers", title: "Our Farmers", path: "/farmers" },
  { key: "about", title: "About Us", path: "/about" },
  { key: "contact", title: "Contact Us", path: "/contact" },
  { key: "blog", title: "Blog landing", path: "/blog" },
  { key: "faqs", title: "FAQs", path: "/faqs" },
  { key: "delivery", title: "Delivery Information", path: "/delivery-information" },
  { key: "returns", title: "Returns & Replacement", path: "/returns-replacement" },
  { key: "privacy", title: "Privacy Policy", path: "/privacy-policy" },
  { key: "terms", title: "Terms & Conditions", path: "/terms-conditions" },
] as const;

export const cmsDocuments = [
  ...cmsPages, { key: "navigation", title: "Navbar & mobile navigation", path: "/" },
  { key: "footer", title: "Footer", path: "/" },
  { key: "theme", title: "Theme & SEO", path: "/shop" },
] as const;

export const navFields = [
  ["home", "Home"], ["shop", "Shop"], ["categories", "Categories"], ["tracker", "Price Tracker"],
  ["farmers", "Our Farmers"], ["blog", "Blog"], ["about", "About Us (mobile)"], ["contact", "Contact Us (mobile)"],
  ...CATALOG_CATEGORIES.map(({ slug, name }) => [`category-${slug}`, `Dropdown · ${name}`]),
  ["dock-location", "Bottom nav · Location"], ["dock-search", "Bottom nav · Search"], ["dock-account", "Bottom nav · Account"],
  ["dock-favorites", "Bottom nav · Favorites"], ["dock-cart", "Bottom nav · Cart"],
] as [string, string][];

export const footerFields = [
  ["all", "All Products"], ["vegetables", "Vegetables"], ["fruits", "Fruits"], ["leafy", "Leafy Greens"], ["seasonal", "Seasonal Picks"],
  ["about", "About Us"], ["farmers", "Our Farmers"], ["sustainability", "Sustainability"], ["careers", "Careers"], ["blog", "Blog"],
  ["faq", "FAQs"], ["replacement", "Replace an Item"], ["returns", "Refund & Returns"], ["email", "Support email"], ["contact", "Contact Us"],
  ["next-day", "Next-day Delivery"], ["cutoff", "Order before 10 PM"], ["delivery-area", "Check Delivery Area"], ["delivery", "Delivery Policy"],
  ["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube"], ["linkedin", "LinkedIn"],
] as const;

export const cmsTones = ["default", "cream", "sage", "forest"] as const;
export const cmsSpacings = ["compact", "normal", "spacious"] as const;
export const cmsSectionKinds = ["text", "banner", "information"] as const;
export const cmsCollections = ["Banners", "Products", "Categories", "Farmers", "Blog", "Logos", "Other"] as const;

export type CmsLink = { label: string; href: string };
export type CmsImageRef = { mediaId: string; assetPath?: never } | { assetPath: string; mediaId?: never };
export type CmsHero = {
  heading: string; description: string; label: string; primary: CmsLink; secondary: CmsLink;
  desktop?: CmsImageRef; mobile?: CmsImageRef;
};
export type CmsSection = {
  id: string; kind: (typeof cmsSectionKinds)[number]; enabled: boolean;
  heading: string; body: string; button: CmsLink; desktop?: CmsImageRef; mobile?: CmsImageRef;
  tone: (typeof cmsTones)[number]; spacing: (typeof cmsSpacings)[number];
};
export type CmsDocument = {
  hero: CmsHero; sections: CmsSection[]; assets: Record<string, CmsImageRef>;
  slots: Record<string, CmsLink>; logo?: CmsImageRef; description: string; copyright: string;
  featuredProducts: string[]; featuredCategories: string[];
  theme?: ReturnType<typeof normalizeSiteTheme>;
};
export type CmsMedia = {
  id: string; alt_text: string; file_name: string; collection: string;
  object_path: string; bytes: number; width: number; height: number; archived: boolean;
};
export type LiveCms = { documents: Record<string, CmsDocument>; media: Record<string, string> };

const emptyLink = (): CmsLink => ({ label: "", href: "" });
export const emptyDocument = (): CmsDocument => ({
  hero: { heading: "", description: "", label: "", primary: emptyLink(), secondary: emptyLink() },
  sections: [], assets: {}, slots: {}, description: "", copyright: "", featuredProducts: [], featuredCategories: [],
});

export const emptyLiveCms: LiveCms = { documents: {}, media: {} };
export const cmsMediaPath = (id: string) => `/api/website-media/${id}`;
export const cmsImageUrl = (ref: CmsImageRef) => ref.mediaId ? cmsMediaPath(ref.mediaId) : ref.assetPath;
export function cmsImageRef(value: string): CmsImageRef | undefined {
  if (isCmsId(value)) return { mediaId: value };
  if (isStorefrontAsset(value)) return { assetPath: value };
}
export const isCmsId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
export const cmsPage = (key: string) => cmsDocuments.find((page) => page.key === key);

function editorSegment(key: string) {
  return key.replace(/^category:/, "category-");
}

export function cmsEditorPath(key: string) {
  return `/admin/website/${editorSegment(key)}`;
}

export function cmsEditorPage(segment: string) {
  return cmsDocuments.find(({ key }) =>
    segment === editorSegment(key) || segment === key || segment === encodeURIComponent(key));
}

export function safeCmsLink(input: string) {
  if (!input || /[\\\u0000-\u0020\u007f]/.test(input)) return "";
  if ((input.startsWith("/") && !input.startsWith("//")) || input.startsWith("#")) return input;
  if (/^mailto:[^@]+@[^@]+\.[^@]+$/i.test(input) || /^tel:\+?[0-9]+$/i.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* Invalid URLs are rendered as plain text. */ }
  return "";
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

const text = (value: unknown, limit: number) => typeof value === "string" ? value.trim().slice(0, limit) : "";
function image(value: unknown) {
  const { mediaId, assetPath } = object(value);
  if (isCmsId(mediaId)) return { mediaId };
  if (isStorefrontAsset(assetPath)) return { assetPath };
}
const link = (value: unknown, limit = 90) => ({ label: text(object(value).label, limit), href: safeCmsLink(text(object(value).href, 700)) });
const slugs = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((slug): slug is string => typeof slug === "string" && /^[a-z0-9][a-z0-9-]{0,89}$/.test(slug)))].slice(0, 16) : [];

export function normalizeCms(value: unknown): CmsDocument {
  const root = object(value);
  const hero = object(root.hero);
  const sections: CmsSection[] = [];
  const ids = new Set<string>();
  if (Array.isArray(root.sections)) {
    for (const raw of root.sections.slice(0, 16)) {
      const row = object(raw);
      if (!isCmsId(row.id) || ids.has(row.id)) continue;
      ids.add(row.id);
      sections.push({
        id: row.id, kind: cmsSectionKinds.find((kind) => kind === row.kind) ?? "text",
        enabled: row.enabled !== false, heading: text(row.heading, 150), body: text(row.body, 5500),
        button: link(row.button), desktop: image(row.desktop), mobile: image(row.mobile),
        tone: cmsTones.find((tone) => tone === row.tone) ?? "default",
        spacing: cmsSpacings.find((spacing) => spacing === row.spacing) ?? "normal",
      });
    }
  }
  const slots = Object.fromEntries(Object.entries(object(root.slots)).filter(([key]) => /^[a-z][a-z0-9-]{0,69}$/.test(key)).slice(0, 65)
    .map(([key, slot]) => [key, link(slot, nativeBodyFields.has(key) ? 700 : 90)]));
  const assets: CmsDocument["assets"] = {};
  for (const [id, value] of Object.entries(object(root.assets)).slice(0, 12)) {
    const ref = image(value);
    if (ref && /^[a-z][a-z0-9-]{0,69}$/.test(id)) assets[id] = ref;
  }
  return {
    hero: {
      heading: text(hero.heading, 150), description: text(hero.description, 700), label: text(hero.label, 80),
      primary: link(hero.primary), secondary: link(hero.secondary), desktop: image(hero.desktop), mobile: image(hero.mobile),
    },
    sections, slots, assets, logo: image(root.logo), description: text(root.description, 400), copyright: text(root.copyright, 160),
    theme: root.theme ? normalizeSiteTheme(root.theme) : undefined,
    featuredProducts: slugs(root.featuredProducts), featuredCategories: slugs(root.featuredCategories),
  };
}

export const nativeBodyFields = new Set(["freshness-body", "story-body", "contact-delivery-body"]);

export function nativeImagesFor(key: string): [string, string][] {
  if (key === "home") return [
    ["shop-desktop", "Shop promotion desktop artwork"], ["shop-mobile", "Shop promotion mobile artwork"],
    ["delivery-banner", "Delivery promotion artwork"],
  ];
  return key === "about" ? [["story", "Our Story image"]] : [];
}

export function nativeFieldsFor(key: string): [string, string][] {
  if (key === "home") return [
    ["freshness-heading", "Freshness guarantee heading"],
    ["freshness-body", "Freshness guarantee description"],
    ["shop-heading", "Shop promotion heading"], ["delivery-heading", "Delivery promotion heading"],
  ];
  if (key === "about") return [["story-heading", "Our Story heading"], ["story-body", "Our Story description"], ["values-heading", "Values heading"]];
  if (key === "contact") return [["order-help-heading", "Order support heading"], ["contact-delivery-body", "Delivery information description"]];
  return [];
}
