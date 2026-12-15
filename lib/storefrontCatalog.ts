import type { CatalogItem } from "./catalogData";

type ApiVariant = {
  market_price_paise?: number | null;
  id: string; label: string; unit: string; quantity: number;
  stock: number | null; minimum_order: number; maximum_order: number;
  product_prices?: { price_paise: number; previous_price_paise: number | null; previous_effective_on?: string | null; effective_on?: string }[];
};

export type PublicCategory = {
  id: string; slug: string; name: string; description: string | null; image_url: string | null;
  parent_id: string | null; desktop_banner: string | null; mobile_banner: string | null;
};
export type SellingPack = {
  marketPrice?: number;
  id: string; label: string; grams: number | null; price: number; previousPrice: number;
  effectiveOn?: string; previousOn?: string | null; minimum: number; maximum: number; available: boolean;
};

export type CatalogPayload = {
  categories?: PublicCategory[];
  products?: {
    slug: string;
    name: string;
    description?: string | null;
    display_name?: string | null;
    hindi_name?: string | null;
    aliases?: string;
    featured?: boolean;
    taazivo_product_categories?: { categories: { slug: string } | null }[];
    subcategory?: string | null;
    is_seasonal?: boolean | null;
    popular_rank?: number | null;
    category?: { name: string; slug: string; image_url?: string | null } | null;
    product_variants?: ApiVariant[];
    product_images?: { image_url: string; alt_text?: string | null }[];
  }[];
  history?: PriceHistoryRow[];
};

export type PriceHistoryRow = { product_variant_id: string; effective_on: string; price_paise: number };
export type PricePoint = { date: string; price: number };
export type StorefrontProduct = CatalogItem & {
  description?: string | null;
  variantId?: string;
  packs: SellingPack[];
  featured: boolean;
  categorySlugs: string[];
  previousOn?: string | null;
  updatedOn?: string;
  photos?: { image_url: string; alt_text?: string | null }[];
};

export const productName = (item: CatalogItem) => item.name;
export const productPhoto = (item: CatalogItem) => item.image;
export const productUrl = (item: CatalogItem) => `/products/${encodeURIComponent(item.id)}`;
export const unitName = (item: CatalogItem) => item.unit.trim().replace(/^1\s+/, "");
const currency = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
export const money = (price: number) => currency.format(price);
export const priceChange = (item: CatalogItem) => item.previousPrice ? Math.round((item.price - item.previousPrice) / item.previousPrice * 100) : 0;

export function gramsInUnit(unit: string) {
  const match = unit.match(/([0-9]+(?:\.[0-9]+)?)\s*(kg|g)\b/i);
  if (!match) return null;
  const grams = Math.round(Number(match[1]) * (match[2].toLowerCase() === "kg" ? 1000 : 1));
  return grams > 0 ? grams : null;
}

export const formatWeight = (grams: number) => grams >= 1000 ? `${grams / 1000} kg` : `${grams} g`;

export function matchesProduce(item: CatalogItem, query: string) {
  return [item.name, item.id.replaceAll("-", " "), item.hindiName ?? "", item.aliases ?? ""].some((name) => name.toLowerCase().includes(query));
}

