import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrders } from "@/lib/orderData";
import { isCmsId } from "@/lib/cmsModel";
import { PrintSheet } from "../../../OrderForms";

export default async function BatchPage({params}:{params:Promise<{id:string}>}) {
  const {auth}=await requireOrders();
  const {id}=await params;
  if(!isCmsId(id))notFound();
  const [batch,items]=await Promise.all([
    auth.from("taazivo_delivery_batches").select("id,delivery_date,closed_at,zone:taazivo_delivery_zones(name)").eq("id",id)
      .maybeSingle<{id:string;delivery_date:string;closed_at:string|null;zone:{name:string}|null}>(),
    auth.from("taazivo_batch_requirements").select("variant_id,product_name,pack_label,packs").eq("batch_id",id).gt("packs",0).order("product_name"),
  ]);
  if(batch.error||items.error)return <p role="alert">Could not load this batch.</p>;
  if(!batch.data)notFound();
  return <>
    <Link className="cms-back order-no-print" href="/admin/delivery-batches">← Delivery batches</Link>
    <div className="admin-page-heading"><div><h1>{batch.data.zone?.name??"Delivery batch"}</h1>
      <p>Delivery {batch.data.delivery_date} · {batch.data.closed_at?"Closed":"Open"}</p></div>
      <div className="catalog-admin-toolbar order-no-print">
        <Link className="admin-secondary" href={`/admin/orders?batch=${id}`}>View batch orders</Link>
        <PrintSheet label="Print requirements"/>
      </div></div>
    <section className="admin-card catalog-admin-scroll"><h2>Procurement requirements</h2>
      {items.data.length?<table className="catalog-admin-table"><thead><tr><th>Product</th><th>Pack</th><th>Required packs</th></tr></thead>
        <tbody>{items.data.map((item)=><tr key={item.variant_id}><td>{item.product_name}</td><td>{item.pack_label}</td><td>{item.packs}</td></tr>)}</tbody></table>:
        <p>{batch.data.closed_at?"No confirmed items in this batch.":"Requirements are calculated when this batch closes."}</p>}
    </section>
  </>;
}
