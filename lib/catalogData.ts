export type CatalogCategoryMeta = {
  slug: string;
  name: string;
  image: string;
  description: string;
  subcategories: string[];
};

export type CatalogItem = {
  id: string;
  name: string;
  hindiName?: string | null;
  aliases?: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  price: number;
  previousPrice: number;
  unit: string;
  image: string;
  fallbackImage: string;
  inStock: boolean;
  seasonal: boolean;
  popularRank: number;
};

export const CATALOG_CATEGORIES: CatalogCategoryMeta[] = [
  {
    slug: "vegetables",
    name: "Vegetables",
    image: "/images/taazivo/category-vegetables.jpg",
    description:
      "Farm-fresh, quality-checked vegetables for your daily meals, delivered fresh to your home.",
    subcategories: [
      "Root Vegetables",
      "Daily Staples",
      "Flower Vegetables",
      "Pods & Beans",
      "Gourds",
      "Others",
    ],
  },
  {
    slug: "fruits",
    name: "Fruits",
    image: "/images/taazivo/category-fruits.jpg",
    description:
      "Naturally sweet, handpicked orchard fruits sourced fresh for your family fruit bowl.",
    subcategories: ["Everyday Fruits", "Citrus & Juicy", "Orchard Picks", "Melons & Berries"],
  },
  {
    slug: "leafy-greens",
    name: "Leafy Greens",
    image: "/images/taazivo/category-leafy-greens.jpg",
    description:
      "Crisp, morning-harvested leafy greens packed with natural nutrition and freshness.",
    subcategories: ["Cooking Greens", "Salad Greens", "Micro & Sprouts"],
  },
  {
    slug: "seasonal-picks",
    name: "Seasonal Picks",
    image: "/images/taazivo/category-seasonal.jpg",
    description:
      "Peak-season harvests brought straight from partner farms at fair market-linked prices.",
    subcategories: ["Summer Mangoes", "Winter Specials", "Regional Favourites"],
  },
  {
    slug: "farm-boxes",
    name: "Farm Boxes",
    image: "/images/taazivo/category-farm-box.jpg",
    description:
      "Curated weekly produce boxes balanced for everyday cooking and family nutrition.",
    subcategories: ["Family Boxes", "Salad & Detox", "Fruit Assortments"],
  },
  {
    slug: "herbs-essentials",
    name: "Herbs & Essentials",
    image: "/images/taazivo/category-herbs.jpg",
    description:
      "Fragrant culinary herbs and kitchen essentials sourced fresh each morning.",
    subcategories: ["Fresh Herbs", "Aromatics", "Daily Garnishes"],
  },
  {
    slug: "exotic-fruits",
    name: "Exotic Fruits",
    image: "/images/taazivo/category-exotic-fruits.jpg",
    description:
      "Vibrant specialty fruits selected for peak ripeness, colour, and flavour.",
    subcategories: ["Tropical Exotics", "Imported & Specialty"],
  },
];
