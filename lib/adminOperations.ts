import "server-only";
import { cache } from "react";
import type { OrderStatus } from "./orderModel";
import type { storefrontAuth } from "./storefrontAuth";

type Auth = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;

type ScheduledOrder = {
  id: string;
  zone_id: string;
  status: OrderStatus;
  payment_status: string;
  total_paise: number;
  ops: { agent_id: string | null } | null;
};

export const readScheduledOperations = cache(async (auth: Auth, day: string) => {
  const orders: ScheduledOrder[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await auth.from("taazivo_orders")
      .select("id,zone_id,status,payment_status,total_paise,ops:taazivo_order_ops(agent_id)")
      .eq("delivery_date", day).neq("status", "cancelled").order("id")
      .range(offset, offset + pageSize - 1).returns<ScheduledOrder[]>();
    if (error) return null;
    orders.push(...data);
    if (data.length < pageSize) break;
  }

  const zones = new Map<string, number>();
  const counts: Partial<Record<OrderStatus, number>> = {};
  let unassigned = 0;
  let pendingPaise = 0;
  for (const order of orders) {
    counts[order.status] = (counts[order.status] ?? 0) + 1;
    if (order.status === "new") continue;
    zones.set(order.zone_id, (zones.get(order.zone_id) ?? 0) + 1);
    if (order.status === "delivered" || order.status === "replacement_requested") continue;
    if (!order.ops?.agent_id) unassigned++;
    if (order.payment_status === "pending") pendingPaise += order.total_paise;
  }
  const count = (status: OrderStatus) => counts[status] ?? 0;
  const confirmed = orders.length - count("new");
  const delivered = count("delivered") + count("replacement_requested");
  const dispatched = delivered + count("out_for_delivery");
  const packed = dispatched + count("packed") + count("ready_for_dispatch");
  const readyToPack = count("ready_for_packing");
  return {
    zones, confirmed, delivered, dispatched, packed, readyToPack, unassigned, pendingPaise,
    awaitingConfirmation: count("new"),
    procured: packed + readyToPack,
    awaitingProcurement: count("confirmed") + count("procurement_pending"),
  };
});

export type ScheduledOperations = NonNullable<Awaited<ReturnType<typeof readScheduledOperations>>>;
