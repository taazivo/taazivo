import "server-only";
import { cache } from "react";
import { addBuyerOrders, buyerPage, type BuyerOrder } from "./orderDirectory";
import type { requireOrders } from "./orderData";
import type { AddressSnapshot } from "./orderModel";

export type DirectoryFilters = { q?:string; area?:string; group?:string; page?:string };
export type DirectoryEntry = {
  id:string; created_at:string|null; name:string; phone:string; locality:string; pin:string;
  orders:number; paid:number; delivered:number; last_order:string|null;
};
type Directory = {
  source?: "orders";
  rows:DirectoryEntry[]; count:number; total:number|null; buyers:number; repeat:number; areas:string[];
  addresses:(AddressSnapshot & {id:string;is_default:boolean})[];
  tickets:{id:string;status:string;category:string}[]|null;
};
export function pageOf(value?:string){
  return value && /^[1-9]\d{0,4}$/.test(value) ? Number(value) : 1;
}
type OrderAuth = Awaited<ReturnType<typeof requireOrders>>["auth"];

// Share the scan across export pages only within the caller's request.
const readBuyers = cache(async (auth: OrderAuth, id?: string) => {
  const buyers = new Map<string, DirectoryEntry>();
  const size = 500;
  for (let offset = 0; ; offset += size) {
    let query = auth.from("taazivo_orders")
      .select("customer_id,address_snapshot,created_at,status,payment_status,total_paise")
      .eq("payment_status", "collected")
      .order("created_at", { ascending: false }).order("id")
      .range(offset, offset + size - 1);
    if (id) query = query.eq("customer_id", id);
    const { data, error } = await query.returns<BuyerOrder[]>();
    if (error) {
      console.error("Admin customer history", error.code);
      return null;
    }
    addBuyerOrders(buyers, data);
    if (data.length < size) return buyers;
  }
});

export async function directory(auth: OrderAuth, filters: DirectoryFilters, id?: string): Promise<Directory | null> {
  const {data,error}=await auth.rpc("taazivo_customer_directory",{
    p_query:typeof filters.q==="string"?filters.q.trim().slice(0,100):"",
    p_area:typeof filters.area==="string"?filters.area.slice(0,100):"",
    p_group:filters.group??"", p_page:pageOf(filters.page), p_id:id??null,
  });
  if (!error && data?.paid_only === true) return data as Directory;
  if (error && error.code !== "PGRST202" && error.code !== "42883") {
    console.error("Admin customer directory", error.code);
    return null;
  }
  const buyers = await readBuyers(auth, id);
  return buyers ? buyerPage(buyers, filters, pageOf(filters.page)) : null;
}
export function maskPhone(phone:string){
  return phone ? "•••• "+phone.slice(-4) : "—";
}
