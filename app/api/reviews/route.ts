import { NextResponse } from "next/server";
import { publicCmsClient } from "@/lib/cmsData";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const product = new URL(request.url).searchParams.get("product");
  if (product !== null && !/^[a-z0-9-]{1,120}$/.test(product)) return NextResponse.json({ error: "Invalid product" }, { status: 400 });
  const client = publicCmsClient();
  const result = await client?.rpc("taazivo_public_reviews", { p_product: product }).abortSignal(AbortSignal.timeout(8000));
  if (!result || result.error) return NextResponse.json({ error: "Reviews unavailable" }, { status: 503 });
  return NextResponse.json(result.data, { headers: { "Cache-Control": "no-store" } });
}
