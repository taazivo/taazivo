import Link from "next/link";
import { StockForm } from "../../FulfillmentForms";
import { readInventory,readMovements,requireFulfillment } from "@/lib/fulfillmentData";
import { stockReasons } from "@/lib/fulfillmentModel";
import { isCmsId } from "@/lib/cmsModel";
import { indiaDateTime } from "@/lib/adminTime";

export const metadata={title:"Inventory"};
export default async function InventoryPage({searchParams}:{searchParams:Promise<{variant?:string;q?:string;availability?:string;page?:string}>}) {
  const {auth}=await requireFulfillment("procurement");
  const query=await searchParams;
  const variant=isCmsId(query.variant)?query.variant:undefined;
  const page=/^[1-9]\d{0,3}$/.test(query.page??"")?Number(query.page):1;
  const [inventory,movements]=await Promise.all([readInventory(auth),readMovements(auth,variant,page)]);
  const low=(stock:number|null,threshold:number)=>stock!==null&&stock<=threshold;
  const search=typeof query.q==="string"?query.q.trim().toLowerCase():"";
  const visible=inventory.data.filter((item)=>[item.name,item.sku,item.category].some((text)=>text.toLowerCase().includes(search))&&
    (query.availability!=="low"||low(item.stock,item.low_stock_threshold))&&(query.availability!=="out"||item.stock===0||!item.active));
  const pack=inventory.data.find((item)=>item.id===variant);
  const label=new Map(inventory.data.map((item)=>[item.id,`${item.name} · ${item.label}`]));
  const href=(next:number)=>"/admin/inventory?"+new URLSearchParams({...variant?{variant}:{},page:String(next)});
  return <>
    <div className="admin-page-heading"><div><h1>Inventory</h1><p>Available packs, reservations, stock counts and losses.</p></div>
      <Link className="admin-secondary" href="/admin/procurement">Procurement</Link></div>
    {pack&&<StockForm key={pack.id} pack={pack}/>}
    <form className="admin-card catalog-admin-toolbar admin-data-status">
      <label>Search produce or SKU<input name="q" type="search" defaultValue={query.q??""}/></label>
      <label>Stock filter<select name="availability" defaultValue={query.availability??""}>
        <option value="">All packs</option><option value="low">Low stock</option><option value="out">Unavailable</option></select></label>
      <button className="admin-primary">Apply</button>
    </form>
    <section className="admin-card catalog-admin-scroll admin-data-status">
      {inventory.error?<p role="alert">Inventory could not be loaded.</p>:<table className="catalog-admin-table">
        <thead><tr><th>Product / pack</th><th>Available</th><th>Reserved</th><th>Awaiting stock</th><th>Purchased</th><th>Packed</th><th>Sold</th><th>Preorders / day</th></tr></thead>
        <tbody>{visible.map((item)=><tr key={item.id}>
          <td><Link href={`/admin/inventory?variant=${item.id}`} className="admin-text-link">{item.name} · {item.label}</Link><small>{item.sku}{item.active?"":" · Inactive"}</small></td>
          <td>{item.stock??"Untracked"}{low(item.stock,item.low_stock_threshold)&&<small className="pricing-rise">{item.stock===0?"Out of stock":"Low stock"}</small>}</td>
          <td>{item.reserved}</td><td>{item.awaiting_stock}</td><td>{item.purchased}</td><td>{item.packed}</td><td>{item.sold}</td>
          <td>{item.stock===null?(item.preorder_capacity??"No cap"):"—"}</td>
        </tr>)}</tbody>
      </table>}
      {!inventory.error&&!visible.length&&<p>No packs match this filter.</p>}
    </section>
    <section className="admin-card catalog-admin-scroll admin-data-status">
      <h2>{pack?`Stock movements · ${pack.name} ${pack.label}`:"Stock movements"}</h2>
      {movements.error?<p role="alert">Stock movements could not be loaded.</p>:movements.data.length?<table className="catalog-admin-table">
        <thead><tr><th>Recorded (IST)</th><th>Product</th><th>Movement</th><th>Packs</th><th>Balance</th><th>Reference</th></tr></thead>
        <tbody>{movements.data.map((item)=><tr key={item.id}>
          <td>{indiaDateTime(item.recorded_at)}</td><td>{label.get(item.variant_id)??"—"}</td>
          <td>{stockReasons[item.reason]??item.reason}</td><td>{item.packs}</td>
          <td>{item.stock_before==null&&item.stock_after==null?"—":`${item.stock_before??"Untracked"} → ${item.stock_after??"Untracked"}`}</td>
          <td>{item.order_id?<Link className="admin-text-link" href={`/admin/orders/${item.order_id}`}>Order</Link>:item.reference||"—"}</td>
        </tr>)}</tbody>
      </table>:<p>No movements recorded for this view.</p>}
      <div className="catalog-admin-toolbar">
        {page>1&&<Link className="admin-secondary" href={href(page-1)}>Previous</Link>}
        {(movements.count??0)>page*50&&<Link className="admin-secondary" href={href(page+1)}>Next</Link>}
      </div>
    </section>
  </>;
}
