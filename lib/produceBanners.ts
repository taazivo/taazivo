// Shared by the public pages and the Website CMS editor.
export const produceBanners = {
  shop: {
    label: "Farm Fresh Produce", title: "Fresh Fruits &", accent: "Vegetables",
    description: "Explore a wide range of farm-fresh, high-quality fruits and vegetables at fair prices, delivered to your doorstep.",
    image: "shop/produce.webp",
  },
  categories: {
    label: "Browse Categories", title: "Explore All", accent: "Categories",
    description: "Shop farm-fresh fruits and vegetables by category. Discover a wide variety of fresh, high-quality produce for your everyday needs.",
    image: "categories/banner-desktop.webp",
  },
  tracker: {
    label: "Track Daily Prices", title: "Smart Price Tracker", accent: "Fresh Produce",
    description: "Track daily price changes, compare trends, and find the best time to buy your favourite fruits and vegetables.",
    image: "tracker/produce.webp", mobile: "tracker/produce-mobile.webp",
  },
  farmers: {
    label: "Our Farmers", title: "Our Farmers &", accent: "Sourcing Network",
    description: "We bring you fresh fruits and vegetables every day by sourcing from trusted wholesale mandis, local markets, and verified suppliers, while also building stronger, long-term relationships with farmers over time.",
    image: "farmers/produce.webp",
  },
  blog: {
    label: "Our Blog", title: "Fresh Ideas for a", accent: "Healthier You",
    description: "Tips, guides, and stories about fresh produce, healthy eating, and sustainable living.",
    image: "blog/produce.webp",
  },
};

export type BannerPage = keyof typeof produceBanners;

export function bannerDefaults(page: BannerPage) {
  const banner = produceBanners[page];
  const { label, title, accent, description, image } = banner;
  const desktop = { assetPath: "/images/taazivo/" + image };
  return {
    label, heading: [title, page === "tracker" && "for", accent].filter(Boolean).join(" "), description,
    desktop, mobile: "mobile" in banner ? { assetPath: "/images/taazivo/" + banner.mobile } : desktop,
  };
}
