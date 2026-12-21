import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin, readPaymentQueue } from "@/lib/adminData";
import { canManageFinance } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import { asRupees } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import {
  decideClaim,
  saveMerchantUpi,
  verifyCheckoutSession,
  verifyPrepaid,
} from "../../prepaidActions";
import { recordPayment } from "../../phase6Actions";
import { readReportDates } from "@/lib/reportDates";

import { AdminMetrics } from "../../OperationSummary";
import { ExportCsv } from "../../ExportCsv";
import { flagCredit, refundDecision } from "../../prepaidActions";
import { isCmsId } from "@/lib/cmsModel";

type Decision = {
  id: string;
  amount_paise: number;
  reason: string;
  issued_at: string | null;
  reference: string | null;
};
type Refund = {
  id: string;
  label: string;
  paid: number;
  net: number;
  refunded: number;
  late: boolean;
  decisions: Decision[] | null;
};
const due = (r: Refund) =>
  Math.max(
    0,
    r.paid - r.net - r.refunded,
    r.decisions?.find((d) => !d.issued_at)?.amount_paise ?? 0,
  );
type Entry = {
  id: string;
  kind: "receipt" | "refund" | "failed";
  method: "upi" | "cod";
  amount_paise: number;
  reference: string;
  recorded_at: string;
  note: string;
};
type PaymentOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total_paise: number;
  entries: Entry[];
};
const labels = {
  receipt: "Record bank-verified UPI",
  refund: "Record an issued refund",
  failed: "Log failed payment",
};

