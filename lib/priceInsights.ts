import { gramsInUnit, hasPriceDropToday, hasPriceRiseToday, priceChange, priceSeries, type PriceHistoryRow, type StorefrontProduct } from "./storefrontCatalog";

export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const groups = [
  { name: "Vegetables", matches: (item: StorefrontProduct) => item.categorySlug === "vegetables" },
  { name: "Fruits", matches: (item: StorefrontProduct) => item.categorySlug === "fruits" },
  { name: "Leafy Greens", matches: (item: StorefrontProduct) => item.categorySlug === "leafy-greens" },
  { name: "Root Vegetables", matches: (item: StorefrontProduct) => item.subcategory === "Root Vegetables" },
];
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const weekday = (date: string) => (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7;

export function priceInsights(items: StorefrontProduct[], rows: PriceHistoryRow[]) {
  const recorded = items.map((item) => ({ item, ...priceSeries(item, rows, 7) })).filter((entry) => entry.points.length >= 2);
  const observations = recorded.map(({ item, points }) => {
    const average = mean(points.map((point) => point.price))!;
    const previous = points[0].price;
    const last = points.at(-1)!.price;
    const movement = previous ? Math.round((last - previous) / previous * 100) : 0;
    return { item, movement, savings: points.map((point) => ({
      weekday: weekday(point.date), percent: average ? (average - point.price) / average * 100 : 0,
    })) };
  });
  const averageSavings = (list: typeof observations) => weekdays.map((_, index) =>
    mean(list.flatMap((entry) => entry.savings.filter((point) => point.weekday === index).map((point) => point.percent))));
  const savings = averageSavings(observations);
  const bestIndex = savings.reduce<number>((best, current, index) => (current ?? 0) > (savings[best] ?? 0) ? index : best, 0);
  const stable = items.filter((item) => {
    const { points } = priceSeries(item, rows, 30);
    if (points.length < 2) return false;
    const prices = points.map((point) => point.price);
    const average = mean(prices)!;
    return average > 0 && prices.every((price) => Math.abs(price - average) / average <= .05);
  });

  return {
    bestDay: (savings[bestIndex] ?? 0) > 0 ? weekdays[bestIndex] : null,
    savings, stable,
    groups: groups.map(({ name, matches }) => {
      const list = observations.filter(({ item }) => matches(item));
      return { name, movement: mean(list.map((entry) => entry.movement)), days: averageSavings(list) };
    }),
  };
}

export function currentMoves(items: StorefrontProduct[]) {
  const available = items.filter((item) => item.inStock);
  const drops = available.filter((item) => hasPriceDropToday(item)).sort((a, b) => priceChange(a) - priceChange(b));
  const rises = available.filter((item) => hasPriceRiseToday(item)).sort((a, b) => priceChange(b) - priceChange(a));
  // Compare like-for-like kilo prices when choosing the lowest-priced buy.
  const byKilo = available.filter((item) => gramsInUnit(item.unit) === 1000).sort((a,b) => a.price - b.price);
  return { drops, rises, bestBuy: byKilo.find((item) => hasPriceDropToday(item)) ?? byKilo[0] };
}
