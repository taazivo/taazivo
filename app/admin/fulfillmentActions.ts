"use server";

import { revalidatePath } from "next/cache";
import { fulfillmentActionAccess } from "@/lib/fulfillmentData";
import { isCmsId } from "@/lib/cmsModel";
import { parsePaise } from "@/lib/catalogCsv";
import { isoDay } from "@/lib/orderData";
import { deliveryEvents } from "@/lib/fulfillmentModel";

type State={error?:string;success?:string};
const get=(form:FormData,key:string)=>String(form.get(key)??"").trim();
const integer=(value:string)=>/^\d{1,7}$/.test(value)?Number(value):null;
const failure=(error:{code?:string;message:string})=>["22023","40001","42501"].includes(error.code??"")?error.message:
  error.code==="23505"?"That record already exists.":"The change could not be saved. Check the details and try again.";
function refresh() {
  revalidatePath("/admin","layout");
  revalidatePath("/delivery");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/account/orders");
}

export async function adjustStock(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("procurement");
  if(!viewer)return {error:"Inventory access required."};
  const id=get(form,"variant"),mode=get(form,"mode"),note=get(form,"note");
  const threshold=integer(get(form,"threshold")),cap=get(form,"preorder"),capacity=cap?integer(cap):null,amount=integer(get(form,"packs"));
  if(!isCmsId(id)||!["settings","count","damage","waste","addition","untracked"].includes(mode)||threshold===null||threshold>100000||
    (cap&&(capacity===null||capacity>100000))||(!["settings","untracked"].includes(mode)&&amount===null)||note.length>500)return {error:"Check the stock quantities and settings."};
  const result=await viewer.auth.rpc("taazivo_adjust_stock",{p_variant:id,p_entry:{mode,packs:amount,low_stock_threshold:threshold,preorder_capacity:capacity,note}});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Stock updated."};
}

export async function saveSupplier(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("procurement");
  if(!viewer)return {error:"Procurement access required."};
  const id=get(form,"supplier"),name=get(form,"name"),phone=get(form,"phone"),notes=get(form,"notes");
  if((id&&!isCmsId(id))||!name||name.length>120||phone.length>25||notes.length>600)return {error:"Check the supplier name and contact details."};
  const result=await viewer.auth.rpc("taazivo_save_supplier",{p_id:id||null,p_entry:{name,phone,notes,active:form.get("active")==="on"}});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Supplier saved."};
}

export async function saveWastage(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("procurement");
  if(!viewer)return {error:"Procurement access required."};
  const id=get(form,"product"),raw=get(form,"wastage"),bps=parsePaise(raw);
  if(!isCmsId(id)||bps===null||bps>10000)return {error:"Enter a wastage allowance from 0 to 100 percent."};
  const result=await viewer.auth.rpc("taazivo_set_wastage",{p_product:id,p_bps:bps});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Wastage allowance saved."};
}

export async function receivePurchase(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("procurement");
  if(!viewer)return {error:"Procurement access required."};
  const request=get(form,"request"),variant=get(form,"variant"),supplier=get(form,"supplier"),day=isoDay(get(form,"day"));
  const packs=integer(get(form,"packs")),unusable=integer(get(form,"unusable")),cost=parsePaise(get(form,"cost"));
  if(![request,variant,supplier].every(isCmsId)||!day||packs===null||packs<1||unusable===null||unusable>packs||cost===null)
    return {error:"Check the supplier, quantity, unusable packs and actual purchase cost."};
  const result=await viewer.auth.rpc("taazivo_receive_purchase",{p_request:request,p_variant:variant,p_supplier:supplier,p_day:day,p_packs:packs,p_unusable:unusable,p_cost:cost});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Purchase receipt recorded."};
}

export async function savePacking(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("packing");
  if(!viewer)return {error:"Packing access required."};
  const order=get(form,"order");
  const ids=form.getAll("pack");
  if(!isCmsId(order)||!ids.length||ids.length>100||!ids.every(isCmsId))return {error:"Choose the items to pack."};
  const lines=ids.map((id)=>({variant_id:id,packed_quantity:integer(get(form,`quantity.${id}`)),quality:get(form,`quality.${id}`),issue:get(form,`issue.${id}`)}));
  if(lines.some((line)=>line.packed_quantity===null||!["pending","passed","rejected"].includes(line.quality)||line.issue.length>500))
    return {error:"Check the packed quantities and quality checks."};
  const finish=get(form,"operation")==="finish";
  if(finish&&form.get("checked")!=="on")return {error:"Review quality and quantity before completing."};
  const kept=await viewer.auth.rpc("taazivo_save_packing",{p_order:order,p_lines:lines,p_finish:finish});
  if(kept.error)return {error:failure(kept.error)};
  refresh();
  return {success:finish?"Order packed.":"Packing checklist saved."};
}

export async function approveShortage(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("dispatch");
  if(!viewer)return {error:"Order Manager approval required."};
  const order=get(form,"order"),pack=get(form,"pack"),quantity=integer(get(form,"quantity")),issue=get(form,"issue");
  if(!isCmsId(order)||!isCmsId(pack)||quantity===null||!issue||issue.length>500)return {error:"Review the current packing issue."};
  const result=await viewer.auth.rpc("taazivo_approve_shortage",{p_order:order,p_variant:pack,p_quantity:quantity,p_issue:issue});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Quantity adjustment approved. After packing, reconcile the difference in Refunds."};
}

export async function saveAgent(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("dispatch");
  if(!viewer)return {error:"Dispatch access required."};
  const id=get(form,"agent"),email=get(form,"email"),zones=form.getAll("zones");
  if((id&&!isCmsId(id))||(!id&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254))||!zones.every(isCmsId))
    return {error:"Use an existing confirmed Taazivo email and valid zones."};
  const result=await viewer.auth.rpc("taazivo_save_agent",{p_id:id||null,p_email:email||null,p_available:form.get("available")==="on",p_zones:zones});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Delivery agent saved."};
}

export async function advanceDelivery(_:State,form:FormData):Promise<State> {
  const viewer=await fulfillmentActionAccess("delivery");
  if(!viewer)return {error:"Delivery access required."};
  const order=get(form,"order"),request=get(form,"request"),event=get(form,"event"),note=get(form,"note");
  if(!isCmsId(order)||!isCmsId(request)||!Object.hasOwn(deliveryEvents,event)||note.length>500)
    return {error:"Check the delivery action and reason."};
  const result=await viewer.auth.rpc("taazivo_delivery_step",{p_order:order,p_request:request,p_event:event,p_note:note,p_cash:null});
  if(result.error)return {error:failure(result.error)};
  refresh();return {success:"Delivery updated."};
}
