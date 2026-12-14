"use client";

import { useState } from "react";
import { StorefrontPreview, type StorefrontPreviewDevice } from "./StorefrontPreview";

export function BlogPreview({ slug, updatedAt }: { slug?: string; updatedAt?: string }) {
  const [device, setDevice] = useState<StorefrontPreviewDevice>("Desktop");
  return <section className="admin-card admin-theme-preview admin-blog-preview">
    <h2>Storefront preview</h2>
    {slug ? <>
      <p>Save changes to refresh the preview.</p>
      <div className="admin-theme-actions">
        {(["Desktop", "Mobile"] as const).map((size) => <button type="button" key={size} className="admin-secondary"
          aria-pressed={device === size} onClick={() => setDevice(size)}>{size}</button>)}
      </div>
      <StorefrontPreview src={`/blog/${encodeURIComponent(slug)}/preview${updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : ""}`}
        device={device} title="Saved article preview" />
    </> : <p>Save the article to open its storefront preview.</p>}
  </section>;
}
