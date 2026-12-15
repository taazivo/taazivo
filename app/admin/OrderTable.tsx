import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { orderStatuses, type DeliveryAgent, type DeliveryZone, type Order } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";

const shortStatus: Partial<Record<keyof typeof orderStatuses, string>> = {
  new: "New",
  ready_for_packing: "Packing",
  ready_for_dispatch: "Dispatch",
};

const paymentLabel: Record<Order["payment_status"], string> = {
  collected: "Paid",
  pending: "Pending",
  cancelled: "Cancelled",
};

export function OrderTable({
  orders,
  zones,
  agents,
  selectable = false,
}: {
  orders: Order[];
  zones: DeliveryZone[];
  agents: DeliveryAgent[];
  selectable?: boolean;
}) {
  if (!orders.length) return <p className="admin-table-empty">No orders match this view.</p>;
  const zoneNames = new Map(zones.map(({ id, name }) => [id, name]));
  const agentNames = new Map(agents.map(({ id, name }) => [id, name]));

  return (
    <div className="catalog-admin-scroll">
      <table className="catalog-admin-table order-admin-table">
        <thead>
          <tr>
            {selectable && (
              <th className="order-no-print">
                <span className="admin-visually-hidden">Select order</span>
              </th>
            )}
            <th>Order ID</th>
            <th>Customer</th>
            <th>Area</th>
            <th>Delivery slot</th>
            <th>Status</th>
            <th>Payment</th>
            <th>Agent</th>
            <th>Total</th>
            <th className="order-no-print">Actions</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              {selectable && (
                <td className="order-no-print">
                  <input type="checkbox" name="orders" value={order.id} aria-label={`Select ${order.order_number}`} />
                </td>
              )}
              <td>
                <Link className="admin-text-link" href={`/admin/orders/${order.id}`}>
                  {order.order_number}
                </Link>
              </td>
              <td>
                <strong>{order.address_snapshot.full_name}</strong>
                <small>{order.address_snapshot.phone}</small>
              </td>
              <td>{zoneNames.get(order.zone_id) ?? order.address_snapshot.locality}</td>
              <td>
                {order.delivery_date}
                <small>{order.delivery_slot}</small>
              </td>
              <td>
                <span className="order-status-badge" data-status={order.status}>
                  {shortStatus[order.status] ?? orderStatuses[order.status]}
                </span>
              </td>
              <td>
                <span className="order-pay-badge" data-payment={order.payment_status}>
                  {paymentLabel[order.payment_status] ?? order.payment_status}
                </span>
              </td>
              <td>{agentNames.get(order.ops?.agent_id ?? "") ?? "Unassigned"}</td>
              <td>
                <strong>₹{money(order.total_paise / 100)}</strong>
              </td>
              <td className="order-no-print">
                <Link className="admin-icon-button" href={`/admin/orders/${order.id}`} aria-label={`Manage ${order.order_number}`}>
                  <MoreHorizontal size={16} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
