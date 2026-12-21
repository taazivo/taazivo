"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import { isCmsId } from "@/lib/cmsModel";
import { field, type ActionState } from "@/lib/phase6";
import { parsePaise } from "@/lib/catalogCsv";

export async function saveMerchantUpi(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin")
    return { error: "Owner access required." };
  const merchant_id = field(form, "merchant_id"),
    merchant_name = field(form, "merchant_name");
  if (
    !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,40}$/.test(merchant_id) ||
    !merchant_name ||
    merchant_name.length > 100
  ) {
    return { error: "Enter a valid merchant UPI ID and account name." };
  }
  const password = String(form.get("password") ?? "");
  if (!password || !process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY)
    return { error: "Sign in again to save payment details." };
  const check = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
  const login = await check.auth.signInWithPassword({
    email: viewer.email,
    password,
  });
  if (login.error) return { error: "Could not verify your password." };
  const { error } = await check.rpc("taazivo_merchant_upi", {
    p_entry: {
      merchant_id,
      merchant_name,
      instructions: field(form, "instructions"),
      app_enabled: form.has("app_enabled"),
      qr_enabled: form.has("qr_enabled"),
    },
  });
  await check.auth.signOut({ scope: "local" });
  if (error) return { error: "Merchant settings could not be saved." };
  revalidatePath("/admin/payments");
  return { message: "Merchant settings saved." };
}

export async function verifyPrepaid(
  order: string,
  attempt: string,
  late: boolean,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin")
    return { error: "Owner access required." };
  const amount = parsePaise(field(form, "amount"));
  const reference = field(form, "reference");
  if (
    !isCmsId(order) ||
    !isCmsId(attempt) ||
    !amount ||
    !form.has("confirmed") ||
    !/^[A-Za-z0-9-]{8,100}$/.test(reference)
  ) {
    return {
      error:
        "Enter the bank amount and reference and confirm that the bank received the payment.",
    };
  }
  const { error } = await viewer.auth.rpc("taazivo_verify_prepaid", {
    p_order: order,
    p_attempt: attempt,
    p_amount: amount,
    p_reference: reference,
    p_late: late,
  });
  if (error)
    return {
      error:
        error.code === "23505"
          ? "That bank reference has already been used."
          : error.code === "22023"
            ? error.message
            : "Payment could not be verified.",
    };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath(`/account/orders/${order}`);
  return {
    message: late
      ? "Late payment recorded. Issue the refund separately and record it in the ledger."
      : "Bank payment verified and order confirmed.",
  };
}

export async function verifyCheckoutSession(
  sessionId: string,
  late: boolean,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin")
    return { error: "Owner access required." };
  const amount = parsePaise(field(form, "amount"));
  const reference = field(form, "reference");
  if (
    !isCmsId(sessionId) ||
    !amount ||
    !form.has("confirmed") ||
    !/^[A-Za-z0-9-]{8,100}$/.test(reference)
  ) {
    return {
      error:
        "Enter the bank amount and reference and confirm that the bank received the payment.",
    };
  }
  const received = field(form, "received");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(received))
    return { error: "Enter the bank time in IST." };
  late = late || form.has("late");
  const { error } = await viewer.auth.rpc("taazivo_review_credit", {
    p_flag: false,
    p_received: received + ":00+05:30",
    p_note: field(form, "note"),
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

export async function flagCredit(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin" || !isCmsId(id))
    return { error: "Owner access required." };
  const { error } = await viewer.auth.rpc("taazivo_review_credit", {
    p_session: id,
    p_flag: true,
    p_amount: null,
    p_reference: null,
    p_received: null,
    p_late: false,
    p_note: field(form, "reason"),
  });
  if (error)
    return { error: "Explain the issue and check the payment is still open." };
  revalidatePath("/admin/payments");
  return { message: "Flagged for review. No order created." };
}

export async function refundDecision(
  id: string,
  mode: "approve" | "late" | "issue",
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin" || !isCmsId(id))
    return { error: "Owner access required." };
  const amount = parsePaise(field(form, "amount")),
    issue = mode === "issue";
  if (!amount || !form.has("confirmed"))
    return { error: "Check the amount and confirmation." };
  const { error } = issue
    ? await viewer.auth.rpc("taazivo_issue_refund", {
        p_id: id,
        p_amount: amount,
        p_reference: field(form, "reference"),
      })
    : await viewer.auth.rpc("taazivo_approve_refund", {
        p_request: field(form, "request"),
        p_target: id,
        p_amount: amount,
        p_late: mode === "late",
        p_reason: field(form, "reason"),
      });
  if (error)
    return {
      error:
        error.code === "22023"
          ? error.message
          : "Check for an existing approval or reference and reload the register.",
    };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/account/orders");
  return {
    message: issue
      ? "Issued refund recorded."
      : "Refund approved. Record the bank transfer separately.",
  };
}

export async function decideClaim(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin" || !isCmsId(id))
    return { error: "Owner access required." };
  const { error } = await viewer.auth.rpc("taazivo_decide_claim", {
    p_session: id,
    p_decision: field(form, "decision"),
    p_note: field(form, "note"),
  });
  if (error)
    return {
      error:
        "Could not update this claim. Refresh and check the submitted payment.",
    };
  revalidatePath("/admin/payments");
  revalidatePath("/account/orders");
  revalidatePath("/checkout/pay/" + id);
  return {
    message: "Decision saved. The customer can see the update in My Orders.",
  };
}
