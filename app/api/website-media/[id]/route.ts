import { cmsActionAccess, cmsBucket, publicCmsClient } from "@/lib/cmsData";
import { isCmsId } from "@/lib/cmsModel";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isCmsId(id)) return new Response(null, { status: 404 });

  const client = publicCmsClient();
  let file = await client?.storage.from(cmsBucket).download(id + ".webp");
  let isPublic = Boolean(file?.data);
  if (!file?.data) {
    const access = await cmsActionAccess();
    if (!access) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    file = await access.auth.storage.from(cmsBucket).download(id + ".webp");
    isPublic = false;
  }
  if (!file?.data) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return new Response(file.data, { headers: {
    "Content-Type": "image/webp",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": isPublic ? "public, max-age=60" : "private, no-store",
  } });
}
