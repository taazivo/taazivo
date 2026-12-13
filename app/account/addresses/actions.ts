"use server";

import { revalidatePath } from "next/cache";
import { storefrontAuth } from "@/lib/storefrontAuth";
import { isCmsId } from "@/lib/cmsModel";
import { validPin } from "@/lib/orderModel";

type State = { error?: string; success?: string };
export async function saveAddress(_: State, form: FormData): Promise<State> {
  const get = (name:string) => String(form.get(name) ?? "").trim();
  const id=get("id");
  const remove=get("operation")==="remove";
  if (id && !isCmsId(id)) return {error:"Select a valid address."};
  const entry=Object.fromEntries(["full_name","phone","house","building","street","landmark","locality","city","state","pin","kind","instructions"].map((key)=>[key,get(key)]));
  entry.phone=entry.phone.replace(/^\+91\s*/, "").replace(/[ -]/g,"");
  const lat=get("latitude"),lng=get("longitude");
  if (!remove && (!validPin(entry.pin) || !/^[6-9]\d{9}$/.test(entry.phone) ||
    !["Home","Work","Other"].includes(entry.kind) ||
    [entry.full_name,entry.house,entry.locality,entry.city,entry.state].some((field)=>!field || field.length>100) ||
    Object.values(entry).some((field)=>field.length>500) ||
    Boolean(lat)!==Boolean(lng) ||
    (lat && (!Number.isFinite(Number(lat)) || Math.abs(Number(lat))>90 || !Number.isFinite(Number(lng)) || Math.abs(Number(lng))>180))
  )) return {error:"Check the name, address, phone, PIN code and optional map coordinates."};
  const auth=await storefrontAuth();
  if (!auth) return {error:"The address service is unavailable."};
  const result=await auth.rpc("taazivo_save_address",{target:id||null,entry:{...entry,latitude:lat?Number(Number(lat).toFixed(6)):null,
    longitude:lng?Number(Number(lng).toFixed(6)):null,is_default:form.get("is_default")==="on"},remove});
  if (result.error) return {error:result.error.code==="42501"?"Sign in to manage addresses.":"Could not save the address. Check its details and try again."};
  revalidatePath("/account/addresses");
  revalidatePath("/checkout");
  return {success:remove?"Address removed.":"Address saved."};
}
