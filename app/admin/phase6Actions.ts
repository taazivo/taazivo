"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readAdminAccess } from "@/lib/adminData";
import { canEditWebsite, canManageFinance, canManageSupport, canModerateReviews, type AdminRole } from "@/lib/adminPermissions";
import { cmsBucket } from "@/lib/cmsData";
import { optimizeCmsImage } from "@/lib/cmsImages";
import { field, type ActionState } from "@/lib/phase6";
import { isStorefrontAsset } from "@/lib/storefrontMedia";
import { parsePaise } from "@/lib/catalogCsv";
import { isCmsId } from "@/lib/cmsModel";

async function staff(allowed: (role: AdminRole,modules:string[]) => boolean) {
  const user = await readAdminAccess();
  return user.state === "staff" && allowed(user.role,user.modules) ? user.auth : null;
}
function failure(error: { code?: string; message: string }, fallback: string): ActionState {
  if (error.code === "22023" || error.code === "42501") return { error: error.message };
  if (error.code === "23505") return { error: "This record or reference already exists." };
  return { error: error.message ? `${fallback} (${error.code || "error"}: ${error.message})` : fallback };
}

export async function recordPayment(order: string, kind: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canManageFinance);
  const amount = parsePaise(field(form, "amount"));
  if (!auth || !isCmsId(order) || !isCmsId(field(form, "request")) || !amount || (kind !== "failed" && !form.has("confirmed"))) {
    return { error: "Verify the transaction and enter the amount before saving." };
  }
  const { error } = await auth.rpc("taazivo_record_payment", {
    p_order: order, p_request: field(form, "request"), p_kind: kind, p_method: kind === "receipt" ? "upi" : field(form, "method"),
    p_amount: amount, p_reference: field(form, "reference") || null, p_note: field(form, "note"),
  });
  if (error) return failure(error, "Payment record could not be saved.");
  revalidatePath("/admin/payments");
  return { message: "Payment record saved." };
}

export async function recordExpense(_: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canManageFinance);
  const amount = parsePaise(field(form, "amount"));
  if (!auth || !amount || !isCmsId(field(form, "request"))) return { error: "Check the date, category and amount." };
  const { error } = await auth.rpc("taazivo_record_expense", {
    p_request: field(form, "request"), p_date: field(form, "date"), p_category: field(form, "category"),
    p_amount: amount, p_description: field(form, "description"), p_reference: field(form, "reference"),
  });
  if (error) return failure(error, "Could not record the expense.");
  revalidatePath("/admin/reports");
  return { message: "Expense recorded." };
}

export async function saveBlog(slug: string | null, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canEditWebsite);
  if (!auth) return { error: "Blog access is required." };
  const image = field(form, "image");
  const uploadedImage = image.startsWith("/api/website-media/") && isCmsId(image.slice(19));
  if (!isStorefrontAsset(image) && !uploadedImage) return { error: "Choose an image from the library." };
  const publishTime = field(form, "publish_at");
  const publishDate = publishTime ? new Date(publishTime + "+05:30") : null;
  if (publishDate && !Number.isFinite(publishDate.getTime())) return { error: "Enter a valid publishing date and time." };
  const split = (key: string) => [...new Set(field(form, key).split(",").map((value) => value.trim()).filter(Boolean))];
  const types = form.getAll("block_type");
  const blocks = form.getAll("block_text").map((value, index) => ({ type: types[index], text: String(value).trim() })).filter((block) => block.text);
  if (!blocks.length) return { error: "Add at least one content block." };
  const { data, error } = await auth.rpc("taazivo_save_blog", {
    p_slug: slug,
    p_post: {
      slug: field(form, "slug"), title: field(form, "title"), category: field(form, "category"), image: field(form, "image"),
      alt: field(form, "alt"), description: field(form, "description"), author: field(form, "author"), tags: split("tags"),
      related: [...new Set(form.getAll("related").map(String))], seo_title: field(form, "seo_title"), seo_description: field(form, "seo_description"),
      featured: form.has("featured"), status: field(form, "status"), publish_at: publishDate?.toISOString() ?? null, blocks,
    },
  });
  if (error) return failure(error, "Could not save the post. Check the required fields and image path.");
  revalidatePath("/blog");
  revalidatePath("/admin/blog");
  if (slug !== data) redirect(`/admin/blog/${data}`);
  return { message: "Post saved." };
}

export async function moderateReview(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canModerateReviews);
  if (!auth || !isCmsId(id)) return { error: "Review access is required." };
  const { error } = await auth.rpc("taazivo_moderate_review", { p_id: id, p_status: field(form, "status"), p_response: field(form, "response") });
  if (error) return failure(error, "Could not save moderation.");
  revalidatePath("/admin/reviews");
  return { message: "Review updated." };
}

