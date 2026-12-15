import { isCmsId } from "@/lib/cmsModel";
import { Archive } from "../../../Archive";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readAgents,readZones,requireOrders } from "@/lib/orderData";
import { DeliveryCoverage } from "../../../DeliveryCoverage";
import { ZoneForm } from "../../../OrderForms";

export default async function ZoneEditorPage({params}:{params:Promise<{id:string}>}) {
  const {auth}=await requireOrders();
  const {id}=await params;
  if(id!=="new"&&!isCmsId(id))notFound();
  const [zones,agents]=await Promise.all([id==="new"?{error:null,data:[]}:readZones(auth,true,id),readAgents(auth)]);
  if (zones.error || agents.error) return <p role="alert">Zone details could not be loaded.</p>;
  const zone=zones.data.find((entry)=>entry.id===id);
  if (id!=="new" && !zone) notFound();
  return <>
    <Link className="cms-back" href="/admin/delivery-zones">← Delivery zones</Link>
    <div className="admin-page-heading"><div><h1>{zone?.name??"Add delivery zone"}</h1></div></div>
    <ZoneForm key={id} zone={zone} agents={agents.data}/>
    {zone && <DeliveryCoverage />}
    {zone && <Archive kind="zone" id={zone.id}/>}
  </>;
}
