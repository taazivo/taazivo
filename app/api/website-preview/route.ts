import { NextRequest, NextResponse } from "next/server";
import { cmsActionAccess, readCmsDraft } from "@/lib/cmsData";
import { cmsPage, normalizeCms } from "@/lib/cmsModel";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  const key = request.nextUrl.searchParams.get("key") ?? "";
  const version = request.nextUrl.searchParams.get("v");
  if (!cmsPage(key)) return NextResponse.json({}, { status: 404, headers });
  const access = await cmsActionAccess();
  if (!access) return NextResponse.json({}, { status: 403, headers });
  const [draft, media] = await Promise.all([
    readCmsDraft(access.auth, key), access.auth.from("taazivo_cms_media").select("id,alt_text"),
  ]);
  if (draft.error || media.error) return NextResponse.json({}, { status: 503, headers });
  if (!draft.data) return NextResponse.json({}, { status: 404, headers });
  if (version !== null && String(draft.data.version) !== version) {
    return NextResponse.json({}, { status: 409, headers });
  }
  return NextResponse.json({
    key, document: normalizeCms(draft.data.content), media: Object.fromEntries(media.data.map((entry) => [entry.id, entry.alt_text])),
  }, { headers });
}
