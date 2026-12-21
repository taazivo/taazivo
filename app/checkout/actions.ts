"use server";

import { validReference, type UpiApp } from "@/lib/prepaid";
import { revalidatePath } from "next/cache";
import { storefrontAuth } from "@/lib/storefrontAuth";
import { isCmsId } from "@/lib/cmsModel";
import type { CartRequest, CheckoutQuote } from "@/lib/orderModel";

function validCart(address: string, lines: CartRequest[]) {
  return isCmsId(address) && Array.isArray(lines) && lines.length > 0 && lines.length <= 100 &&
    lines.every((line) => line && isCmsId(line.variant_id) && Number.isSafeInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 9999);
}

function checkoutError(error: { code?: string; message: string }) {
  return ["22023","40001","42501"].includes(error.code ?? "") ? error.message : "Checkout is temporarily unavailable. Try again.";
}

export async function reviewCheckout(address: string, lines: CartRequest[]): Promise<{ quote?: CheckoutQuote; error?: string }> {
  if (!validCart(address,lines)) return { error:"Select a delivery address and review your basket." };
  const auth=await storefrontAuth();
  if (!auth) return { error:"Checkout is temporarily unavailable." };
  const result=await auth.rpc("taazivo_checkout_quote",{p_address:address,p_lines:lines});
  if (result.error) return { error:checkoutError(result.error) };
  return {quote:result.data as CheckoutQuote};
}

export async function submitOrder(address: string, lines: CartRequest[], slot: string, requestKey: string, expected: CheckoutQuote):
Promise<{ id?: string; error?: string; changed?: boolean }> {
  if (!validCart(address,lines) || !isCmsId(requestKey) || typeof slot !== "string" || !slot.trim() || slot.length>80
    || !expected || JSON.stringify(expected).length>100_000) return { error:"Review delivery and basket details before placing the order." };
  const auth=await storefrontAuth();
  if (!auth) return { error:"Checkout is temporarily unavailable." };
  const result=await auth.rpc("taazivo_start_checkout_session",{p_address:address,p_lines:lines,p_slot:slot,p_request:requestKey,p_expected:expected});
  if (result.error) return { error:checkoutError(result.error), changed:result.error.code==="40001" };
  if (!isCmsId(result.data)) return {error:"Could not start payment. Retry this checkout."};
  revalidatePath("/admin","layout");
  return {id:result.data};
}

export async function markCheckoutPaid(sessionId: string, utr: string, channel: UpiApp | "qr"): Promise<{ error?: string; ok?: boolean }> {
  if (!isCmsId(sessionId)) return { error: "Invalid payment session." };
  const cleanUtr = String(utr ?? "").trim();
  if (!validReference(cleanUtr)) return { error: "Enter a valid UPI transaction reference." };
  const auth = await storefrontAuth();
  if (!auth) return { error: "Sign in to confirm payment." };
  const { error } = await auth.rpc("taazivo_claim_upi", { p_channel:channel, p_session: sessionId, p_utr: cleanUtr });
  if (error) return { error: checkoutError(error) };
  revalidatePath(`/checkout/pay/${sessionId}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin/payments");
  return { ok: true };
}

export async function retryPrepaid(order: string, request: string) {
  if (!isCmsId(order) || !isCmsId(request)) return { error: "Invalid payment request." };
  const auth = await storefrontAuth();
  if (!auth) return { error: "Sign in before retrying payment." };
  const { error } = await auth.rpc("taazivo_retry_prepaid", { p_order: order, p_request: request });
  if (error) return { error: checkoutError(error) };
  revalidatePath(`/account/orders/${order}`);
  return { error: "" };
}

export async function cancelCustomerOrder(order: string): Promise<{ error?: string }> {
  if (!isCmsId(order)) return { error: "Invalid order reference." };
  const auth = await storefrontAuth();
  if (!auth) return { error: "Sign in before cancelling an order." };
  const { error } = await auth.rpc("taazivo_cancel_order", { p_order: order });
  if (error) return { error: checkoutError(error) };
  revalidatePath(`/account/orders/${order}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin", "layout");
  return {};
}
