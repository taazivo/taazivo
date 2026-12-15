"use server";

import { revalidatePath } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import { isCmsId } from "@/lib/cmsModel";
import { field, type ActionState } from "@/lib/phase6";
import { parsePaise } from "@/lib/catalogCsv";

export async function saveMerchantUpi(_: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const merchant_id = field(form, "merchant_id"), merchant_name = field(form, "merchant_name");
  if (!/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,40}$/.test(merchant_id) || !merchant_name || merchant_name.length > 100) {
    return { error: "Enter a valid merchant UPI ID and account name." };
  }
  const { error } = await viewer.auth.rpc("taazivo_merchant_upi", {
    p_entry: { merchant_id, merchant_name, app_enabled: form.has("app_enabled"), qr_enabled: form.has("qr_enabled") },
  });
  if (error) return { error: "Merchant settings could not be saved." };
  revalidatePath("/admin/payments");
  return { message: "Merchant settings saved." };
}

export async function verifyPrepaid(order: string, attempt: string, late: boolean, _: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const amount = parsePaise(field(form, "amount"));
  const reference = field(form, "reference");
  if (!isCmsId(order) || !isCmsId(attempt) || !amount || !form.has("confirmed") || !/^[A-Za-z0-9-]{8,100}$/.test(reference)) {
    return { error: "Enter the bank amount and reference and confirm that the bank received the payment." };
  }
  const { error } = await viewer.auth.rpc("taazivo_verify_prepaid", { p_order: order, p_attempt: attempt, p_amount: amount, p_reference: reference, p_late: late });
  if (error) return { error: error.code === "23505" ? "That bank reference has already been used." :
    error.code === "22023" ? error.message : "Payment could not be verified." };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath(`/account/orders/${order}`);
  return { message: late ? "Late payment recorded. Issue the refund separately and record it in the ledger." : "Bank payment verified and order confirmed." };
}

export async function verifyCheckoutSession(sessionId: string, late: boolean, _: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const amount = parsePaise(field(form, "amount"));
  const reference = field(form, "reference");
  if (!isCmsId(sessionId) || !amount || !form.has("confirmed") || !/^[A-Za-z0-9-]{8,100}$/.test(reference)) {
    return { error: "Enter the bank amount and reference and confirm that the bank received the payment." };
  }
  const { error } = await viewer.auth.rpc("taazivo_verify_checkout_session", {
    p_session: sessionId,
    p_amount: amount,
    p_reference: reference,
    p_late: late,
  });
  if (error) {
    return {
      error:
        error.code === "23505"
          ? "That bank reference has already been used."
          : error.code === "22023"
            ? error.message
            : "Payment could not be verified.",
    };
  }
  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/abandoned-checkouts");
  revalidatePath(`/checkout/pay/${sessionId}`);
  revalidatePath("/account/orders");
  return {
    message: late
      ? "Late payment recorded. Issue the refund separately."
      : "Bank payment verified — order created and confirmed!",
  };
}
