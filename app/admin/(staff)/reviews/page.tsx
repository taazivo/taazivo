import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canModerateReviews } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import type { Review } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import { addAdminReview, moderateReview } from "../../phase6Actions";

type Moderation = Review & { product_slug: string | null; status: string; reports: { reason: string; created_at: string }[] };
export const metadata = { title: "Moderate reviews" };
export default async function ReviewAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canModerateReviews(role)) notFound();
  const status = (await searchParams).status || "pending";
  let query = auth.from("taazivo_reviews").select(`id,rating,body,response,created_at,product_slug,status,author_name,author_location,author_photo,reports:taazivo_review_reports${status === "reported" ? "!inner" : ""}(reason,created_at)`)
    .order("created_at", { ascending: false }).limit(150);
  if (["pending", "published", "hidden"].includes(status)) query = query.eq("status", status);
  const [result, products] = await Promise.all([
    query.returns<Moderation[]>(),
    auth.from("products").select("slug,name").eq("is_demo", false).order("name").limit(200),
  ]);
  return <>
    <div className="admin-page-heading"><div><h1>Reviews</h1><p>Moderate verified purchases, add customer testimonials and respond to shoppers.</p></div></div>
    <section className="admin-card" style={{ marginBottom: "1rem" }}>
      <details>
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>Add customer review</summary>
        <div style={{ marginTop: "0.85rem" }}><Phase6Form action={addAdminReview} label="Save review" className="phase-fields">
          <label>Target<select name="product" defaultValue="">
            <option value="">Overall store experience (Home &amp; Farmers pages)</option>
            {(products.data ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select></label>
          <label>Rating<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} out of 5</option>)}</select></label>
          <label>Customer name<input name="author_name" maxLength={80} placeholder="e.g. Priya Sharma" /></label>
          <label>City / Area<input name="author_location" maxLength={80} placeholder="e.g. Jaipur" /></label>
          <label>Customer photo URL (optional)<input name="author_photo" maxLength={500} placeholder="https://… or /images/…" /></label>
          <label>Customer review<textarea name="body" minLength={5} maxLength={1400} required rows={3} placeholder="Write the customer’s review…" /></label>
          <label>Public reply (optional)<textarea name="response" maxLength={1000} rows={2} /></label>
          <label className="phase-check"><input type="checkbox" name="publish" defaultChecked />Publish immediately on the website</label>
        </Phase6Form></div>
      </details>
    </section>
    <form className="admin-card phase-filter"><label>Show<select name="status" defaultValue={status}>
      <option value="pending">Pending</option><option value="reported">Reported</option><option value="published">Published</option>
      <option value="hidden">Hidden</option><option value="all">All reviews</option>
    </select></label><button>Apply filter</button></form>
    {result.error ? <p role="alert">Could not load reviews.</p> : <div className="phase-records">
      {!result.data.length && <p>No reviews in this view.</p>}
      {result.data.map((review) => <article className="admin-card" key={review.id}><h2>{review.product_slug ?? "Store experience"} · {review.rating}/5</h2>
        <p>{review.status} · {indiaDateTime(review.created_at)} IST{review.author_name ? ` · ${review.author_name}` : ""}{review.author_location ? ` (${review.author_location})` : ""}</p><blockquote>{review.body}</blockquote>
        {review.reports.length > 0 && <details><summary>{review.reports.length} abuse {review.reports.length === 1 ? "report" : "reports"}</summary>
          <ul>{review.reports.map(({ reason, created_at }, index) => <li key={index}>{reason} · {indiaDateTime(created_at)}</li>)}</ul></details>}
        <Phase6Form action={moderateReview.bind(null, review.id)} label="Save moderation" className="phase-fields">
          <label>Status<select name="status" defaultValue={review.status}><option value="pending">Pending</option><option value="published">Publish</option><option value="hidden">Hide</option></select></label>
          <label>Public reply<textarea name="response" rows={3} maxLength={1000} defaultValue={review.response} /></label>
        </Phase6Form>
      </article>)}
    </div>}
  </>;
}
