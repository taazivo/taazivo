import { bannerDefaults } from "./produceBanners";
import { CATALOG_CATEGORIES } from "./catalogData";
import { cmsPage, emptyDocument, footerFields, navFields, normalizeCms, type CmsDocument, type CmsHero, type CmsLink } from "./cmsModel";

const asset = (file: string) => ({ assetPath: `/images/taazivo/${file}` });
const link = (label: string, href = "") => ({ label, href });
const shop = link("Shop Fresh Now", "/shop");
const explore = link("Explore Categories", "/categories");

export const policyDescriptions: Record<string, string> = {
  "/faqs": "Find answers about our produce and sourcing, or contact us for help with an order.",
  "/delivery-information": "Check next-day delivery information and availability in your area.",
  "/returns-replacement": "For a return or replacement, contact support with your order ID and the items you need help with.",
  "/privacy-policy": "Contact Taazivo if you have a question about how your information is handled.",
  "/terms-conditions": "Contact Taazivo if you have a question about using the site or placing an order.",
};

const heroes: Record<string, Partial<CmsHero>> = {
  home: {
    label: "Fresh Fruits & Vegetables", heading: "Farm Fresh Produce Delivered to Your Doorstep",
    description: "Fresh, high-quality fruits and vegetables sourced with care, priced fairly, and delivered to your home next day.",
    primary: shop, secondary: link("Check Today’s Prices", "/price-tracker"), desktop: asset("home/farmer.webp"),
  },
  shop: bannerDefaults("shop"),
  categories: { ...bannerDefaults("categories"), primary: link("Explore Categories", "#browse-categories") },
  product: { heading: "{product}", description: "{description}" },
  tracker: bannerDefaults("tracker"),
  farmers: { ...bannerDefaults("farmers"), primary: shop, secondary: explore },
  about: {
    label: "About Taazivo", heading: "Farm Fresh, Every Day at Your Doorstep",
    description: "Fresh fruits and vegetables from trusted sources, with quality you can count on and fair, market-linked prices.",
    desktop: asset("shop/basket-hero.webp"),
  },
  contact: {
    heading: "Get in Touch with Taazivo",
    description: "Have a question, suggestion, or need help with your order? We’re here for you!",
    desktop: asset("company/contact-basket.webp"),
  },
  blog: bannerDefaults("blog"),
};

export const categoryHeroFiles: Record<string, string> = {
  vegetables: "categories/vegetables-hero.webp", fruits: "categories/fruits.webp",
  "leafy-greens": "home/category-leafy-greens.webp", "seasonal-picks": "categories/seasonal.webp",
  "farm-boxes": "categories/farm-box.webp", "herbs-essentials": "categories/essentials.webp",
  "exotic-fruits": "home/category-exotic-fruits.webp",
};

const nativeSlots: Record<string, Record<string, CmsLink>> = {
  home: {
    "freshness-heading": link("Freshness Guarantee"),
    "freshness-body": link("Our simple promises to bring you the freshest and highest-quality produce, always."),
    "shop-heading": link("Fresh Produce. Better Savings. Start Shopping on Taazivo Today!"),
    "delivery-heading": link("Order Tonight. Get Fresh Delivery Tomorrow."),
  },
  about: {
    "story-heading": link("Our Story"), "values-heading": link("Why Families Choose Taazivo"),
    "story-body": link("Taazivo started with a simple idea. Buying fresh fruits and vegetables for your family should be as easy as choosing them at the market. You should know what’s in season, how much you’re getting and what it costs."),
  },
  contact: {
    "order-help-heading": link("Need Help with Your Order?"),
    "contact-delivery-body": link("Next-day delivery is available in select areas for orders placed before 10 PM."),
  },
};

const navUrls: Record<string, string> = {
  home: "/", shop: "/shop", categories: "/categories", tracker: "/price-tracker", farmers: "/farmers", blog: "/blog",
  about: "/about", contact: "/contact", "dock-favorites": "/shop?wishlist=1", "dock-cart": "/cart",
};

const footerUrls: Record<string, string | undefined> = {
  all: "/shop", vegetables: "/categories/vegetables", fruits: "/categories/fruits", leafy: "/categories/leafy-greens",
  seasonal: "/categories/seasonal-picks", about: "/about", farmers: "/farmers", sustainability: "/farmers#featured-farmers",
  careers: "/contact?topic=careers#contact-form", blog: "/blog", faq: "/farmers#sourcing-faq",
  replacement: "/contact?topic=replacement#contact-form", returns: "/contact?topic=returns#contact-form",
  email: "mailto:support@taazivo.in", contact: "/contact", delivery: "/contact#delivery-info",
  instagram: process.env.NEXT_PUBLIC_TAAZIVO_INSTAGRAM_URL, facebook: process.env.NEXT_PUBLIC_TAAZIVO_FACEBOOK_URL,
  youtube: process.env.NEXT_PUBLIC_TAAZIVO_YOUTUBE_URL, linkedin: process.env.NEXT_PUBLIC_TAAZIVO_LINKEDIN_URL,
};

