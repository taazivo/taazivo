import Link from "next/link";
import { orderStatuses,type DeliveryAgent,type DeliveryZone,type Order } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";

export function OrderTable({orders,zones,agents,selectable=false}:{orders:Order[];zones:DeliveryZone[];agents:DeliveryAgent[];selectable?:boolean}) {
  if (!orders.length) return <p>No orders match this view.</p>;
  const zoneNames=new Map(zones.map(({id,name})=>[id,name]));
  const agentNames=new Map(agents.map(({id,name})=>[id,name]));
  return <div className="catalog-admin-scroll"><table className="catalog-admin-table order-admin-table">
    <thead><tr>{selectable&&<th className="order-no-print"><span className="admin-visually-hidden">Select order</span></th>}<th>Order</th><th>Customer</th><th>Zone / PIN</th><th>Delivery</th><th>Status</th><th>Payment</th><th>Agent</th><th>Total</th></tr></thead>
    <tbody>{orders.map((order)=><tr key={order.id}>
      {selectable&&<td className="order-no-print"><input type="checkbox" name="orders" value={order.id} aria-label={`Select ${order.order_number}`}/></td>}
      <td><Link className="admin-text-link" href={`/admin/orders/${order.id}`}>{order.order_number}</Link></td>
      <td>{order.address_snapshot.full_name}<small>{order.address_snapshot.phone}</small></td>
      <td>{zoneNames.get(order.zone_id)??order.address_snapshot.locality}<small>{order.address_snapshot.pin}</small></td>
      <td>{order.delivery_date}<small>{order.delivery_slot}</small></td>
      <td><span className="admin-status-pill" data-active={["confirmed", "packed", "delivered"].includes(order.status)}>{orderStatuses[order.status]}</span></td>
      <td><span className="admin-status-pill" data-active={order.payment_status === "collected"}>{order.payment_status}</span></td>
      <td>{agentNames.get(order.ops?.agent_id??"")??"Unassigned"}</td><td>₹{money(order.total_paise/100)}</td>
    </tr>)}</tbody>
  </table></div>;
}
