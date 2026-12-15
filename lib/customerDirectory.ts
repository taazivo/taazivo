import "server-only";
import type { requireOrders } from "./orderData";
import type { AddressSnapshot } from "./orderModel";

export type DirectoryFilters = { q?:string; area?:string; group?:string; page?:string };
export type DirectoryEntry = {
  id:string; created_at:string; name:string; phone:string; locality:string; pin:string;
  orders:number; paid:number; delivered:number; last_order:string|null;
};
type Directory = {
  rows:DirectoryEntry[]; count:number; total:number; buyers:number; repeat:number; areas:string[];
  addresses:(AddressSnapshot & {id:string;is_default:boolean})[];
  tickets:{id:string;status:string;category:string}[]|null;
};
export function pageOf(value?:string){
  return value && /^[1-9]\d{0,4}$/.test(value) ? Number(value) : 1;
}
export async function directory(auth:Awaited<ReturnType<typeof requireOrders>>["auth"], filters:DirectoryFilters, id?:string){
  const {data,error}=await auth.rpc("taazivo_customer_directory",{
    p_query:typeof filters.q==="string"?filters.q.trim().slice(0,100):"",
    p_area:typeof filters.area==="string"?filters.area.slice(0,100):"",
    p_group:filters.group??"", p_page:pageOf(filters.page), p_id:id??null,
  });
  return error ? null : data as Directory;
}
export function maskPhone(phone:string){
  return phone ? "•••• "+phone.slice(-4) : "—";
}
