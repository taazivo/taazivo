"use server";
import {readAdminAccess} from "@/lib/adminData";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isCmsId } from "@/lib/cmsModel";
import { parsePaise } from "@/lib/catalogCsv";
import { isOrderStatus,validPin } from "@/lib/orderModel";
import { isoDay,orderActionAccess } from "@/lib/orderData";

type State={error?:string;success?:string};
const get=(form:FormData,key:string)=>String(form.get(key)??"").trim();
const rpcError=(error:{message:string;code?:string}) =>
  ["22023","42501","40001"].includes(error.code??"") ? error.message : "The change could not be saved. Check the entered details.";
function refreshOrders() {
  revalidatePath("/admin","layout");
  revalidatePath("/account/orders");
  revalidatePath("/api/delivery");
  revalidatePath("/checkout");
}
const parseOptional=(text:string)=>text?parsePaise(text):null;

export async function saveDeliveryZone(_:State,form:FormData):Promise<State> {
  const auth=await orderActionAccess();
  if (!auth) return {error:"Order management access required."};
  const id=get(form,"id");
  const name=get(form,"name"),city=get(form,"city"),state=get(form,"state");
  const fee=get(form,"fee"),minimum=get(form,"minimum"),threshold=get(form,"free_above"),cap=get(form,"capacity");
  const fee_paise=parsePaise(fee),minimum_paise=parsePaise(minimum),free_above_paise=parseOptional(threshold);
  let rules: import("@/lib/orderModel").DeliveryRule[];
  try {
    rules=JSON.parse(get(form,"rules"));
    if (!Array.isArray(rules)||rules.some(r=>!r||typeof r.pin!=="string"||typeof r.locality!=="string"||!r.locality.trim())) throw Error();
  } catch {return {error:"Select valid localities."};}
  if(!rules.length) return {error:"Select at least one locality."};
  const slots=[...new Set(get(form,"slots").split(/\r?\n/).map((line)=>line.trim()).filter(Boolean))];
  const holidays=get(form,"holidays").split(/[\s,]+/).filter(Boolean);
  const agent_ids=form.getAll("agents").filter(Boolean);
  if ((id&&!isCmsId(id)) || [name,city,state].some((value)=>!value||value.length>100) ||
    fee_paise===null || fee_paise>100000 || minimum_paise===null || minimum_paise>10000000 ||
    (threshold && (free_above_paise===null || free_above_paise>10000000)) ||
    (cap && (!/^\d{1,5}$/.test(cap)||Number(cap)<1||Number(cap)>10000)) ||
    rules.length<1 || rules.length>150 || rules.some(({pin,locality})=>!validPin(pin)||locality.length>100) ||
    !slots.length || slots.length>12 || slots.some((slot)=>slot.length>80) || holidays.some((date)=>!isoDay(date)) ||
    !agent_ids.every(isCmsId)) return {error:"Check the zone details, PIN codes, fees, capacity and dates."};
  const result=await auth.rpc("taazivo_save_zone",{target:id||null,entry:{
    name,city,state,fee_paise,minimum_paise,free_above_paise,capacity:cap?Number(cap):null,rules,slots,holidays,agent_ids,is_active:form.get("is_active")==="on",
  }});
  if(result.error)return {error:rpcError(result.error)};
  refreshOrders();
  if (!id && isCmsId(result.data)) redirect(`/admin/delivery-zones/${result.data}`);
  return {success:"Delivery zone saved."};
}

export async function updateOrders(_:State,form:FormData):Promise<State> {
  const auth=await orderActionAccess();
  if (!auth) return {error:"Order management access required."};
  const ids=[...new Set(form.getAll("orders"))];
  const status=get(form,"status"),agent=get(form,"agent_id"),zone=get(form,"zone_id"),sequence=get(form,"sequence");
  const notes=get(form,"notes");
  if(!ids.length||ids.length>100||!ids.every(isCmsId)||(status&&!isOrderStatus(status))||
    (agent&&agent!=="unassigned"&&!isCmsId(agent))||(zone&&!isCmsId(zone))||
    (sequence&&(!/^\d{1,7}$/.test(sequence)||Number(sequence)<1))||notes.length>2000) return {error:"Select valid orders and changes."};
  const change:Record<string,unknown>={};
  if(status)change.status=status;
  if(agent)change.agent_id=agent==="unassigned"?null:agent;
  if(zone)change.zone_id=zone;
  if(form.has("sequence"))change.delivery_sequence=sequence?Number(sequence):null;
  if(form.has("notes"))change.internal_notes=notes;
  if(!Object.keys(change).length)return {error:"Choose a change to apply."};
  const result=await auth.rpc("taazivo_change_orders",{p_orders:ids,p_change:change});
  if(result.error)return {error:rpcError(result.error)};
  refreshOrders();
  return {success:`Updated ${result.data} ${result.data===1?"order":"orders"}.`};
}

