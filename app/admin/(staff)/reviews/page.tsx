import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canModerateReviews } from "@/lib/adminPermissions";
import { ReviewsWorkspace, type AdminReviewItem } from "./ReviewsWorkspace";

const reviewDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export const metadata = { title: "Reviews" };

export default async function ReviewAdmin({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string;rating?:string;target?:string }>;
}) {
  const { auth, role, modules } = await requireAdmin();
  if (!canModerateReviews(role,modules)) notFound();
  const params = await searchParams;
  const status = params.status || "all";
  const search = (params.q ?? "").trim().slice(0, 80);

  let query = auth
    .from("taazivo_reviews")
    .select("id,rating,body,response,created_at,product_slug,status,author_name,author_location,author_photo")
    .order("created_at", { ascending: false })
    .limit(150);
  if (["pending", "published", "hidden"].includes(status)) {
    query = query.eq("status", status);
  }
  if(params.rating&&/^[1-5]$/.test(params.rating))query=query.eq("rating",Number(params.rating));
  if(params.target==="store")query=query.is("product_slug",null);
  if(params.target==="product")query=query.not("product_slug","is",null);
  if (search) {
    const pattern = `%${search.replace(/[\\%_*]/g, "\\$&")}%`;
    query = query.or(`author_name.ilike.${pattern},author_location.ilike.${pattern},body.ilike.${pattern}`);
  }

  const [result, products, media] = await Promise.all([
    query,
    auth.from("products").select("slug,name").eq("is_demo", false).order("name").limit(200),
    auth.from("taazivo_cms_media").select("id,alt_text,file_name,collection").eq("archived", false).order("created_at", { ascending: false }).limit(100),
  ]);

  if (result.error) {
    return <p role="alert" className="admin-error">Could not load reviews.</p>;
  }

  const rows: AdminReviewItem[] = (result.data ?? []).map((row) => ({
    id: row.id,
    rating: row.rating,
    body: row.body,
    response: row.response ?? "",
    created_at: row.created_at,
    date_label: reviewDate.format(new Date(row.created_at)),
    product_slug: row.product_slug,
    status: row.status,
    author_name: row.author_name ?? "",
    author_location: row.author_location ?? "",
    author_photo: row.author_photo ?? "",
  }));

  const mediaImages = (media.data ?? []).map((entry) => ({
    value: `/api/website-media/${entry.id}`,
    src: `/api/website-media/${entry.id}`,
    title: entry.alt_text || entry.file_name || "Customer photo",
    collection: entry.collection || "Uploads",
  }));

  return (
    <ReviewsWorkspace
      reviews={rows}
      products={products.data ?? []}
      mediaImages={mediaImages}
      initialStatus={status} initialRating={params.rating} initialTarget={params.target}
      initialSearch={search}
    />
  );
}
