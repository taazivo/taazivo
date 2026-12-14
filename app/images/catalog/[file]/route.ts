import { catalogActionAccess } from "@/lib/catalogAdmin";
import { catalogImageBucket } from "@/lib/catalogImages";
import { publicCmsClient } from "@/lib/cmsData";
import { isCmsId } from "@/lib/cmsModel";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const privateHeaders = { "Cache-Control": "private, no-store" };
  if (!file.endsWith(".webp") || !isCmsId(file.slice(0, -5))) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }
  const publicFile = await publicCmsClient()?.storage.from(catalogImageBucket).download(file);
  if (publicFile?.data) return new Response(publicFile.data, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=60" },
  });
  const staff = await catalogActionAccess();
  const staffFile = await staff?.storage.from(catalogImageBucket).download(file);
  if (!staffFile?.data) return new Response(null, { status: 404, headers: privateHeaders });
  return new Response(staffFile.data, {
    headers: { ...privateHeaders, "Content-Type": "image/webp" },
  });
}
