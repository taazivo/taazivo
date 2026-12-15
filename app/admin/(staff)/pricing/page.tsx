
import { businessDay, readDailyPricing, requireCatalog, type AdminPrice } from "@/lib/catalogAdmin";
import { DailyPricing, type PricingRow } from "../../DailyPricing";

export const metadata = { title: "Daily Pricing" };
export default async function PricingPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const today = businessDay();
  const last = businessDay(new Date(Date.now() + 365 * 86_400_000));
  const requested = (await searchParams).date;
  const date = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested >= today && requested <= last &&
    !Number.isNaN(Date.parse(requested)) && new Date(requested).toISOString().slice(0, 10) === requested ? requested : today;
  const { auth } = await requireCatalog();
  const [data, market] = await Promise.all([
    readDailyPricing(auth, date),
    date === today ? auth.from("product_variants").select("id,market_price_paise").eq("is_demo",false) : null,
  ]);
  const marketPrices = new Map<string,number|null>((market?.data ?? []).map(pack=>[pack.id,pack.market_price_paise]));
  const rows: PricingRow[] = [];
  if (data) {
    const latest = new Map<string, AdminPrice>();
    const previous = new Map<string, AdminPrice>();
    for (const entry of [...data.baseline, ...data.prices]) {
      if ((latest.get(entry.product_variant_id)?.effective_on ?? "") <= entry.effective_on) latest.set(entry.product_variant_id, entry);
      if (entry.effective_on < date && (previous.get(entry.product_variant_id)?.effective_on ?? "") <= entry.effective_on) previous.set(entry.product_variant_id, entry);
    }
    const categoryNames = new Map(data.categories.map(({ id, name }) => [id, name]));
    const activeCategories = new Set(data.categories.filter(({ is_active }) => is_active).map(({ id }) => id));
    for (const product of data.products) {
      const image = [...product.product_images].sort((a,b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)[0]?.image_url;
      for (const pack of product.product_variants) {
        const current = latest.get(pack.id);
        rows.push({
          id: pack.id, sku: pack.sku, name: product.display_name || product.name, label: pack.label, image, category: categoryNames.get(product.category_id) ?? "",
          available: activeCategories.has(product.category_id) && product.is_active && pack.is_active && (pack.stock === null || pack.stock >= pack.minimum_order),
          market: marketPrices.get(pack.id),
          previous: previous.get(pack.id)?.price_paise ?? undefined,
          current: current?.price_paise, updated: current?.updated_at ?? current?.created_at, cost: data.costs[pack.id],
          published: current?.effective_on === date,
        });
      }
    }
  }
  return <>
    {data ? <DailyPricing key={date} rows={rows} date={date} today={today} last={last} draft={data.draft} /> :
      <p role="alert" className="admin-error">Pricing data could not be loaded.</p>}
  </>;
}
