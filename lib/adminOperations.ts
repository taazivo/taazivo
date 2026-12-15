import "server-only";
import { cache } from "react";
import type { OrderStatus } from "./orderModel";
import type { storefrontAuth } from "./storefrontAuth";

type Auth = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;

type ScheduleRow = {zone_id:string;status:OrderStatus;n:number;unassigned:number;pending:number};

export const readScheduledOperations = cache(async (auth: Auth, day: string) => {
  const {data,error}=await auth.rpc("taazivo_schedule_summary",{p_day:day});
  if(error||!Array.isArray(data)) return null;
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