export function readStorefrontProducts(products: CatalogPayload["products"]): StorefrontProduct[] {
  return (products ?? []).flatMap((product) => {
    const packs = (product.product_variants ?? []).flatMap((variant): SellingPack[] => {
      const price = variant.product_prices?.[0];
      if (!price) return [];
      const minimum = variant.minimum_order ?? 1;
      const maximum = Math.min(variant.maximum_order ?? 99, variant.stock ?? Infinity);
      return [{
        id: variant.id, label: variant.label, grams: variant.unit === "kg" ? variant.quantity * 1000 : variant.unit === "g" ? variant.quantity : null,
        marketPrice: variant.market_price_paise ? variant.market_price_paise / 100 : undefined,
        price: price.price_paise / 100, previousPrice: (price.previous_price_paise ?? price.price_paise) / 100,
        effectiveOn: price.effective_on, previousOn: price.previous_effective_on, minimum, maximum, available: maximum >= minimum,
      }];
    });
    const primary = packs.find((pack) => pack.available) ?? packs[0];
    const category = product.category;
    if (!primary || !category) return [];
    const fallbackImage = category.image_url || "/images/taazivo/category-vegetables.jpg";
    return [{
      id: product.slug,
      name: product.display_name || product.name,
      hindiName: product.hindi_name,
      aliases: product.aliases,
      featured: product.featured ?? false,
      packs,
      description: product.description,
      categorySlug: category.slug, categoryName: category.name,
      categorySlugs: [category.slug, ...(product.taazivo_product_categories ?? []).flatMap(({ categories }) => categories?.slug ?? [])],
      subcategory: product.subcategory || "Others",
      price: primary.price, previousPrice: primary.previousPrice,
      updatedOn: primary.effectiveOn, previousOn: primary.previousOn,
      variantId: primary.id, unit: primary.label,
      image: product.product_images?.[0]?.image_url || fallbackImage,
      photos: product.product_images,
      fallbackImage,
      inStock: primary.available,
      seasonal: product.is_seasonal ?? false,
      popularRank: product.popular_rank ?? 99,
    }];
  });
}

export function productForPack(product: StorefrontProduct, pack: SellingPack): StorefrontProduct {
  return {
    ...product, price: pack.price, previousPrice: pack.previousPrice, unit: pack.label, variantId: pack.id,
    updatedOn: pack.effectiveOn, previousOn: pack.previousOn, inStock: pack.available,
  };
}

export function selectedPack(product: StorefrontProduct, id?: string) {
  return product.packs.find((pack) => pack.id === id || pack.label === id) ??
    product.packs.find((pack) => pack.id === product.variantId) ?? product.packs[0];
}

export function matchesCategory(product: StorefrontProduct, slug: string, categories: PublicCategory[]) {
  if (product.categorySlugs.includes(slug)) return true;
  const target = categories.find((entry) => entry.slug === slug);
  if (!target) return false;
  const bySlug = new Map(categories.map((category) => [category.slug, category]));
  const byId = new Map(categories.map((category) => [category.id, category]));
  return product.categorySlugs.some((categorySlug) => {
    let current = bySlug.get(categorySlug);
    while (current?.parent_id) {
      if (current.parent_id === target.id) return true;
      current = byId.get(current.parent_id);
    }
    return false;
  });
}

export const storefrontDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
export const hasPriceDropToday = (item: StorefrontProduct, day = storefrontDay()) =>
  item.updatedOn === day && Boolean(item.previousOn) && item.price < item.previousPrice;
export const hasPriceRiseToday = (item: StorefrontProduct, day = storefrontDay()) =>
  item.updatedOn === day && Boolean(item.previousOn) && item.price > item.previousPrice;

const dayMs = 86_400_000;
export const dateLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
function orderedPrices(item: StorefrontProduct, rows: PriceHistoryRow[]): PricePoint[] {
  const live = rows.filter((row) => row.product_variant_id === item.variantId).map((row) => ({
    date: row.effective_on, price: row.price_paise / 100,
  }));
  if (item.updatedOn && !live.some((point) => point.date === item.updatedOn)) {
    live.push({ date: item.updatedOn, price: item.price });
  }
  return live.sort((a, b) => a.date.localeCompare(b.date));
}

// Product detail shows recorded dates. Tracker ranges use calendar days.
export function recordedPrices(item: StorefrontProduct, rows: PriceHistoryRow[]): PricePoint[] {
  return orderedPrices(item, rows).slice(-7);
}

export function priceSeries(item: StorefrontProduct, rows: PriceHistoryRow[], days: number): { points: PricePoint[] } {
  const ordered = orderedPrices(item, rows);
  const start = Date.parse(storefrontDay()) - (days - 1) * dayMs;
  return { points: ordered.filter((point) => new Date(point.date).getTime() >= start) };
}

export function marketComparison(pack: SellingPack) {
  if (!pack.marketPrice || pack.marketPrice <= 0) return null;
  const difference = pack.price - pack.marketPrice;
  return { price: pack.marketPrice, higher: difference > 0, percent: Math.round(Math.abs(difference) / pack.marketPrice * 100) };
}
