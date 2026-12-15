import "server-only";

import { unstable_cache } from "next/cache";

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

type CatalogImage = { image_url: string; alt_text: string | null; sort_order: number; is_primary: boolean };
type CatalogPrice = { product_variant_id: string; price_paise: number; previous_price_paise: number | null; previous_effective_on: string | null; effective_on: string; updated_at: string };
type CatalogVariant = {
  market_price_paise?: number | null;
  id: string;
  label: string;
  unit: string;
  quantity: number;
  stock: number | null;
  minimum_order: number;
  maximum_order: number;
};
type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category_id: string;
  category: { name: string; slug: string; image_url: string | null } | null;
  product_variants: CatalogVariant[];
  product_images: CatalogImage[];
};
type CatalogCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  parent_id: string | null;
  desktop_banner: string | null;
  mobile_banner: string | null;
};
type PriceHistoryRow = { product_variant_id: string; effective_on: string; price_paise: number };

async function fetchTable(path: string) {
  if (!supabaseUrl || !anonKey) throw new Error("Supabase is not configured");
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Supabase catalog request failed (${response.status})`);
  return response.json();
}

const readTable = unstable_cache(fetchTable, ["public-catalog-rest"], { revalidate: 20, tags: ["public-catalog"] });

async function readRecentHistory(variantIds?: string[]): Promise<PriceHistoryRow[]> {
  if (variantIds && !variantIds.length) return [];
  const variantFilter = variantIds ? `&product_variant_id=in.(${variantIds.map(encodeURIComponent).join(",")})` : "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  const start = new Date(Date.parse(today) - 89 * 86_400_000);
  const since = start.toISOString().slice(0, 10);
  const rows: PriceHistoryRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = await readTable(
      `price_history?select=product_variant_id,effective_on,price_paise&effective_on=gte.${since}${variantFilter}&order=effective_on.desc,product_variant_id.asc&limit=${pageSize}&offset=${offset}`
    ) as PriceHistoryRow[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function readPublicCategories(): Promise<CatalogCategory[]> {
  const rows = await readTable("categories?select=id,name,slug,description,image_url,sort_order,parent_id,desktop_banner,mobile_banner&is_active=eq.true&is_demo=eq.false&order=sort_order.asc,id.asc") as CatalogCategory[];
  const byId = new Map(rows.map((entry) => [entry.id, entry]));
  return rows.filter((entry) => {
    let parent = entry.parent_id;
    const visited = new Set([entry.id]);
    while (parent) {
      const ancestor = byId.get(parent);
      if (!ancestor || visited.has(parent)) return false;
      visited.add(parent);
      parent = ancestor.parent_id;
    }
    return true;
  });
}

const readProducts = unstable_cache(async () => {
  const query = "products?select=id,name,slug,description,category_id,display_name,hindi_name,aliases,featured,subcategory,is_seasonal,popular_rank,taazivo_product_categories(categories(slug)),category:categories!products_category_id_fkey(name,slug,image_url),product_variants(id,market_price_paise,label,unit,quantity,stock,minimum_order,maximum_order),product_images(image_url,alt_text,sort_order,is_primary)&is_active=eq.true&is_demo=eq.false&product_variants.is_active=eq.true&product_variants.is_demo=eq.false&order=name.asc&product_variants.order=created_at.asc,id.asc&product_images.order=is_primary.desc,sort_order.asc,id.asc";
  try {
    return await fetchTable(query);
  } catch (error) {
    // Keep selling packs available during a staged rollout to older schemas.
    if (error instanceof Error && error.message.endsWith("(400)")) {
      return fetchTable(query.replace("market_price_paise,", ""));
    }
    throw error;
  }
}, ["public-products-with-market"], { revalidate: 20, tags: ["public-catalog"] });

export async function readPublicCatalog(historyRequested = false, historyProduct?: string) {
  const [categories, products, prices, history] = await Promise.all([
    readPublicCategories(),
    readProducts(),
    readTable("taazivo_effective_prices?select=product_variant_id,price_paise,previous_price_paise,previous_effective_on,effective_on,updated_at"),
    historyRequested && !historyProduct ? readRecentHistory() : Promise.resolve([]),
  ]);
  const priceByVariant = new Map((prices as CatalogPrice[]).map((price) => [price.product_variant_id, price]));
  const active = new Set((categories as CatalogCategory[]).map(({ id }) => id));
  const normalizedProducts = (products as CatalogProduct[]).filter((product) => active.has(product.category_id)).map((product) => ({
    ...product,
    product_variants: product.product_variants.map((variant) => ({
      ...variant,
      product_prices: priceByVariant.has(variant.id) ? [priceByVariant.get(variant.id)!] : [],
    })),
  }));
  const scopedHistory = historyProduct ? await readRecentHistory(normalizedProducts.find(({ slug }) => slug === historyProduct)
    ?.product_variants.map(({ id }) => id) ?? []) : history;
  return { categories, products: normalizedProducts, history: scopedHistory };
}

export async function readCatalogMetadata(table: "products" | "categories", slug: string) {
  const rows = await readTable(`${table}?select=name,seo_title,meta_description,description&slug=eq.${encodeURIComponent(slug)}&is_active=eq.true&is_demo=eq.false&limit=1`);
  const entry = (rows as { name: string; seo_title: string | null; meta_description: string | null; description: string | null }[])[0];
  return entry ? { title: entry.seo_title || entry.name, description: entry.meta_description || entry.description || undefined } : {};
}
