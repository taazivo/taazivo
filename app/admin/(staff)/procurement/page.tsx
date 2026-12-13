import { randomUUID } from "node:crypto";
import Link from "next/link";
import { businessDay } from "@/lib/catalogAdmin";
import { isCmsId } from "@/lib/cmsModel";
import { isoDay } from "@/lib/orderData";
import { readInventory,readProcurement,readProcurementZones,readReceipts,readSuppliers,requireFulfillment } from "@/lib/fulfillmentData";
import { baseQuantity,type ProcurementLine } from "@/lib/fulfillmentModel";
import { money } from "@/lib/storefrontCatalog";
import { PrintSheet } from "../../OrderForms";
import { PurchaseExport,ReceiptForm,SupplierForm,WastageForm } from "../../FulfillmentForms";

export const metadata={title:"Procurement"};
const rupees=(paise:number|null)=>paise==null?"—":`₹${money(paise/100)}`;

export default async function ProcurementPage({searchParams}:{searchParams:Promise<{day?:string;zone?:string;view?:string;supplier?:string}>}) {
  const {auth}=await requireFulfillment("procurement");
  const query=await searchParams;
  const day=isoDay(query.day)??businessDay(new Date(Date.now()+86400000));
  const view=["category","area","supplier"].includes(query.view??"")?query.view:"overall";
  const zone=view==="area"&&isCmsId(query.zone)?query.zone:undefined;
  const supplierId=isCmsId(query.supplier)?query.supplier:undefined;
  const [plan,stock,suppliers,receipts,zones]=await Promise.all([
    readProcurement(auth,day,zone),readInventory(auth),readSuppliers(auth),readReceipts(auth,day),readProcurementZones(auth),
  ]);
  if(plan.error||stock.error||suppliers.error||receipts.error||zones.error)return <p role="alert">Procurement data could not be loaded.</p>;
  const items=new Map(stock.data.map((item)=>[item.id,item]));
  const vendors=new Map(suppliers.data.map((supplier)=>[supplier.id,supplier.name]));
  const grouped=new Map<string,ProcurementLine[]>();
  for(const line of plan.data) {
    const key=view==="category"?line.category:zone?zones.data.find(({id})=>id===zone)?.name??"Area requirements":"Consolidated purchase list";
    const list=grouped.get(key);
    if(list)list.push(line);else grouped.set(key,[line]);
  }
  const received=(supplierId?receipts.data.filter((receipt)=>receipt.supplier_id===supplierId):receipts.data);
  const vendorGroups=new Map<string,typeof received>();
  for(const receipt of received) {
    const key=vendors.get(receipt.supplier_id)??"Supplier";
    const list=vendorGroups.get(key);
    if(list)list.push(receipt);else vendorGroups.set(key,[receipt]);
  }
  return <>
    <div className="admin-page-heading"><div><h1>Procurement</h1><p>Purchase requirements for confirmed orders in closed delivery batches.</p></div>
      <div className="catalog-admin-toolbar order-no-print"><PrintSheet label="Print purchase list"/><PurchaseExport rows={plan.data} day={day}/>
        <Link href="/admin/inventory" className="admin-secondary">Inventory</Link></div></div>
    <form className="admin-card catalog-admin-toolbar order-no-print">
      <label>Delivery date<input type="date" name="day" defaultValue={day} required/></label>
      <label>View<select name="view" defaultValue={view}>
        <option value="overall">Overall purchase list</option><option value="category">Category-wise</option>
        <option value="area">Area-wise</option><option value="supplier">Supplier-wise</option>
      </select></label>
      <label>Area (area-wise view)<select name="zone" defaultValue={zone??""}><option value="">All areas</option>{zones.data.map((z)=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
      <label>Supplier (receipt filter)<select name="supplier" defaultValue={supplierId??""}><option value="">All suppliers</option>
        {suppliers.data.map(({id,name})=><option value={id} key={id}>{name}</option>)}</select></label>
      <button className="admin-primary">Apply</button>
    </form>
    {view!=="supplier"&&(!grouped.size?<section className="admin-card admin-data-status"><p>No confirmed requirements in closed batches for {day}.</p></section>:
      [...grouped].map(([heading,lines])=><section className="admin-card admin-data-status catalog-admin-scroll" key={heading}>
        <h2>{heading} · {day}</h2>
        {zone&&<p>Available stock is shared across areas. Use the consolidated list to place purchases.</p>}
        <table className="catalog-admin-table fulfill-procurement-table"><thead><tr><th>Product</th><th>Required</th><th>Reserved</th><th>Usable available</th><th>To purchase</th>
          <th>Estimated cost</th><th>Usable received</th><th>Actual cost</th><th>Shortage</th><th>Status</th></tr></thead>
          <tbody>{lines.map((line)=>{
            const qty=(value:number)=>baseQuantity(value,line.base_unit);
            return <tr key={`${line.product_id}:${line.base_unit}`}>
              <td><b>{line.name}</b><small>{line.category}</small><details className="order-no-print"><summary>Wastage {line.wastage_bps/100}%</summary><WastageForm line={line}/></details></td>
              <td>{qty(line.required)}</td><td>{qty(line.reserved)}</td><td>{qty(line.available)}</td><td>{qty(line.purchase_required)}</td>
              <td>{rupees(line.estimated_cost)}</td><td>{zone?"—":qty(line.purchased)}</td><td>{zone?"—":rupees(line.actual_cost)}</td>
              <td>{qty(line.shortage)}</td><td>{line.shortage>0?"Shortage":line.purchase_required>0?"Allowance to buy":"Covered"}</td>
            </tr>;
          })}</tbody></table>
      </section>))}
    <section className="admin-card admin-data-status catalog-admin-form">
      <h2>Purchase receipts · {day}</h2>
      {!received.length&&<p>No receipts for this selection.</p>}
      {[...vendorGroups].map(([vendor,list])=><div className="catalog-admin-scroll" key={vendor}>
        <h3>{vendor}</h3><table className="catalog-admin-table">
          <thead><tr><th>Received</th><th>Product / pack</th><th>Actual packs</th><th>Unusable packs</th><th>Usable quantity</th><th>Actual cost</th></tr></thead>
          <tbody>{list.map((receipt)=><tr key={receipt.id}>
            <td>{receipt.receive_date}</td><td>{items.get(receipt.variant_id)?.name} · {items.get(receipt.variant_id)?.label}</td><td>{receipt.packs}</td>
            <td>{receipt.unusable_packs}</td><td>{baseQuantity(receipt.usable_base,receipt.base_unit)}</td><td>{rupees(receipt.cost_paise)}</td>
          </tr>)}</tbody></table>
      </div>)}
    </section>
    <ReceiptForm key={day} day={day} initialRequest={randomUUID()} packs={stock.data} suppliers={suppliers.data}/>
    <section className="admin-card admin-data-status catalog-admin-form order-no-print">
      <h2>Suppliers</h2>
      {suppliers.data.map((supplier)=><details key={supplier.id}><summary>{supplier.name}{supplier.active?"":" · Inactive"}</summary><SupplierForm supplier={supplier}/></details>)}
      <details><summary>Add supplier</summary><SupplierForm/></details>
    </section>
  </>;
}