export async function assignArea(_:State,form:FormData):Promise<State> {
  const auth=await orderActionAccess();
  if(!auth)return {error:"Order management access required."};
  const zone=get(form,"zone"),day=isoDay(get(form,"day")),agent=get(form,"agent");
  if(!isCmsId(zone)||!day||!isCmsId(agent))return {error:"Select a delivery agent and date."};
  const result=await auth.rpc("taazivo_assign_area",{p_zone:zone,p_day:day,p_agent:agent});
  if(result.error)return {error:rpcError(result.error)};
  refreshOrders(); return {success:`Assigned ${result.data} orders for this delivery date.`};
}

export async function manageBatches(_:State,form:FormData):Promise<State> {
  const auth=await orderActionAccess();
  if(!auth)return {error:"Order management access required."};
  const zone=get(form,"zone");
  const day=isoDay(get(form,"day"));
  if(zone&&(!isCmsId(zone)||!day))return {error:"Select a valid delivery zone and date."};
  const result=await auth.rpc("taazivo_manage_batches",{p_zone:zone||null,p_day:day??null});
  if(result.error)return {error:rpcError(result.error)};
  refreshOrders();
  return {success:zone?"Delivery batch is ready.":`Closed ${result.data} due ${result.data===1?"batch":"batches"}.`};
}

export async function archiveRecord(_:State, form:FormData):Promise<State>{
 const auth=await orderActionAccess();
 const kind=get(form,"kind"), id=get(form,"id");
 if(!auth || !isCmsId(id) || !["order","zone"].includes(kind)) return {error:"Invalid record or permission."};
 const {error}=await auth.rpc("taazivo_archive",{p_kind:kind,p_id:id});
 if(error)return {error:rpcError(error)};
 refreshOrders();
 redirect(kind==="zone"?"/admin/delivery-zones":"/admin/orders");
}

export async function postalAreas(pin:string){
 if(!validPin(pin))return null;
 const auth=await orderActionAccess();
 if(!auth)return null;
 const {data,error}=await auth.from("taazivo_postal_areas").select("office,district,state").eq("pin",pin).order("office");
 return error ? null : data as {office:string;district:string;state:string}[];
}

export async function deferRequests(ids:string[],defer:boolean,_:import("@/lib/phase6").ActionState):Promise<import("@/lib/phase6").ActionState>{

  const viewer=await readAdminAccess();
  if(viewer.state!=="staff"||viewer.role!=="super_admin")return {error:"Owner required."};
  const {error}=await viewer.auth.rpc("taazivo_defer_requests",{p_tickets:ids,p_defer:defer});
  if(error)return {error:"Could not save the decision. Check the selected date range."};
  revalidatePath("/admin/area-demand");
  return {message:defer?"Deferred.":"Reopened."};
}

export async function addCustomerNote(customer:string,_:import("@/lib/phase6").ActionState,form:FormData):Promise<import("@/lib/phase6").ActionState>{
  const auth=await orderActionAccess();
  const request=get(form,"request"),body=get(form,"body");
  if(!auth||!isCmsId(customer)||!isCmsId(request)||!body||body.length>1200)return {error:"Check customer and note."};
  const {error}=await auth.rpc("taazivo_add_customer_note",{p_customer:customer,p_request:request,p_body:body});
  if(error)return {error:"Could not save this note."};
  revalidatePath("/admin/customers/"+customer);
  return {message:"Internal note saved."};
}

export async function dispatchSelection(_:State,form:FormData):Promise<State> {
  const auth=await orderActionAccess();
  if(!auth)return {error:"Order management access required."};
  const day=isoDay(get(form,"day"));
  const agent=get(form,"agent_id");
  const release=get(form,"release")==="yes";
  const rows=form.getAll("stops").map(value=>{
    const [id,status,assigned]=String(value).split("|");
    return {id,status,agent_id:assigned||null};
  });
  if(!day||(!agent&&!release)||(agent&&!isCmsId(agent)))return {error:"Choose a delivery agent or release the selected orders."};
  if(!rows.length||rows.length>100||rows.some(row=>!isCmsId(row.id)||!["packed","ready_for_dispatch"].includes(row.status)||
    (row.agent_id&&!isCmsId(row.agent_id))))return {error:"Select between 1 and 100 packed orders."};
  const {data,error}=await auth.rpc("taazivo_dispatch_selection",{p_day:day,p_rows:rows,p_agent:agent||null,p_release:release});
  if(error)return {error:rpcError(error)};
  refreshOrders();
  return {success:`Updated ${data} ${data===1?"order":"orders"}.`};
}
