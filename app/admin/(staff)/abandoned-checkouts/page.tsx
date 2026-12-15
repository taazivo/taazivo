import Link from "next/link";
import { requireOrders } from "@/lib/orderData";
import { indiaDateTime } from "@/lib/adminTime";
import { money } from "@/lib/storefrontCatalog";
import type { OrderItem } from "@/lib/orderModel";

export const metadata = { title: "Abandoned checkouts" };

type AbandonedRow = {
  session_id: string;
  customer_name: string;
  customer_phone: string;
  zone_name: string;
  delivery_date: string;
  delivery_slot: string;
  items: OrderItem[];
  total_paise: number;
  status: string;
  customer_utr: string;
  created_at: string;
};

const statusText: Record<string, string> = {
  pending: "Left at payment",
  paid_claimed: "Paid claimed (verify)",
  expired: "Expired",
  abandoned: "Abandoned",
};

export default async function AbandonedCheckoutsPage() {
  const { auth } = await requireOrders();
  const { data, error } = await auth.rpc("taazivo_abandoned_checkouts", { p_limit: 150 });
  const rows = (data ?? []) as AbandonedRow[];

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Abandoned checkouts</h1>
          <p>Customers who reached UPI payment without a verified order yet.</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Link className="admin-secondary" href="/admin/orders">
            Back to orders
          </Link>
          <Link className="admin-primary" href="/admin/payments">
            Verify payments
          </Link>
        </div>
      </div>

      <section className="admin-card admin-table-panel">
        {error ? (
          <p role="alert" className="admin-table-empty">
            Could not load abandoned checkouts.
          </p>
        ) : !rows.length ? (
          <p className="admin-table-empty">No abandoned checkouts recorded.</p>
        ) : (
          <div className="catalog-admin-scroll">
            <table className="catalog-admin-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Area &amp; slot</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>UTR / Ref</th>
                  <th>Started (IST)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.session_id}>
                    <td>
                      <strong>{row.customer_name}</strong>
                      <small>{row.customer_phone}</small>
                    </td>
                    <td>
                      {row.zone_name}
                      <small>
                        {row.delivery_date} · {row.delivery_slot}
                      </small>
                    </td>
                    <td>
                      {(row.items ?? []).map((item) => (
                        <div key={item.variant_id}>
                          {item.product_name} ({item.pack_label}) × {item.quantity}
                        </div>
                      ))}
                    </td>
                    <td>
                      <strong>₹{money(row.total_paise / 100)}</strong>
                    </td>
                    <td>
                      <span
                        className="order-status-badge"
                        data-status={row.status === "paid_claimed" ? "ready_for_dispatch" : "cancelled"}
                      >
                        {statusText[row.status] ?? row.status}
                      </span>
                    </td>
                    <td>{row.customer_utr || "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{indiaDateTime(row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