export async function addAdminReview(_: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canModerateReviews);
  if (!auth) return { error: "Review access is required." };
  const rating = Number(field(form, "rating"));
  const body = field(form, "body");
  const product = field(form, "product");
  const response = field(form, "response");
  const authorName = field(form, "author_name");
  const authorLocation = field(form, "author_location");
  const authorPhoto = field(form, "author_photo");
  if (!Number.isSafeInteger(rating) || rating < 1 || rating > 5 || body.length < 5 || body.length > 1400 || response.length > 1000 ||
      authorName.length > 80 || authorLocation.length > 80 || authorPhoto.length > 500 ||
      (authorPhoto && !/^(\/|https:\/\/)/.test(authorPhoto))) {
    return { error: "Check rating (1-5), review text (5-1,400 chars), name, city and optional photo URL." };
  }
  const { error } = await auth.rpc("taazivo_save_testimonial", {
    p_source:field(form,"source"),p_consent:form.has("consent"),
    p_product: product || null,
    p_rating: rating,
    p_body: body,
    p_author_name: authorName,
    p_author_location: authorLocation,
    p_author_photo: authorPhoto,
    p_response: response,
    p_publish: form.has("publish"),
  });
  if (error) {
    console.error("addAdminReview failed", { code: error.code, message: error.message });
    return failure(error, "Could not add review.");
  }
  revalidatePath("/admin/reviews");
  revalidatePath("/");
  revalidatePath("/farmers");
  if (product) revalidatePath(`/products/${product}`);
  return { message: form.has("publish") ? "Review added and published." : "Review added as pending." };
}

export async function updateAdminReview(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canModerateReviews);
  if (!auth || !isCmsId(id)) return { error: "Review access is required." };
  const rating = Number(field(form, "rating"));
  const body = field(form, "body");
  const product = field(form, "product");
  const response = field(form, "response");
  const authorName = field(form, "author_name");
  const authorLocation = field(form, "author_location");
  const authorPhoto = field(form, "author_photo");
  const status = field(form, "status") || (form.has("publish") ? "published" : "pending");
  if (!Number.isSafeInteger(rating) || rating < 1 || rating > 5 || body.length < 5 || body.length > 1400 || response.length > 1000 ||
      authorName.length > 80 || authorLocation.length > 80 || authorPhoto.length > 500 ||
      (authorPhoto && !/^(\/|https:\/\/)/.test(authorPhoto))) {
    return { error: "Check rating (1-5), review text (5-1,400 chars), name, city and optional photo." };
  }
  const { error } = await auth.rpc("taazivo_update_admin_review", {
    p_id: id,
    p_product: product || null,
    p_rating: rating,
    p_body: body,
    p_author_name: authorName,
    p_author_location: authorLocation,
    p_author_photo: authorPhoto,
    p_response: response,
    p_status: status,
  });
  if (error) return failure(error, "Could not update review.");
  revalidatePath("/admin/reviews");
  revalidatePath("/");
  revalidatePath("/farmers");
  if (product) revalidatePath(`/products/${product}`);
  return { message: "Review updated." };
}

export async function deleteAdminReview(id: string): Promise<ActionState> {
  const auth = await staff(canModerateReviews);
  if (!auth || !isCmsId(id)) return { error: "Review access is required." };
  const { error } = await auth.rpc("taazivo_delete_admin_review", { p_id: id });
  if (error) return failure(error, "Could not delete review.");
  revalidatePath("/admin/reviews");
  revalidatePath("/");
  revalidatePath("/farmers");
  return { message: "Review deleted." };
}

export async function uploadReviewPhoto(form: FormData): Promise<{ url?: string; error?: string }> {
  const auth = await staff(canModerateReviews);
  if (!auth) return { error: "Review access is required." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 6 * 1024 * 1024) {
    return { error: "Choose an image up to 6 MB." };
  }
  try {
    const optimized = await optimizeCmsImage(await file.arrayBuffer(), file.type);
    const id = randomUUID();
    const object_path = id + ".webp";
    const storage = auth.storage.from(cmsBucket);
    const uploaded = await storage.upload(object_path, optimized.data, { contentType: "image/webp", upsert: false });
    if (uploaded.error) return { error: `Storage could not save the photo (${uploaded.error.message}).` };
    const { error } = await auth.from("taazivo_cms_media").insert({
      id,
      alt_text: (file.name.replace(/\.[^.]+$/, "") || "Customer review photo").slice(0, 120),
      collection: "Reviews",
      object_path,
      file_name: file.name.slice(0, 160),
      bytes: optimized.data.length,
      width: optimized.info.width,
      height: optimized.info.height,
    });
    if (error) {
      await storage.remove([object_path]);
      return { error: `Media record could not be saved (${error.message}).` };
    }
    revalidatePath("/admin/website/media");
    revalidatePath("/admin/reviews");
    return { url: `/api/website-media/${id}` };
  } catch {
    return { error: "Use a valid PNG, JPG, or WebP image." };
  }
}

export async function updateTicket(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await staff(canManageSupport);
  if (!auth || !isCmsId(id)) return { error: "Support access is required." };
  const { error } = await auth.rpc("taazivo_update_ticket", {
    p_ticket: id, p_status: field(form, "status"), p_agent: field(form, "assignee") || null, p_resolution: field(form, "resolution"),
  });
  if (error) return failure(error, "Could not update the ticket.");
  revalidatePath("/admin/support");
  revalidatePath(`/account/support/${id}`);
  return { message: "Ticket updated." };
}

export async function readNotification(form: FormData) {
  const auth = await staff(() => true);
  if (!auth) return;
  const { error } = await auth.rpc("taazivo_read_notification", { p_key: field(form, "key") || null });
  if (error) throw new Error("Could not mark notifications read.");
  revalidatePath("/admin", "layout");
}
