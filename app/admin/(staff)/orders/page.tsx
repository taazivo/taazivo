import Link from "next/link";
import { isoDay,listStaffOrders,readAgents,readZones,requireOrders,type OrderFilters } from "@/lib/orderData";
import { readScheduledOperations } from "@/lib/adminOperations";
import { businessDay } from "@/lib/catalogAdmin";
import { orderStatuses } from "@/lib/orderModel";
import { OrderBulkForm } from "../../OrderForms";
import { OrderTable } from "../../OrderTable";
import { AdminMetrics } from "../../OperationSummary";

export const metadata={title:"Orders"};
export default async function OrdersPage({searchParams}:{searchParams:Promise<OrderFilters>}) {
  const {auth}=await requireOrders();
  const filters=await searchParams;
  const page=/^[1-9]\d{0,3}$/.test(filters.page??"")?Number(filters.page):1;
  const summaryDay=isoDay(filters.delivery)??businessDay(new Date(Date.now()+86_400_000));
  const [orderPage,zones,agents,operations]=await Promise.all([
    listStaffOrders(auth,filters,{page}),readZones(auth),readAgents(auth),readScheduledOperations(auth,summaryDay),
  ]);
  const orders=orderPage.data??[];
  const url=(changes:OrderFilters)=>"/admin/orders?"+new URLSearchParams(Object.entries({...filters,...changes}).flatMap(([key,value])=>typeof value==="string"&&value?[[key,value]]:[]));
  return <>
    <div className="admin-page-heading"><div><h1>Orders</h1><p>Review customer orders, payments and delivery status.</p></div>
      <Link className="admin-primary" href={url({page:undefined}).replace("/admin/orders?","/admin/orders/export?")}>Export orders</Link></div>
    <AdminMetrics metrics={[
      {label:"Awaiting confirmation",value:operations?.awaitingConfirmation,description:summaryDay},
      {label:"Confirmed",value:operations?.confirmed,description:summaryDay},
      {label:"Ready to pack",value:operations?.readyToPack,description:summaryDay},
      {label:"Dispatched",value:operations?.dispatched,description:summaryDay},
    ]}/>
    <nav className="order-admin-tabs admin-data-status" aria-label="Order status">
      {[["","All orders"],...Object.entries(orderStatuses)].map(([key,label])=><Link key={key} href={url({status:key,page:undefined})} aria-current={(filters.status??"")===key?"page":undefined}>{label}</Link>)}
    </nav>
    <form className="admin-card catalog-admin-toolbar order-no-print">
      <input type="hidden" name="status" value={filters.status??""}/>
      {filters.batch&&<input type="hidden" name="batch" value={filters.batch}/>}
      <label>Search orders<input name="q" type="search" defaultValue={filters.q??""} placeholder="ID, customer, phone or address"/></label>
      <label>Order date<input name="date" type="date" defaultValue={filters.date??""}/></label>
      <label>Delivery date<input name="delivery" type="date" defaultValue={filters.delivery??""}/></label>
      <label>Area<select name="zone" defaultValue={filters.zone??""}><option value="">All zones</option>{zones.data?.map(({id,name})=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>PIN code<input name="pin" maxLength={6} inputMode="numeric" defaultValue={filters.pin??""}/></label>
      <label>Locality<input name="locality" defaultValue={filters.locality??""}/></label>
      <label>Payment<select name="payment" defaultValue={filters.payment??""}><option value="">All</option><option value="pending">Pending</option><option value="collected">Collected</option><option value="cancelled">Cancelled</option></select></label>
      <label>Agent<select name="agent" defaultValue={filters.agent??""}><option value="">All agents</option>{agents.data.map(({id,name})=><option key={id} value={id}>{name}</option>)}</select></label>
      <button className="admin-primary">Filter</button><Link href="/admin/orders" className="admin-secondary">Clear</Link>
    </form>
    {orderPage.error||zones.error||agents.error?<p role="alert">Orders could not be loaded.</p>:<>
      <OrderBulkForm agents={agents.data}><OrderTable orders={orders} zones={zones.data} agents={agents.data} selectable/></OrderBulkForm>
      <div className="catalog-admin-toolbar order-admin-footer">
        <span>{orderPage.count??0} orders</span>
        {page>1&&<Link className="admin-secondary" href={url({page:String(page-1)})}>Previous</Link>}
        {(orderPage.count??0)>page*35&&<Link className="admin-secondary" href={url({page:String(page+1)})}>Next</Link>}
        <Link className="admin-secondary" href={url({page:undefined}).replace("/admin/orders?","/admin/orders/export?")}>Export filtered orders</Link>
      </div>
    </>}
  </>;
}