export function storefrontDefaults(key: string): CmsDocument {
  const doc = emptyDocument();
  const page = cmsPage(key);
  const category = CATALOG_CATEGORIES.find(({ slug }) => key === `category:${slug}`);
  const policy = page && policyDescriptions[page.path];
  doc.hero = { ...doc.hero, ...heroes[key] };
  // Both viewport sizes use the same artwork unless the storefront serves a dedicated mobile image.
  doc.hero.mobile ??= doc.hero.desktop;
  if (category) {
    const desktop = asset(categoryHeroFiles[category.slug]);
    doc.hero = { ...doc.hero, heading: category.name, description: category.description, desktop, mobile: desktop };
  }
  if (policy && page) doc.hero = { ...doc.hero, heading: page.title, description: policy };
  doc.slots = nativeSlots[key] ?? {};
  if (key === "home") doc.assets = {
    "shop-desktop": asset("home/shop-banner.webp"), "shop-mobile": asset("home/mobile-shop-banner.webp"),
    "delivery-banner": asset("home/order-banner.webp"),
  };
  if (key === "about") doc.assets = { story: asset("company/about-story.webp") };
  if (key === "navigation") {
    doc.logo = asset("company/brand.webp");
    doc.slots = Object.fromEntries(navFields.map(([id, label]) => [
      id, link(label.replace(/^(Dropdown|Bottom nav) · /, "").replace(/ \(mobile\)$/, ""),
        id.startsWith("category-") ? `/categories/${id.slice(9)}` : navUrls[id]),
    ]));
  }
  if (key === "footer") {
    doc.logo = asset("company/brand.webp");
    doc.description = "Fresh fruits and vegetables from trusted sources, delivered to your doorstep with care.";
    doc.copyright = "© 2025 Taazivo. All rights reserved.";
    doc.slots = Object.fromEntries(footerFields.map(([id, label]) => [
      id, link(id === "email" ? "support@taazivo.in" : label, footerUrls[id]),
    ]));
  }
  return normalizeCms(doc);
}

function mergeLink(base: CmsLink, override: CmsLink | undefined): CmsLink {
  return { label: override?.label || base.label, href: override?.href || base.href };
}

export function storefrontEditorDocument(key: string, content: unknown): CmsDocument {
  const base = storefrontDefaults(key);
  const draft = normalizeCms(content);
  return {
    ...draft,
    hero: {
      heading: draft.hero.heading || base.hero.heading, description: draft.hero.description || base.hero.description,
      label: draft.hero.label || base.hero.label, primary: mergeLink(base.hero.primary, draft.hero.primary),
      secondary: mergeLink(base.hero.secondary, draft.hero.secondary), desktop: draft.hero.desktop ?? base.hero.desktop,
      mobile: draft.hero.mobile ?? base.hero.mobile,
    },
    assets: { ...base.assets, ...draft.assets },
    slots: { ...draft.slots, ...Object.fromEntries(Object.entries(base.slots).map(([id, value]) => [id, mergeLink(value, draft.slots[id])])) },
    logo: draft.logo ?? base.logo, description: draft.description || base.description, copyright: draft.copyright || base.copyright,
  };
}

export function storefrontOverrides(key: string, content: unknown): CmsDocument {
  const base = storefrontDefaults(key);
  const draft = normalizeCms(content);
  const changed = (value: string, original: string) => value === original ? "" : value;
  const changedLink = (value: CmsLink, original: CmsLink) => ({
    label: changed(value.label, original.label), href: changed(value.href, original.href),
  });
  const changedImage = (value?: CmsHero["desktop"], original?: CmsHero["desktop"]) =>
    value?.assetPath && value.assetPath === original?.assetPath ? undefined : value;
  const slots = Object.entries(draft.slots).map(([id, value]) =>
    [id, changedLink(value, base.slots[id] ?? link(""))] as const);
  return {
    ...draft,
    hero: {
      heading: changed(draft.hero.heading, base.hero.heading), description: changed(draft.hero.description, base.hero.description),
      label: changed(draft.hero.label, base.hero.label), primary: changedLink(draft.hero.primary, base.hero.primary),
      secondary: changedLink(draft.hero.secondary, base.hero.secondary),
      desktop: changedImage(draft.hero.desktop, base.hero.desktop), mobile: changedImage(draft.hero.mobile, base.hero.mobile),
    },
    slots: Object.fromEntries(slots.filter(([, value]) => value.label || value.href)),
    assets: Object.fromEntries(Object.entries(draft.assets).filter(([id, ref]) => changedImage(ref, base.assets[id]))),
    logo: changedImage(draft.logo, base.logo),
    description: changed(draft.description, base.description), copyright: changed(draft.copyright, base.copyright),
  };
}
