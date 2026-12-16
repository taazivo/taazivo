import { NextResponse } from "next/server";
import { readPublicCatalog, readPublicCategories } from "@/lib/publicCatalogData";

export const dynamic = "force-dynamic";

// Price reads use the tagged server cache so admin revalidation reaches the next
// request without a second stale copy in a browser or CDN.
const priceResponse = { headers: { "Cache-Control": "no-store" } };
const categoryCache = { headers: { "Cache-Control": "public, max-age=15, s-maxage=20, stale-while-revalidate=40" } };

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    if (query.get("categories") === "1") return NextResponse.json({ categories: await readPublicCategories() }, categoryCache);
    const product = query.get("historyProduct");
    if (product !== null && (product.length > 120 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(product))) {
      return NextResponse.json({ error: "Invalid product." }, { status: 400 });
    }
    return NextResponse.json(await readPublicCatalog(query.get("history") === "90", product ?? undefined), priceResponse);
  } catch {
    return NextResponse.json(
      { error: "Unable to load catalog." },
      { status: 503 },
    );
  }
}
