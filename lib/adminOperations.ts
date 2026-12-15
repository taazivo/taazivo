import "server-only";
import { cache } from "react";
import type { OrderStatus } from "./orderModel";
import type { storefrontAuth } from "./storefrontAuth";

type Auth = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;

type ScheduleRow = {zone_id:string;status:OrderStatus;n:number;unassigned:number;pending:number};

// The original schedule summary also counted unpaid orders. Use the
// manager's RLS-scoped orders until the prepaid summary has been installed.
async function paidRows(auth: Auth, day: string) {
  const rows: ScheduleRow[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await auth.from("taazivo_orders")
      .select("zone_id,status,ops:taazivo_order_ops(agent_id)")
      .eq("delivery_date", day).eq("payment_method", "upi").eq("payment_status", "collected")
      .is("archived_at", null).order("id").range(offset, offset + size - 1)
      .returns<{ zone_id: string; status: OrderStatus; ops: { agent_id: string | null } | null }[]>();
    if (error) {
      console.error("Admin paid orders", error.code);
      return null;
    }
    for (const order of data) {
      if (order.status === "cancelled" || order.status === "new") continue;
      const unassigned = !order.ops?.agent_id && !["delivered","replacement_requested"].includes(order.status);
      rows.push({ zone_id: order.zone_id, status: order.status, n: 1, unassigned: Number(unassigned), pending: 0 });
    }
    if (data.length < size) return rows;
  }
}

async function scheduleRows(auth: Auth, day: string, legacy: boolean) {
  if (legacy) return paidRows(auth, day);
  const { data, error } = await auth.rpc("taazivo_schedule_summary", { p_day: day });
  if (error?.code === "PGRST202") return paidRows(auth, day);
  return error || !Array.isArray(data) ? null : data;
}

export const readScheduledOperations = cache(async (auth: Auth, day: string, legacy: boolean) => {
  const data = await scheduleRows(auth, day, legacy);
  if (!data) return null;
  const zones = new Map<string, number>();
  const counts: Partial<Record<OrderStatus, number>> = {};
  let unassigned = 0;
  let pendingPaise = 0;
  let confirmed=0;
  for (const row of data as ScheduleRow[]) {
    counts[row.status]=(counts[row.status]??0)+row.n;
    if(row.status==="new") continue;
    confirmed+=row.n;
    zones.set(row.zone_id,(zones.get(row.zone_id)??0)+row.n);
    unassigned+=row.unassigned;
    pendingPaise+=row.pending;
  }
  const count = (status: OrderStatus) => counts[status] ?? 0;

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
