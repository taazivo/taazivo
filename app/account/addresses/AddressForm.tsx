"use client";

import { useActionState, useEffect, useState } from "react";
import { NavigationLink } from "@/components/NavigationLink";
import {LocalityFields} from "@/components/LocalityFields";
import type { Address } from "@/lib/orderModel";
import { saveAddress } from "./actions";

const fields = [
  ["full_name","Full name","name",100],["phone","Mobile number","tel",18],["house","House or flat no.","address-line1",100],
  ["building","Building or society","address-line2",120],["street","Street","address-line3",120],["landmark","Landmark","off",120],
] as const;
const required=new Set(["full_name","phone","house"]);
export function AddressForm({ address, fromCheckout }: { address?:Address; fromCheckout?:boolean }) {
  const [state,action,pending]=useActionState(saveAddress,{});
  const [revision,setRevision]=useState(0);
  const [ready,setReady]=useState(false);
  const [open,setOpen]=useState(!address);
  useEffect(()=>{ if(state.success){if(address)setOpen(false);else setRevision(n=>n+1);} },[state,address]);
  return <section className="profile-card order-address-card">
    {address && <div className="order-address-heading">
      <div><h2>{address.kind}{address.is_default ? " · Default" : ""}</h2><p>{address.full_name} · {address.phone}</p>
      <p>{address.house}, {address.locality}, {address.city} {address.pin}</p></div>
      {fromCheckout && !open && address.locality_id && <NavigationLink className="home-button home-primary" href={"/checkout?address="+address.id}>Use this address</NavigationLink>}
      <button className="home-button home-secondary" type="button" aria-expanded={open} onClick={()=>{setReady(false);setOpen(!open);}}>{open ? "Close" : "Edit address"}</button>
    </div>}
    {open && <form key={revision} className="account-form order-address-form" action={action} onReset={e=>e.preventDefault()}>
      {!address && <h2>Add a delivery address</h2>}
      {fromCheckout && <input type="hidden" name="from" value="checkout"/>}
      <input name="id" type="hidden" value={address?.id ?? ""}/>
      <div className="order-field-grid">
        <LocalityFields address={address} onReadyChange={setReady}/>
        {fields.map(([key,label,complete,max])=><label key={key}>{label}<input name={key} defaultValue={address?.[key] ?? ""}
          autoComplete={complete} inputMode={key==="phone"?"numeric":undefined} maxLength={max} required={required.has(key)}/></label>)}
        <label>Address type<select name="kind" defaultValue={address?.kind ?? "Home"}><option>Home</option><option>Work</option><option>Other</option></select></label>
        <label className="order-checkbox"><input type="checkbox" name="is_default" defaultChecked={address?.is_default}/>Use as default address</label>
      </div>
      <label>Delivery instructions<textarea name="instructions" rows={2} maxLength={500} defaultValue={address?.instructions ?? ""}/></label>
      <div className="order-inline">
        <button className="home-button home-primary" disabled={pending||!ready}>{pending?"Saving…":"Save address"}</button>
        {address && <button className="home-button home-secondary" type="submit" name="operation" value="remove"
          formNoValidate disabled={pending} onClick={(event)=>{if(!window.confirm("Remove this saved address?")) event.preventDefault();}}>Remove</button>}
      </div>
    </form>}
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.success && <p role="status" className="site-dialog-message">{state.success}</p>}
  </section>;
}
