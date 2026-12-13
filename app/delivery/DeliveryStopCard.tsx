"use client";

import { useActionState, useEffect, useState } from "react";
import { MapPin,Phone } from "lucide-react";
import { advanceDelivery } from "@/app/admin/fulfillmentActions";
import { deliveryEvents,type DeliveryEvent,type DeliveryStop } from "@/lib/fulfillmentModel";
import { addressText,orderStatuses } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";

function allowed(stop:DeliveryStop,office:boolean):DeliveryEvent[] {
  switch(stop.status) {
    case "packed":return office?["ready_for_dispatch"]:[];
    case "ready_for_dispatch":return ["out_for_delivery",...(office||stop.last_event==="failed"||stop.last_event==="customer_unavailable"?["rescheduled" as const]:[])];
    case "out_for_delivery":return ["delivered","failed","customer_unavailable","rescheduled"];
    case "delivered":return stop.payment_status==="pending"?["cod_collected"]:[];
    default:return [];
  }
}

export function DeliveryStopCard({stop,office,initialRequest}:{stop:DeliveryStop;office:boolean;initialRequest:string}) {
  const [state,action,pending]=useActionState(advanceDelivery,{});
  const [request,setRequest]=useState(initialRequest);
  const [event,setEvent]=useState<DeliveryEvent|undefined>();
  const options=allowed(stop,office);
  const selected=event&&options.includes(event)?event:options[0];
  useEffect(()=>{if(state.success){setRequest(crypto.randomUUID());setEvent(undefined);}},[state]);
  const address=stop.address_snapshot;
  const mapTarget=address.latitude!=null&&address.longitude!=null?`${address.latitude},${address.longitude}`:addressText(address);
  const direction="https://www.google.com/maps/dir/?"+new URLSearchParams({api:"1",destination:mapTarget});
  const lastEvent=stop.last_event&&Object.hasOwn(deliveryEvents,stop.last_event)?deliveryEvents[stop.last_event as DeliveryEvent]:null;
  return <article className="fulfill-stop-card">
    <header><div><h2>{stop.order_number}</h2><p>{stop.zone_name} · {stop.delivery_slot}</p></div>
      <span className="fulfill-delivery-badge">{stop.delivery_sequence==null?"Unsequenced":`Stop ${stop.delivery_sequence}`}</span></header>
    <p><strong>{orderStatuses[stop.status]}</strong>{lastEvent&&<small>Latest update · {lastEvent}</small>}</p>
    <p><b>{address.full_name}</b><br/>{addressText(address)}</p>
    {address.instructions&&<p className="fulfill-delivery-instructions">{address.instructions}</p>}
    <p className="fulfill-cod"><b>₹{money(stop.total_paise/100)}</b><span>{stop.payment_status==="collected"?"Payment collected":"Cash on Delivery"}</span></p>
    <div className="fulfill-stop-tools">
      <a href={`tel:+91${address.phone}`}><Phone size={18}/>Call customer</a>
      <a href={direction} target="_blank" rel="noreferrer"><MapPin size={18}/>Directions</a>
    </div>
    {selected&&<form className="fulfill-stop-form" action={action}>
      <input name="order" type="hidden" value={stop.id}/><input name="request" type="hidden" value={request}/>
      <label>Delivery action<select name="event" value={selected} onChange={(e)=>setEvent(e.currentTarget.value as DeliveryEvent)}>
        {options.map((option)=><option key={option} value={option}>{deliveryEvents[option]}</option>)}
      </select></label>
      {["failed","customer_unavailable","rescheduled"].includes(selected)&&<label>Reason<textarea name="note" rows={2} maxLength={500} required/></label>}
      {stop.payment_status==="pending"&&(selected==="delivered"||selected==="cod_collected")&&<label>Cash received (₹){selected==="delivered"?" (optional)":""}
        <input name="cash" inputMode="decimal" type="number" min={0} step="0.01" placeholder={String(stop.total_paise/100)} required={selected==="cod_collected"}/></label>}
      <button className="home-button home-primary" disabled={pending}>{pending?"Updating…":deliveryEvents[selected]}</button>
    </form>}
    {state.error&&<p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.success&&<p role="status" className="site-dialog-message">{state.success}</p>}
  </article>;
}
