import "server-only";
import { notFound } from "next/navigation";
import { findAdminAccess, requireAdmin } from "./adminData";
import { canReadCatalog } from "./adminPermissions";
import { storefrontAuth } from "./storefrontAuth";

export type AdminCategory = {
  id: string; slug: string; name: string; description: string | null; image_url: string | null;
  desktop_banner: string | null; mobile_banner: string | null; parent_id: string | null;
  seo_title: string | null; meta_description: string | null; sort_order: number; is_active: boolean;
};
export type AdminPack = {
  id: string; sku: string; label: string; unit: string; quantity: number;
  is_active: boolean; stock: number | null; minimum_order: number; maximum_order: number;
};
export type AdminProduct = {
  id: string; slug: string; name: string; display_name: string | null; hindi_name: string | null; aliases: string;
  category_id: string; subcategory: string | null; description: string | null; is_seasonal: boolean;
  is_active: boolean; featured: boolean; popular_rank: number | null; seo_title: string | null; meta_description: string | null;
  archived_at?: string | null;
  updated_at?: string;
  product_variants: AdminPack[]; product_images: { image_url: string; sort_order: number; is_primary: boolean; alt_text?: string | null }[];
  taazivo_product_categories: { category_id: string }[];
};
export type AdminPrice = {
  product_variant_id: string; price_paise: number; previous_price_paise?: number | null; effective_on: string;
  updated_at?: string; created_at?: string;
};
export type PriceEntry = {
  variant_id: string; price_paise?: number;
  market_paise?: number | null; previous_market?: number | null;
  cost_paise?: number | null; previous_cost?: number | null;
};
export type PriceDraft = { version: number; entries: PriceEntry[] };
type CatalogAuth = Awaited<ReturnType<typeof requireAdmin>>["auth"];

export function businessDay(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export async function requireCatalog() {
  const viewer = await requireAdmin();
  if (!canReadCatalog(viewer.role,viewer.modules)) notFound();
  return viewer;
}

export async function catalogActionAccess() {
  const viewer = await findAdminAccess(await storefrontAuth());
  return viewer.state === "staff" && canReadCatalog(viewer.role,viewer.modules) ? viewer.auth : null;
}

export async function readAdminCatalog(auth: CatalogAuth) {
  const [categories, products, costs] = await Promise.all([
    auth.from("categories").select("*").eq("is_demo", false).order("sort_order").order("name").returns<AdminCategory[]>(),
    auth.from("products").select("*,product_variants(id,sku,label,unit,quantity,is_active,stock,minimum_order,maximum_order),product_images(image_url,sort_order,is_primary,alt_text),taazivo_product_categories(category_id)")
      .eq("is_demo", false).eq("product_variants.is_demo", false).order("name").returns<AdminProduct[]>(),
    auth.from("taazivo_variant_costs").select("variant_id,cost_paise").returns<{ variant_id: string; cost_paise: number }[]>(),
  ]);
  if (categories.error || products.error || costs.error) return null;
  return { categories: categories.data, products: products.data,
    costs: Object.fromEntries(costs.data.map((entry) => [entry.variant_id, entry.cost_paise])) };
}

export async function readDailyPricing(auth: CatalogAuth, date: string) {
  const [catalog, draft, prices, baseline] = await Promise.all([
    readAdminCatalog(auth),
    auth.from("taazivo_price_drafts").select("version,entries").eq("effective_on", date).maybeSingle<PriceDraft>(),
    auth.rpc("taazivo_pricing_context", { p_day: date }),
    auth.from("product_prices").select("product_variant_id,price_paise,previous_price_paise,effective_on,updated_at").lte("effective_on", date).returns<AdminPrice[]>(),
  ]);
  if (!catalog || draft.error || prices.error || baseline.error) return null;
  return { ...catalog, draft: draft.data ?? { version: 0, entries: [] }, prices: (prices.data ?? []) as unknown as AdminPrice[], baseline: baseline.data };
}

export async function readPriceHistory(auth: CatalogAuth, variant: string | undefined, page: number) {
  const size = 50;
  let query = auth.from("price_history").select("product_variant_id,price_paise,effective_on,created_at", { count: "exact" });
  if (variant) query = query.eq("product_variant_id", variant);
  return query.order("effective_on", { ascending: false }).order("product_variant_id")
    .range((page - 1) * size, page * size - 1).returns<AdminPrice[]>();
}
