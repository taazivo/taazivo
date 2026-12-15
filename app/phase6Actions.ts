"use server";

import { revalidatePath } from "next/cache";
import { storefrontAuth } from "@/lib/storefrontAuth";
import { field, type ActionState } from "@/lib/phase6";
import { isCmsId } from "@/lib/cmsModel";

export async function openTicket(_: ActionState, form: FormData): Promise<ActionState> {
  const auth = await storefrontAuth();
  if (!auth) return { error: "Support is temporarily unavailable." };
  const { data: { user } } = await auth.auth.getUser();
  const order = field(form, "order");
  const request = field(form, "request");
  const category = field(form, "category") || "general";
  if (!isCmsId(request) || (order && !isCmsId(order))) return { error: "Check the selected order and try again." };
  const waitlist=field(form,"waitlist");
  const body=/^Join the delivery waitlist \(PIN [1-9][0-9]{5}\)$/.test(waitlist) ? waitlist+": "+field(form,"message") : field(form,"message");
  const { data, error } = await auth.rpc("taazivo_open_ticket", {
    p_request: request, p_order: order || null, p_category: category,
    p_name: field(form, "name") || (user ? "Taazivo customer" : ""), p_email: field(form, "email"),
    p_phone: field(form, "phone"), p_body: body,
  });
  if (error) return { error: error.code === "22023" ? error.message : "Could not submit your message. Check the details and try again." };
  revalidatePath("/account/support");
  return { id: data, message: "Your support ticket has been created." };
}

export async function replyToTicket(ticket: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await storefrontAuth();
  if (!auth || !isCmsId(ticket) || !isCmsId(field(form, "request"))) return { error: "Could not send the message." };
  const { error } = await auth.rpc("taazivo_support_reply", {
    p_ticket: ticket, p_request: field(form, "request"), p_body: field(form, "message"), p_internal: form.has("internal"),
  });
  if (error) return { error: error.code === "22023" ? error.message : "Could not send the message. Check that this ticket is open." };
  revalidatePath(`/account/support/${ticket}`);
  revalidatePath(`/admin/support/${ticket}`);
  return { message: form.has("internal") ? "Internal note saved." : "Reply saved." };
}

export async function submitReview(order: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await storefrontAuth();
  if (!auth || !isCmsId(order)) return { error: "Could not submit the review." };
  const { error } = await auth.rpc("taazivo_submit_review", {
    p_order: order, p_product: field(form, "product") || null, p_rating: Number(field(form, "rating")), p_body: field(form, "message"),
  });
  if (error) return { error: ["23505", "42501", "22023"].includes(error.code) ? error.message : "Enter a rating and a review of at least five characters." };
  return { message: "Review submitted for moderation." };
}

export async function reportReview(review: string, _: ActionState, form: FormData): Promise<ActionState> {
  const auth = await storefrontAuth();
  if (!auth || !isCmsId(review)) return { error: "Could not report the review." };
  const { error } = await auth.rpc("taazivo_report_review", { p_id: review, p_reason: field(form, "reason") });
  if (error) return { error: error.code === "42501" ? error.message : "Could not report the review. Try again." };
  return { message: "Report sent for moderation." };
}