export const metadata = { title: "Payments" };
export default async function Payments({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    view?: string;
    target?: string;
    session?: string;
    order?: string;
  }>;
}) {
  const { auth, role } = await requireAdmin();
  if (!canManageFinance(role)) notFound();
  const query = await searchParams;
  const { from, to, error } = readReportDates(query);
  const order =
    typeof query.order === "string" ? query.order.trim().slice(0, 100) : "";
  const [result, merchantResult, queue, sessionQueue] = await Promise.all([
    error
      ? null
      : auth.rpc("taazivo_payment_workspace", {
          p_from: from,
          p_to: to,
          p_order: order || null,
        }),
    auth.rpc("taazivo_merchant_upi"),
    auth.rpc("taazivo_pending_prepayments"),
    readPaymentQueue(auth, true),
  ]);
  const merchant = merchantResult.data;
  const pending = (queue.data ?? []) as {
    order_id: string;
    order_number: string;
    attempt_id: string;
    total_paise: number;
    expires_at: string;
    late: boolean;
  }[];
  const pendingSessions = sessionQueue.data ?? [];
  const orders = (result?.data ?? []) as PaymentOrder[];
  const view = query.view ?? "register";
  const tabs = (
    <nav className="ops-tabs">
      {[
        ["verify", "Pending Verification"],
        ["register", "All Payments"],
        ["verified", "Verified"],
        ["rejected", "Rejected"],
        ["all", "Order ledger"],
        ["refunds", "Refunds"],
        ["exceptions", "Exceptions"],
      ].map(([k, v]) => (
        <Link
          key={k}
          href={`?view=${k}`}
          aria-current={view === k ? "page" : undefined}
        >
          {v}
        </Link>
      ))}
    </nav>
  );
  if (view === "methods")
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <h1>Payment methods</h1>
            <p>Configure prepaid UPI payments from the dashboard.</p>
          </div>
        </div>
        <nav className="ops-tabs">
          <Link href="/admin/settings">Business</Link>
          <Link aria-current="page" href="?view=methods">
            Payment methods
          </Link>
          <Link href="/admin/payments">Payments</Link>
        </nav>
        <div className="ops-split">
          <section className="admin-card ops-block">
            <h2>Merchant configuration</h2>
            {merchantResult.error ? (
              <p role="alert">Could not load prepaid settings.</p>
            ) : (
              <Phase6Form
                action={saveMerchantUpi}
                className="phase-fields"
                label="Save merchant settings"
              >
                <label>
                  Customer payment instructions
                  <textarea
                    name="instructions"
                    maxLength={300}
                    defaultValue={merchant?.instructions}
                  />
                </label>
                <label>
                  Merchant UPI ID
                  <input
                    name="merchant_id"
                    defaultValue={merchant?.merchant_id}
                    required
                  />
                </label>
                <label>
                  Merchant account name
                  <input
                    name="merchant_name"
                    defaultValue={merchant?.merchant_name}
                    required
                    maxLength={100}
                  />
                </label>
                <label className="phase-check">
                  <input
                    type="checkbox"
                    name="app_enabled"
                    defaultChecked={merchant?.app_enabled ?? true}
                  />
                  Direct UPI app payment
                </label>
                <label className="phase-check">
                  <input
                    type="checkbox"
                    name="qr_enabled"
                    defaultChecked={merchant?.qr_enabled ?? true}
                  />
                  Amount-specific UPI QR
                </label>
                <label>
                  Confirm owner password
                  <input
                    type="password"
                    autoComplete="current-password"
                    name="password"
                    required
                  />
                </label>
              </Phase6Form>
            )}
          </section>
          <section className="admin-card ops-block">
            <h2>Customer payment preview</h2>
            <p>{merchant?.merchant_name ?? "Merchant not configured"}</p>
            <p>{merchant?.merchant_id}</p>
            <p>{merchant?.instructions}</p>
            <p>Direct UPI app · {merchant?.app_enabled ? "Enabled" : "Off"}</p>
            <p>
              Amount-specific QR · {merchant?.qr_enabled ? "Enabled" : "Off"}
            </p>
            <small>
              Checkout calculates the total and saves the recipient. Verify
              every credit in the bank account.
            </small>
          </section>
        </div>
      </>
    );
  const [register, flags] = await Promise.all([
    auth.rpc("taazivo_refund_register"),
    auth.rpc("taazivo_review_flags"),
  ]);
  const refunds = (register.data ?? []) as Refund[];
  const reasons = new Map<string, string>(
    (flags.data ?? []).map((r: { session_id: string; reason: string }) => [
      r.session_id,
      r.reason,
    ]),
  );
  const entry = pendingSessions.find((e) => e.session_id === query.session);
  if (entry && isCmsId(entry.session_id)) {
    const { data: detail, error: failed } = await auth.rpc(
      "taazivo_checkout_session_view",
      {
        p_session: entry.session_id,
      },
    );
    const { data: history } = await auth.rpc("taazivo_payment_history", {
      p_session: entry.session_id,
    });
    const closed = ["verified", "late"].includes(entry.status);
    const expired =
      entry.status === "expired" ||
      !entry.claimed_paid_at ||
      !!detail?.decision;
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <h1>Verify payment · {entry.customer_name}</h1>
            <p>Compare the claim with the actual bank statement.</p>
          </div>
          <Link className="admin-secondary" href="/admin/payments">
            Payments
          </Link>
        </div>
        <div className="ops-split">
          <section className="admin-card ops-block">
            <h2>Payment evidence</h2>
            <span className="ops-pill">
              {entry.status.replaceAll("_", " ")}
            </span>
            <p>Expected amount</p>
            <h1>{asRupees(entry.total_paise)}</h1>
            <dl className="admin-stat-list">
              {[
                ["Customer reference", entry.customer_utr || "Not submitted"],
                [
                  "Submitted",
                  entry.claimed_paid_at
                    ? indiaDateTime(entry.claimed_paid_at)
                    : "—",
                ],
                ["Checkout", entry.session_id],
                ["Order", entry.order_number || "Not created"],
                ["Mobile", entry.customer_phone],
                ["Channel", entry.channel || "UPI"],
                ["Bank reference", entry.bank_reference || "—"],
                ["Merchant", detail?.merchant_name],
                ["Destination", detail?.merchant_id],
                ["Payment deadline", indiaDateTime(entry.expires_at)],
                [
                  "Received",
                  detail?.bank_received_at
                    ? indiaDateTime(detail.bank_received_at)
                    : "—",
                ],
                ["Internal note", detail?.review_note || "—"],
                ["Delivery", entry.delivery_date + " · " + detail?.zone_name],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <details>
              <summary>Checkout items</summary>
              {detail?.items?.map(
                (item: {
                  variant_id: string;
                  product_name: string;
                  pack_label: string;
                  quantity: number;
                }) => (
                  <p key={item.variant_id}>
                    {item.product_name} · {item.pack_label} × {item.quantity}
                  </p>
                ),
              )}
            </details>
            {!closed && (
              <Phase6Form
                action={flagCredit.bind(null, entry.session_id)}
                label="Flag issue"
                className="phase-fields"
              >
                <label>
                  Issue for review
                  <textarea
                    name="reason"
                    defaultValue={reasons.get(entry.session_id)}
                    required
                    maxLength={500}
                  />
                </label>
              </Phase6Form>
            )}
            {!closed && entry.claimed_paid_at && (
              <Phase6Form
                action={decideClaim.bind(null, entry.session_id)}
                label="Save decision"
                className="phase-fields"
              >
                <label>
                  Unmatched payment
                  <select name="decision" required defaultValue="">
                    <option value="" disabled>
                      Choose action
                    </option>
                    <option value="correction">Request corrected UTR</option>
                    <option value="rejected">Reject payment</option>
                  </select>
                </label>
                <label>
                  Internal reason
                  <textarea required name="note" maxLength={500} />
                </label>
              </Phase6Form>
            )}
          </section>
          <section className="admin-card ops-block">
            <h2>Review history</h2>
            {history?.map(
              (
                h: {
                  staff: string;
                  action: string;
                  at: string;
                  details: Record<string, string>;
                  previous: Record<string, string>;
                },
                i: number,
              ) => (
                <p key={i}>
                  {indiaDateTime(h.at)} · {h.staff} ·{" "}
                  {h.action.replaceAll("_", " ")} ·{" "}
                  {h.details.bank || h.previous.utr}{" "}
                  {h.details.note || h.details.reason}
                </p>
              ),
            )}
            {closed ? (
              <p>Bank credit recorded · {entry.bank_reference}</p>
            ) : (
              <>
                <h2>Bank verification</h2>
                {expired && (
                  <p>
                    Refund recording only. Confirmation requires a matching
                    submitted UTR within the review window.
                  </p>
                )}
                <p>
                  Match the Slice recipient, amount and UTR. Flag underpayments
                  or overpayments for manual reconciliation. Do not confirm a
                  mismatch.
                </p>
                {failed || !detail?.merchant_id ? (
                  <p role="alert">Merchant snapshot unavailable.</p>
                ) : (
                  <Phase6Form
                    key={entry.session_id}
                    action={verifyCheckoutSession.bind(
                      null,
                      entry.session_id,
                      expired,
                    )}
                    label={
                      expired ? "Record credit for refund" : "Verify Payment"
                    }
                    className="phase-fields"
                  >
                    <label>
                      Actual amount received (₹)
                      <input
                        required
                        name="amount"
                        inputMode="decimal"
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      Bank transaction reference
                      <input
                        required
                        name="reference"
                        minLength={8}
                        maxLength={100}
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      Received at (IST)
                      <input type="datetime-local" name="received" required />
                    </label>
                    <label>
                      Verification note
                      <textarea name="note" maxLength={500} />
                    </label>
                    <label className="phase-check">
                      <input type="checkbox" name="confirmed" required />I
                      matched the Slice recipient, amount and transaction
                      reference
                    </label>
                    {!expired && (
                      <label className="phase-check">
                        <input type="checkbox" name="late" />
                        Payment cannot be fulfilled. Record for refund only.
                      </label>
                    )}
                  </Phase6Form>
                )}
              </>
            )}
          </section>
        </div>
        <section className="admin-card ops-block">
          <h2>Payment and delivery eligibility</h2>
          <p>
            Only matching bank credits may release eligible orders. Record late
            credits for refund. A customer reference alone is insufficient.
          </p>
        </section>
      </>
    );
  }
  const isException = (e: (typeof pendingSessions)[number]) =>
    e.status === "expired" || reasons.has(e.session_id);
  const matches = (...items: (string | null)[]) =>
    !order || items.some((v) => v?.toLowerCase().includes(order.toLowerCase()));
  const selected = pendingSessions.filter(
    (e) =>
      (view === "register" ||
        (view === "exceptions"
          ? isException(e) || e.status === "late"
          : view === "verify"
            ? e.status === "paid_claimed"
            : e.status === view)) &&
      matches(
        e.customer_name,
        e.customer_phone,
        e.customer_utr,
        e.session_id,
        e.bank_reference ?? null,
        e.order_number ?? null,
      ),
  );
  const visible = refunds.filter((r) =>
    matches(r.label, ...(r.decisions ?? []).map((d) => d.reference)),
  );
  const extra = orders.find((o) => o.id === query.target);
  const receipt = extra?.entries.find((e) => e.kind === "receipt");
  const chosen =
    visible.find((r) => r.id === query.target) ??
    (extra && receipt
      ? {
          id: extra.id,
          late: false,
          label: extra.order_number,
          paid: receipt.amount_paise,
          net: extra.total_paise,
          refunded: 0,
          decisions: [],
        }
      : query.target
        ? undefined
        : (visible.find((r) => due(r) > 0) ?? visible[0]));
  const approval = chosen?.decisions?.find((d) => !d.issued_at);
  const csv =
    view === "refunds"
      ? [
          ["Reference", "Paid (paise)", "Due (paise)", "Issued (paise)"],
          ...visible.map((r) => [r.label, r.paid, due(r), r.refunded]),
        ]
      : view === "all"
        ? [
            ["Order", "Kind", "Amount (paise)", "Reference"],
            ...orders.flatMap((o) =>
              o.entries.map((e) => [
                o.order_number,
                e.kind,
                e.amount_paise,
                e.reference,
              ]),
            ),
          ]
        : [
            ["Checkout", "Expected (paise)", "Status"],
            ...selected.map((e) => [e.session_id, e.total_paise, e.status]),
          ];
  const filter = (
    <form className="admin-card ops-filter">
      <input type="hidden" name="view" value={view} />
      <input
        type="search"
        name="order"
        aria-label="Search payments"
        defaultValue={order}
        placeholder={
          view === "all"
            ? "Exact order ID or bank reference"
            : "Search reference or customer"
        }
      />
      {view === "all" && (
        <>
          <input
            type="date"
            aria-label="From"
            name="from"
            defaultValue={from}
          />
          <input type="date" aria-label="To" name="to" defaultValue={to} />
        </>
      )}
      <button className="admin-secondary">Filters</button>
    </form>
  );
  const heading = (
    <div className="admin-page-heading">
      <div>
        <h1>{view === "refunds" ? "Refunds & adjustments" : "Payments"}</h1>
        <p>Review prepaid UPI receipts against the actual bank account.</p>
      </div>
      <ExportCsv
        file={"taazivo-" + view}
        label={view === "refunds" ? "Export refunds" : "Export payments"}
        rows={csv}
      />
    </div>
  );
  if (view === "refunds")
    return (
      <>
        {heading}
        {tabs}
        {filter}
        {register.error ? (
          <p role="alert">Refund register unavailable.</p>
        ) : (
          <>
            <section className="admin-card ops-block catalog-admin-scroll">
              <h2>Refund register</h2>
              <table className="catalog-admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Reason</th>
                    <th>Original paid</th>
                    <th>Refund due</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td>{r.label}</td>
                      <td>
                        {r.decisions?.[0]?.reason ??
                          (r.late
                            ? "Late payment"
                            : r.net
                              ? "Adjustment"
                              : "Cancellation")}
                      </td>
                      <td>{asRupees(r.paid)}</td>
                      <td>{asRupees(due(r))}</td>
                      <td>
                        {r.decisions?.some((d) => !d.issued_at)
                          ? "Approved"
                          : due(r)
                            ? "Review"
                            : "Issued"}
                      </td>
                      <td>
                        <Link href={`?view=refunds&target=${r.id}`}>
                          Review →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && <p>No matching refunds.</p>}
            </section>
            {chosen && (
              <div className="ops-split" key={chosen.id}>
                <section className="admin-card ops-block">
                  <h2>Refund review · {chosen.label}</h2>
                  <p>Verified payment · {asRupees(chosen.paid)}</p>
                  <p>Already refunded · {asRupees(chosen.refunded)}</p>
                  <p>Outstanding adjustment · {asRupees(due(chosen))}</p>
                  {!approval && chosen.paid > chosen.refunded && (
                    <Phase6Form
                      action={refundDecision.bind(
                        null,
                        chosen.id,
                        chosen.late ? "late" : "approve",
                      )}
                      requestKey
                      label="Approve refund"
                      className="phase-fields"
                    >
                      <label>
                        Amount (₹)
                        <input
                          name="amount"
                          inputMode="decimal"
                          required
                          defaultValue={
                            due(chosen) ? (due(chosen) / 100).toFixed(2) : ""
                          }
                        />
                      </label>
                      <label>
                        Reason
                        <input required name="reason" maxLength={500} />
                      </label>
                      <label className="phase-check">
                        <input name="confirmed" type="checkbox" required />
                        Approve only. No transfer is made here.
                      </label>
                    </Phase6Form>
                  )}
                </section>
                <section className="admin-card ops-block">
                  <h2>Issue & reconcile</h2>
                  {approval ? (
                    <Phase6Form
                      action={refundDecision.bind(null, approval.id, "issue")}
                      label="Record issued refund"
                      className="phase-fields"
                    >
                      <p>Approved · {asRupees(approval.amount_paise)}</p>
                      <label>
                        Bank refund reference
                        <input
                          name="reference"
                          required
                          minLength={8}
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Amount actually issued (₹)
                        <input name="amount" required inputMode="decimal" />
                      </label>
                      <label className="phase-check">
                        <input name="confirmed" type="checkbox" required />I
                        verified the completed bank transfer.
                      </label>
                    </Phase6Form>
                  ) : (
                    <p>Approve a refund before recording a transfer.</p>
                  )}
                  {chosen.decisions?.map((d) => (
                    <p key={d.id}>
                      {d.reason} · {asRupees(d.amount_paise)} ·{" "}
                      {d.reference ?? "Approved"}
                    </p>
                  ))}
                </section>
              </div>
            )}
          </>
        )}
      </>
    );
  return (
    <>
      {heading}
      <AdminMetrics
        metrics={[
          {
            label: "Awaiting verification",
            value: sessionQueue.error
              ? null
              : pendingSessions.filter((e) => e.status === "paid_claimed")
                  .length,
            description: "Submitted claims",
          },
          {
            label: "Verified receipts",
            value: result?.data
              ? asRupees(
                  orders
                    .flatMap((o) => o.entries)
                    .filter((e) => e.kind === "receipt")
                    .reduce((sum, e) => sum + e.amount_paise, 0),
                )
              : null,
            description: "Matching orders",
          },
          {
            label: "Refunds due",
            value: register.error
              ? null
              : asRupees(refunds.reduce((sum, r) => sum + due(r), 0)),
            description: "Awaiting resolution",
            href: "?view=refunds",
          },
          {
            label: "Exceptions",
            value:
              sessionQueue.error || flags.error
                ? null
                : pendingSessions.filter(isException).length,
            description: "Late or flagged",
            href: "?view=exceptions",
          },
        ]}
      />
      {tabs}
      {filter}
      {query.session && !entry && (
        <p role="status">
          This checkout is no longer in this queue. Check the ledger or the
          refund register before retrying.
        </p>
      )}
      {view !== "all" ? (
        <section className="admin-card ops-block catalog-admin-scroll">
          <h2>Checkout payments</h2>
          {(sessionQueue.error || queue.error || flags.error) && (
            <p role="alert">Some verification records could not be loaded.</p>
          )}
          <table className="catalog-admin-table">
            <thead>
              <tr>
                <th>Order / checkout</th>
                <th>Customer</th>
                <th>Submitted</th>
                <th>Method</th>
                <th>UTR / ref</th>
                <th>Expected</th>
                <th>Received</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {selected.map((e) => (
                <tr key={e.session_id}>
                  <td>{e.order_number || "#" + e.session_id.slice(0, 8)}</td>
                  <td>
                    {e.customer_name}
                    <br />
                    {e.customer_phone}
                  </td>
                  <td>
                    {e.claimed_paid_at ? indiaDateTime(e.claimed_paid_at) : "—"}
                  </td>
                  <td>UPI · {e.channel || "—"}</td>
                  <td>{e.customer_utr || "—"}</td>
                  <td>{asRupees(e.total_paise)}</td>
                  <td>{e.bank_reference ? asRupees(e.total_paise) : "—"}</td>
                  <td>
                    {e.status === "paid_claimed"
                      ? "Pending verification"
                      : e.status === "pending"
                        ? "Awaiting payment"
                        : e.status === "late"
                          ? "Refund review"
                          : e.status}
                  </td>
                  <td>
                    <Link
                      className="admin-text-link"
                      href={`?session=${e.session_id}`}
                    >
                      Review →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!selected.length && <p>No matching checkouts.</p>}
          {view === "register" &&
            pending.map((entry) => (
              <details key={entry.attempt_id}>
                <summary>
                  {entry.order_number} · {asRupees(entry.total_paise)} ·{" "}
                  {indiaDateTime(entry.expires_at)} IST
                  {entry.late && " · Cancelled order"}
                </summary>
                <Phase6Form
                  action={verifyPrepaid.bind(
                    null,
                    entry.order_id,
                    entry.attempt_id,
                    entry.late,
                  )}
                  label={
                    entry.late
                      ? "Record late receipt for refund"
                      : "Verify and confirm order"
                  }
                  className="phase-fields"
                >
                  <p>
                    Payment reference {entry.attempt_id.replaceAll("-", "")}
                  </p>
                  <label>
                    Amount received (₹)
                    <input required name="amount" inputMode="decimal" />
                  </label>
                  <label>
                    Bank transaction reference
                    <input required name="reference" maxLength={100} />
                  </label>
                  <label className="phase-check">
                    <input type="checkbox" name="confirmed" required />I matched
                    this payment in the merchant bank account.
                  </label>
                </Phase6Form>
              </details>
            ))}
        </section>
      ) : (
        <>
          {(error || result?.error) && (
            <p role="alert">{error || "Could not load payments."}</p>
          )}
          {!error && !result?.error && !orders.length && (
            <p>No matching orders.</p>
          )}
          {orders.length === 250 && (
            <p>
              Showing the latest 250 results. Narrow the date range or search an
              order reference.
            </p>
          )}
          <div className="phase-records">
            {orders.map((item) => {
              const refund = item.entries
                .filter((entry) => entry.kind === "refund")
                .reduce((total, entry) => total + entry.amount_paise, 0);
              const receipt = item.entries.find(
                (entry) => entry.kind === "receipt",
              );
              const available = (receipt?.amount_paise ?? 0) - refund;
              const status = receipt
                ? refund
                  ? available
                    ? "Partially refunded"
                    : "Refunded"
                  : "Collected"
                : item.payment_status === "pending" &&
                    item.entries.some((entry) => entry.kind === "failed")
                  ? "Failed attempt · payment pending"
                  : item.payment_status;
              const kinds: (keyof typeof labels)[] = [];
              if (item.payment_status === "pending") {
                if (
                  [
                    "packed",
                    "ready_for_dispatch",
                    "out_for_delivery",
                    "delivered",
                    "replacement_requested",
                  ].includes(item.status)
                )
                  kinds.push("receipt");
                kinds.push("failed");
              }

              return (
                <section className="admin-card" key={item.id}>
                  <h2>
                    <Link href={`/admin/orders/${item.id}`}>
                      {item.order_number}
                    </Link>
                  </h2>
                  <p>
                    {asRupees(item.total_paise)} · {status}
                  </p>
                  {item.entries.length > 0 && (
                    <ul className="phase-ledger">
                      {item.entries.map((entry) => (
                        <li key={entry.id}>
                          <strong>
                            {entry.kind} · {entry.method.toUpperCase()} ·{" "}
                            {asRupees(entry.amount_paise)}
                          </strong>
                          <span>
                            {indiaDateTime(entry.recorded_at)} IST
                            {entry.reference ? ` · ${entry.reference}` : ""}
                          </span>
                          {entry.note && <p>{entry.note}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {available > 0 && (
                    <Link
                      className="admin-text-link"
                      href={`?view=refunds&target=${item.id}&order=${encodeURIComponent(item.order_number)}`}
                    >
                      Review refund →
                    </Link>
                  )}
                  <div className="phase-record-actions">
                    {kinds.map((kind) => (
                      <details key={kind}>
                        <summary>{labels[kind]}</summary>
                        <Phase6Form
                          action={recordPayment.bind(null, item.id, kind)}
                          requestKey
                          label="Save payment record"
                          className="phase-fields"
                        >
                          {kind !== "receipt" && (
                            <label>
                              Method
                              <select
                                name="method"
                                defaultValue={receipt?.method ?? "upi"}
                              >
                                <option value="upi">UPI</option>
                              </select>
                            </label>
                          )}
                          <label>
                            Amount (₹)
                            <input name="amount" inputMode="decimal" required />
                          </label>
                          <label>
                            Transaction reference
                            <input
                              name="reference"
                              required={kind === "receipt"}
                              maxLength={100}
                            />
                          </label>
                          <label>
                            {kind === "receipt" ? "Note" : "Reason"}
                            <textarea
                              name="note"
                              required={kind !== "receipt"}
                              maxLength={500}
                              rows={2}
                            />
                          </label>
                          {kind !== "failed" && (
                            <label className="phase-check">
                              <input
                                type="checkbox"
                                name="confirmed"
                                required
                              />
                              {kind === "receipt"
                                ? "I verified receipt in the bank account."
                                : "I verified the refund has already been issued."}
                            </label>
                          )}
                        </Phase6Form>
                      </details>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
      <nav className="ops-filter">
        <Link href="?view=methods">Payment methods</Link>
        <Link href="/admin/reports">Financial reports</Link>
      </nav>
    </>
  );
}
