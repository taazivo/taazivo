import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageFinance } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import { asRupees } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import { saveMerchantUpi, verifyCheckoutSession, verifyPrepaid } from "../../prepaidActions";
import { recordPayment } from "../../phase6Actions";
import { readReportDates } from "@/lib/reportDates";

type Entry = { id: string; kind: "receipt" | "refund" | "failed"; method: "upi" | "cod"; amount_paise: number; reference: string; recorded_at: string; note: string };
type PaymentOrder = { id: string; order_number: string; status: string; payment_status: string; total_paise: number; entries: Entry[] };
const labels = { receipt: "Record bank-verified UPI", refund: "Record an issued refund", failed: "Log failed payment" };

export const metadata = { title: "Payments" };
export default async function Payments({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; order?: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canManageFinance(role)) notFound();
  const query = await searchParams;
  const { from, to, error } = readReportDates(query);
  const order = typeof query.order === "string" ? query.order.trim().slice(0, 40) : "";
  const [result, merchantResult, queue, sessionQueue] = await Promise.all([
    error ? null : auth.rpc("taazivo_payment_workspace", { p_from: from, p_to: to, p_order: order || null }),
    auth.rpc("taazivo_merchant_upi"),
    auth.rpc("taazivo_pending_prepayments"),
    auth.rpc("taazivo_pending_checkouts"),
  ]);
  const merchant = merchantResult.data;
  const pending = (queue.data ?? []) as { order_id: string; order_number: string; attempt_id: string; total_paise: number; expires_at: string; late: boolean }[];
  const pendingSessions = (sessionQueue.data ?? []) as {
    session_id: string; customer_name: string; customer_phone: string; delivery_date: string;
    total_paise: number; expires_at: string; status: string; customer_utr: string; claimed_paid_at: string | null;
  }[];
  const orders = (result?.data ?? []) as PaymentOrder[];
  return <>
    <div className="admin-page-heading"><div><h1>Payments</h1><p>Verify prepaid UPI transfers, manage your merchant account and record refunds.</p></div><Link className="admin-link-button" href="/admin/reports">Financial reports</Link></div>
    <section className="admin-card"><h2>Merchant UPI settings</h2>
      {merchantResult.error ? <p role="alert">Could not load prepaid settings.</p> :
        <Phase6Form action={saveMerchantUpi} className="phase-fields" label="Save merchant settings">
          <label>Merchant UPI ID<input name="merchant_id" defaultValue={merchant?.merchant_id} required /></label>
          <label>Merchant account name<input name="merchant_name" defaultValue={merchant?.merchant_name} required maxLength={100} /></label>
          <label className="phase-check"><input type="checkbox" name="app_enabled" defaultChecked={merchant?.app_enabled ?? true} />Direct UPI app payment</label>
          <label className="phase-check"><input type="checkbox" name="qr_enabled" defaultChecked={merchant?.qr_enabled ?? true} />Amount-specific UPI QR</label>
        </Phase6Form>}
    </section>
    <section className="admin-card"><h2>Awaiting bank verification</h2>
      {(queue.error && sessionQueue.error) ? <p role="alert">Could not load the prepaid verification queue.</p> : (!pending.length && !pendingSessions.length) ? <p>No prepaid checkouts awaiting verification.</p> : <>
        {pendingSessions.map((entry) => {
          const isExpired = entry.status === "expired";
          return <details key={entry.session_id} open={entry.status === "paid_claimed"}><summary>
            {entry.customer_name} ({entry.customer_phone}) · {asRupees(entry.total_paise)} · {entry.status === "paid_claimed" ? "Paid claimed" : isExpired ? "Expired" : "Pending"} · {indiaDateTime(entry.expires_at)} IST
          </summary>
            <Phase6Form action={verifyCheckoutSession.bind(null, entry.session_id, isExpired)} label={isExpired ? "Record late receipt for refund" : "Verify payment & create order"} className="phase-fields">
              <p>Checkout reference {entry.session_id.replaceAll("-", "")}{entry.customer_utr ? ` · Customer UTR: ${entry.customer_utr}` : ""}</p>
              <label>Amount received (₹)<input required name="amount" inputMode="decimal" defaultValue={(entry.total_paise / 100).toFixed(2)} /></label>
              <label>Bank transaction reference<input required name="reference" maxLength={100} defaultValue={entry.customer_utr || ""} /></label>
              <label className="phase-check"><input type="checkbox" name="confirmed" required />I matched this payment in the merchant bank account.</label>
            </Phase6Form>
          </details>;
        })}
        {pending.map((entry) => <details key={entry.attempt_id}><summary>{entry.order_number} · {asRupees(entry.total_paise)} · {indiaDateTime(entry.expires_at)} IST{entry.late && " · Cancelled order"}</summary>
          <Phase6Form action={verifyPrepaid.bind(null, entry.order_id, entry.attempt_id, entry.late)} label={entry.late ? "Record late receipt for refund" : "Verify and confirm order"} className="phase-fields">
            <p>Payment reference {entry.attempt_id.replaceAll("-", "")}</p>
            <label>Amount received (₹)<input required name="amount" inputMode="decimal" /></label>
            <label>Bank transaction reference<input required name="reference" maxLength={100} /></label>
            <label className="phase-check"><input type="checkbox" name="confirmed" required />I matched this payment in the merchant bank account.</label>
          </Phase6Form>
        </details>)}
      </>}
    </section>
    <form className="admin-card phase-filter" method="get" action="/admin/payments" key={`${from}:${to}:${order}`}><label>From<input type="date" name="from" defaultValue={from} required /></label>
      <label>To<input type="date" name="to" defaultValue={to} required /></label>
      <label>Order reference<input name="order" defaultValue={order} placeholder="TZ-…" maxLength={40} /></label>
      <button>Apply filters</button>
    </form>
    <p>Verify issued refunds against the bank before recording them. Historical receipts remain in the ledger.</p>
    {(error || result?.error) && <p role="alert">{error || "Could not load payments."}</p>}
    {!error && !result?.error && !orders.length && <p>No matching orders.</p>}
    {orders.length === 250 && <p>Showing the latest 250 results. Narrow the date range or search an order reference.</p>}
    <div className="phase-records">{orders.map((item) => {
      const refund = item.entries.filter((entry) => entry.kind === "refund").reduce((total, entry) => total + entry.amount_paise, 0);
      const receipt = item.entries.find((entry) => entry.kind === "receipt");
      const available = (receipt?.amount_paise ?? 0) - refund;
      const status = receipt ? (refund ? (available ? "Partially refunded" : "Refunded") : "Collected")
        : item.payment_status === "pending" && item.entries.some((entry) => entry.kind === "failed") ? "Failed attempt · payment pending" : item.payment_status;
      const kinds: (keyof typeof labels)[] = [];
      if (item.payment_status === "pending") {
        if (["packed", "ready_for_dispatch", "out_for_delivery", "delivered", "replacement_requested"].includes(item.status)) kinds.push("receipt");
        kinds.push("failed");
      }
      if (available > 0) kinds.push("refund");
      return <section className="admin-card" key={item.id}>
        <h2><Link href={`/admin/orders/${item.id}`}>{item.order_number}</Link></h2><p>{asRupees(item.total_paise)} · {status}</p>
        {item.entries.length > 0 && <ul className="phase-ledger">{item.entries.map((entry) => <li key={entry.id}>
          <strong>{entry.kind} · {entry.method.toUpperCase()} · {asRupees(entry.amount_paise)}</strong>
          <span>{indiaDateTime(entry.recorded_at)} IST{entry.reference ? ` · ${entry.reference}` : ""}</span>
          {entry.note && <p>{entry.note}</p>}
        </li>)}</ul>}
        <div className="phase-record-actions">{kinds.map((kind) => <details key={kind}><summary>{labels[kind]}</summary>
          <Phase6Form action={recordPayment.bind(null, item.id, kind)} requestKey label="Save payment record" className="phase-fields">
            {kind !== "receipt" && <label>Method<select name="method" defaultValue={receipt?.method ?? "upi"}>{receipt?.method === "cod" && <option value="cod">Historical cash refund</option>}<option value="upi">UPI</option></select></label>}
            <label>Amount (₹)<input name="amount" inputMode="decimal" required defaultValue={kind === "receipt" ? (item.total_paise / 100).toFixed(2) : undefined} /></label>
            <label>Transaction reference<input name="reference" required={kind === "receipt"} maxLength={100} /></label>
            <label>{kind === "receipt" ? "Note" : "Reason"}<textarea name="note" required={kind !== "receipt"} maxLength={500} rows={2} /></label>
            {kind !== "failed" && <label className="phase-check"><input type="checkbox" name="confirmed" required />{kind === "receipt" ? "I verified receipt in the bank account." : "I verified the refund has already been issued."}</label>}
          </Phase6Form>
        </details>)}</div>
      </section>;
    })}</div>
  </>;
}
