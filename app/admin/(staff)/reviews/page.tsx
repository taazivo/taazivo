import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canModerateReviews } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import type { Review } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import { moderateReview } from "../../phase6Actions";

type Moderation = Review & { product_slug: string | null; status: string; reports: { reason: string; created_at: string }[] };
export const metadata = { title: "Moderate reviews" };
export default async function ReviewAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canModerateReviews(role)) notFound();
  const status = (await searchParams).status || "pending";
  let query = auth.from("taazivo_reviews").select(`id,rating,body,response,created_at,product_slug,status,reports:taazivo_review_reports${status === "reported" ? "!inner" : ""}(reason,created_at)`)
    .order("created_at", { ascending: false }).limit(150);
  if (["pending", "published", "hidden"].includes(status)) query = query.eq("status", status);
  const result = await query.returns<Moderation[]>();
  return <>
    <div className="admin-page-heading"><div><h1>Reviews</h1><p>Moderate verified purchases and respond to shoppers.</p></div></div>
    <form className="admin-card phase-filter"><label>Show<select name="status" defaultValue={status}>
      <option value="pending">Pending</option><option value="reported">Reported</option><option value="published">Published</option>
      <option value="hidden">Hidden</option><option value="all">All reviews</option>
    </select></label><button>Apply filter</button></form>
    {result.error ? <p role="alert">Could not load reviews.</p> : <div className="phase-records">
      {!result.data.length && <p>No reviews in this view.</p>}
      {result.data.map((review) => <article className="admin-card" key={review.id}><h2>{review.product_slug ?? "Store experience"} · {review.rating}/5</h2>
        <p>{review.status} · {indiaDateTime(review.created_at)} IST</p><blockquote>{review.body}</blockquote>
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
