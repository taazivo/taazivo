import { NextRequest, NextResponse } from "next/server";
import { validPin } from "@/lib/orderModel";

type AddressPart = { long_name: string; short_name: string; types: string[] };
type GeocodingResult = { address_components: AddressPart[] };

export async function POST(request: NextRequest) {
  const key = process.env.TAAZIVO_GOOGLE_GEOCODING_KEY;
  if (!key) return NextResponse.json({ error: "Automatic PIN lookup is unavailable." }, { status: 503 });
  const coordinates = await request.json().catch(() => null);
  const { latitude, longitude } = coordinates ?? {};
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
  }

  try {
    const params = new URLSearchParams({ key, latlng: `${latitude.toFixed(4)},${longitude.toFixed(4)}`, language: "en" });
    const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`, {
      cache: "no-store", signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) throw new Error("Geocoding unavailable");
    const { status, results } = await response.json() as { status: string; results?: GeocodingResult[] };
    if (status !== "OK" && status !== "ZERO_RESULTS") throw new Error("Geocoding unavailable");
    for (const { address_components: parts } of results ?? []) {
      if (!parts.some((part) => part.types.includes("country") && part.short_name === "IN")) continue;
      const pin = parts.find((part) => part.types.includes("postal_code"))?.long_name;
      if (!pin || !validPin(pin)) continue;
      const locality = parts.find((part) => part.types.includes("sublocality_level_1"))?.long_name
        ?? parts.find((part) => part.types.includes("neighborhood"))?.long_name;
      return NextResponse.json({ pin, locality }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "No PIN code found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Automatic PIN lookup is unavailable." }, { status: 503 });
  }
}
