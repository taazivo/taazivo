"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { BulkList, SelectRow } from "../../BulkDelete";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Plus, Star, Trash2, Upload, X } from "lucide-react";
import { addAdminReview, deleteAdminReview, updateAdminReview, uploadReviewPhoto } from "../../phase6Actions";
import { bundledPickerImages, MediaPicker, type PickerImage } from "../../MediaPicker";

export type AdminReviewItem = {
  id: string;
  rating: number;
  body: string;
  response: string;
  created_at: string;
  date_label: string;
  product_slug: string | null;
  status: string;
  author_name: string;
  author_location: string;
  author_photo: string;
};

const statusLabel: Record<string, string> = {
  published: "Published",
  pending: "Pending",
  hidden: "Hidden",
};

export function ReviewsWorkspace({
  reviews,
  products,
  mediaImages,
  initialStatus,
  initialSearch,initialRating,initialTarget,
}: {
  reviews: AdminReviewItem[];
  products: { slug: string; name: string }[];
  mediaImages: PickerImage[];
  initialStatus: string;
  initialSearch: string;initialRating?:string;initialTarget?:string;
}) {
  const [editing, setEditing] = useState<AdminReviewItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [preview,setPreview]=useState({name:"",city:"",text:"",rating:"5"});
  const [photo, setPhoto] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [pendingDelete, startDelete] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const isModalOpen = creating || Boolean(editing);
  const allPickerImages = [...mediaImages, ...bundledPickerImages];

  const [addState, addAction, addPending] = useActionState(addAdminReview, {});
  const boundUpdate = editing ? updateAdminReview.bind(null, editing.id) : addAdminReview;
  const [editState, editAction, editPending] = useActionState(boundUpdate, {});

  useEffect(() => {
    if (isModalOpen && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }, [isModalOpen]);

  useEffect(() => {
    if (creating && addState.message) {
      dialog.current?.close();
      setCreating(false);
      router.refresh();
    }
  }, [addState, router]);

  useEffect(() => {
    if (editing && editState.message) {
      dialog.current?.close();
      setEditing(null);
      router.refresh();
    }
  }, [editState, router]);

  function openNew() {
    setEditing(null);
    setPreview({name:"",city:"",text:"",rating:"5"});
    setPhoto("");
    setUploadError("");
    setCreating(true);
  }

  function openEdit(review: AdminReviewItem) {
    setCreating(false);
    setPreview({name:review.author_name,city:review.author_location,text:review.body,rating:String(review.rating)});
    setPhoto(review.author_photo || "");
    setUploadError("");
    setEditing(review);
  }

  function closeModal() {
    dialog.current?.close();
    setCreating(false);
    setEditing(null);
    setUploadError("");
  }

  async function handleFileUpload(file?: File) {
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await uploadReviewPhoto(form);
      if (res.error) setUploadError(res.error);
      else if (res.url) setPhoto(res.url);
    } catch {
      setUploadError("Photo upload failed. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const ask = useAdminConfirm();
  async function handleDelete(review: AdminReviewItem) {
    if (!await ask({ title: `Delete review by ${review.author_name || "this customer"}?`, action: "Delete", destructive: true })) return;
    setDeleteError("");
    setDeletingId(review.id);
    startDelete(async () => {
      try {
        const res = await deleteAdminReview(review.id);
        if (res.error) setDeleteError(res.error);
        else router.refresh();
      } catch {
        setDeleteError("Could not delete review.");
      } finally {
        setDeletingId(null);
      }
    });
  }

  const activeState = editing ? editState : addState;
  const activePending = editing ? editPending : addPending;

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Reviews</h1>
          <p>Manage customer reviews and control what appears on the website.</p>
        </div>
        <button type="button" className="admin-primary" onClick={openNew} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <Plus size={16} aria-hidden /> Add review
        </button>
      </div>

      <nav className="ops-tabs">{Object.entries({all:"All reviews",...statusLabel}).map(([k,v])=><Link key={k} href={`?status=${k}`} aria-current={initialStatus===k?"page":undefined}>{v}</Link>)}</nav>
      <form className="admin-card ops-filter" style={{ marginBottom: "14px" }} method="get" action="/admin/reviews" key={`${initialStatus}:${initialSearch}`}>
        <label style={{ flex: "1 1 240px" }}>
          <span className="admin-visually-hidden">Search reviews</span>
          <input name="q" type="search" defaultValue={initialSearch} placeholder="Search by name or keyword…" maxLength={80} />
        </label>
        <input type="hidden" name="status" value={initialStatus}/>
        <select name="rating" aria-label="Rating" defaultValue={initialRating}><option value="">All ratings</option>{[5,4,3,2,1].map(r=><option key={r} value={r}>{r} / 5</option>)}</select>
        <select name="target" aria-label="Review target" defaultValue={initialTarget}><option value="">All targets</option><option value="store">Storefront</option><option value="product">Product</option></select>
        <button className="admin-secondary">Apply filter</button>
      </form>

      {deleteError && <p role="alert" className="admin-error" style={{ marginBottom: "12px" }}>{deleteError}</p>}

      <BulkList kind="review" ids={reviews.map(r=>r.id)} key={JSON.stringify([initialStatus,initialSearch,initialTarget,initialRating])}>
      <section className="admin-card admin-table-panel">
        {!reviews.length ? (
          <p className="admin-table-empty">No reviews match this view. Click <strong>+ Add review</strong> to add your first customer review.</p>
        ) : (
          <div className="catalog-admin-scroll">
            <table className="catalog-admin-table">
              <thead>
                <tr>
                  <th aria-label="Selection" /><th>Customer</th>
                  <th>Rating</th>
                  <th>Review</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((review) => {
                  const initials = (review.author_name || "T").slice(0, 1).toUpperCase();
                  return (
                    <tr key={review.id}>
                      <td><SelectRow id={review.id} name={"review by "+(review.author_name||"customer")}/></td>
                      <td>
                        <div className="admin-team-employee">
                          {review.author_photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={review.author_photo} alt={review.author_name || "Customer"} width={36} height={36} style={{ borderRadius: "50%", objectFit: "cover", flex: "none" }} />
                          ) : (
                            <span className="admin-team-avatar" aria-hidden="true">{initials}</span>
                          )}
                          <div>
                            <strong>{review.author_name || "Taazivo Customer"}</strong>
                            {review.author_location && (
                              <small style={{ display: "flex", alignItems: "center", gap: "3px", color: "var(--admin-muted)" }}>
                                <MapPin size={12} aria-hidden /> {review.author_location}
                              </small>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span aria-label={`${review.rating} out of 5`} style={{ display: "inline-flex", gap: "2px", color: "#d97706", whiteSpace: "nowrap" }}>
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star key={i} size={14} fill={i < review.rating ? "currentColor" : "none"} />
                          ))}
                        </span>
                      </td>
                      <td style={{ maxWidth: "420px" }}>
                        <p style={{ margin: 0 }}>{review.body}</p>
                        {review.product_slug && <small style={{ color: "var(--admin-muted)" }}>Product: {review.product_slug}</small>}
                      </td>
                      <td>
                        <span className="admin-status-pill" data-active={review.status === "published"}>
                          {statusLabel[review.status] ?? review.status}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{review.date_label}</td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button type="button" className="admin-icon-button" aria-label="Edit review" onClick={() => openEdit(review)}>
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="admin-icon-button"
                            aria-label="Delete review"
                            disabled={pendingDelete && deletingId === review.id}
                            onClick={() => handleDelete(review)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="admin-table-footer">
          <small>Showing {reviews.length} {reviews.length === 1 ? "review" : "reviews"}</small>
        </div>
      </section></BulkList>

      {isModalOpen && (
        <dialog
          ref={dialog}
          className="admin-media-dialog ops-review"
          aria-labelledby="review-modal-title"
          onClose={(event) => {
            if (event.target === dialog.current) closeModal();
          }}
        >
          <div className="admin-media-heading">
            <h2 id="review-modal-title">{editing ? "Edit customer review" : "Add customer review"}</h2>
            <button type="button" className="admin-icon-button" aria-label="Close" onClick={closeModal}>
              <X size={20} />
            </button>
          </div>
          <form onChange={e=>{
            const data=new FormData(e.currentTarget);
            setPreview({name:String(data.get("author_name")??""),city:String(data.get("author_location")??""),text:String(data.get("body")??""),rating:String(data.get("rating")??"5")});
          }} key={editing?.id ?? "new"} action={editing ? editAction : addAction} className="admin-form" style={{ marginTop: "12px" }}>
            <input type="hidden" name="author_photo" value={photo} />
            <div className="catalog-admin-fields admin-product-fields">
              <label>
                Customer name
                <input name="author_name" defaultValue={editing?.author_name ?? ""} maxLength={80} required placeholder="e.g. Priya Sharma" />
              </label>
              <label>
                City / Area
                <input name="author_location" defaultValue={editing?.author_location ?? ""} maxLength={80} placeholder="e.g. Jaipur" />
              </label>
              <label>
                Target
                <select name="product" defaultValue={editing?.product_slug ?? ""}>
                  <option value="">Overall store experience (Home &amp; Farmers)</option>
                  {products.map((item) => (
                    <option key={item.slug} value={item.slug}>{item.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Rating
                <select name="rating" defaultValue={String(editing?.rating ?? 5)}>
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>{r} out of 5</option>
                  ))}
                </select>
              </label>
            </div>

            <aside className="admin-card ops-review-side">
              <strong style={{ display: "block", fontSize: "0.9rem", marginBottom: "6px" }}>Customer photo (optional)</strong>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                {photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="Selected customer" width={46} height={46} style={{ borderRadius: "50%", objectFit: "cover", border: "1px solid var(--admin-border)" }} />
                )}
                <label className="admin-secondary" style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", width: "auto" }}>
                  <Upload size={16} aria-hidden />
                  <span>{uploading ? "Uploading…" : "Upload photo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploading}
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      void handleFileUpload(f);
                    }}
                  />
                </label>
                <MediaPicker
                  images={allPickerImages}
                  label="Select from media"
                  disabled={uploading}
                  onSelect={(img) => {
                    setPhoto(img.src);
                    setUploadError("");
                  }}
                />
                {photo && (
                  <button type="button" className="admin-secondary" onClick={() => setPhoto("")}>
                    Remove
                  </button>
                )}
              </div>
              {uploadError && <p role="alert" className="admin-error" style={{ marginTop: "6px" }}>{uploadError}</p>}
              <h3>Storefront preview</h3>
              <p><b>{preview.name||"Customer name"}</b><br/>{preview.city}</p>
              <p>{preview.rating} / 5</p>
              <p>{preview.text||"Feedback appears here as you type."}</p>
            </aside>

            <label>
              Customer review
              <textarea name="body" defaultValue={editing?.body ?? ""} minLength={5} maxLength={1400} required rows={3} placeholder="Write the customer’s review…" />
            </label>
            <label>
              Public reply (optional)
              <textarea name="response" defaultValue={editing?.response ?? ""} maxLength={1000} rows={2} />
            </label>
            {!editing&&<><label>Source<input required name="source" minLength={2} maxLength={300} placeholder="Where the customer provided this feedback"/></label>
              <label className="phase-check"><input type="checkbox" name="consent" required/>Customer permission recorded for review and photo</label></>}
            {editing ? (
              <label>
                Status
                <select name="status" defaultValue={editing.status}>
                  <option value="published">Published</option>
                  <option value="pending">Pending</option>
                  <option value="hidden">Hidden</option>
                </select>
              </label>
            ) : (
              <label className="phase-check">
                <input type="checkbox" name="publish" />
                Publish after review
              </label>
            )}

            {activeState.error && <p role="alert" className="admin-error">{activeState.error}</p>}
            <div className="admin-confirmation-actions">
              <button type="button" className="admin-secondary" onClick={closeModal}>Cancel</button>
              <button className="admin-primary" disabled={activePending || uploading}>
                {activePending ? "Saving…" : editing ? "Save changes" : "Save review"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
