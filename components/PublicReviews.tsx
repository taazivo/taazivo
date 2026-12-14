"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { ResponsiveCarousel } from "./ResponsiveCarousel";
import { Phase6Form } from "./Phase6Form";
import { reportReview } from "@/app/phase6Actions";
import type { ReviewSummary } from "@/lib/phase6";

export function PublicReviews({ product, variant = "home" }: { product?: string; variant?: "home" | "farm" | "product" }) {
  const [reviews, setReviews] = useState<ReviewSummary | "error" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/reviews${product ? `?product=${encodeURIComponent(product)}` : ""}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Reviews unavailable")))
      .then(setReviews).catch(() => { if (!controller.signal.aborted) setReviews("error"); });
    return () => controller.abort();
  }, [product]);
  if (reviews === null) return <p role="status">Loading reviews…</p>;
  if (reviews === "error") return <p role="status">Reviews are temporarily unavailable.</p>;
  if (!reviews.count) return <div className="product-panel product-review-empty"><strong>No verified reviews yet</strong> <Link href="/account/orders">Review a delivered order</Link></div>;
  const track = variant === "farm" ? "farm-card-grid farm-three" : "home-reviews";
  return <>
    <p><strong>{reviews.average}/5</strong> from {reviews.count} verified {reviews.count === 1 ? "review" : "reviews"}</p>
    <ResponsiveCarousel label="Customer reviews" trackClassName={track} perView={1}>
      {reviews.items.map((review) => <article key={review.id} className={variant === "farm" ? "farm-review" : undefined}>
        <span className="home-stars" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: review.rating }, (_, index) => <Star key={index} fill="currentColor" />)}</span>
        <blockquote>“{review.body}”</blockquote>
        <p style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {review.author_photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={review.author_photo} alt={review.author_name || "Customer"} width={38} height={38} style={{ borderRadius: "50%", objectFit: "cover" }} />
          )}
          <span>
            <strong>{review.author_name || "Verified purchase"}</strong>
            {review.author_location && <><br /><small>{review.author_location}</small></>}
          </span>
        </p>
        {review.response && <p><strong>Taazivo replied</strong><br />{review.response}</p>}
        <details><summary>Report review</summary>
          <Phase6Form action={reportReview.bind(null, review.id)} className="phase-fields" label="Send report">
            <label>Reason<textarea name="reason" required minLength={5} maxLength={500} rows={2} /></label>
          </Phase6Form>
        </details>
      </article>)}
    </ResponsiveCarousel>
  </>;
}
