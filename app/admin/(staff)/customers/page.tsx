import Link from "next/link";
import { MapPin, UsersRound, ShoppingBasket } from "lucide-react";
import { AdminMetrics } from "../../OperationSummary";
import { requireOrders } from "@/lib/orderData";
import { directory, maskPhone, pageOf, type DirectoryFilters } from "@/lib/customerDirectory";
import { money } from "@/lib/storefrontCatalog";
import { canManageSettings } from "@/lib/adminPermissions";

export const metadata = {title:"Customers"};
export default async function CustomersPage({searchParams}:{searchParams:Promise<DirectoryFilters>}){
  const {auth,role}=await requireOrders();
  const filters=await searchParams;
  const data=await directory(auth,filters);
  if(!data)return <p role="alert">Customer directory unavailable. Please try again.</p>;
  const page=pageOf(filters.page);
  const query=new URLSearchParams(filters);
  const href=(n:number)=>"?"+new URLSearchParams({...filters,page:String(n)});
  return <>
    <div className="admin-page-heading"><div><h1>Customers</h1><p>Only buyers with a verified payment appear here.</p></div>
      {canManageSettings(role)&&<a className="admin-primary" href={"/admin/customers/export?"+query}>Export customers</a>}</div>
    <AdminMetrics metrics={[
      {label:"Paying customers",value:data.buyers,description:"At least one verified payment",Icon:ShoppingBasket,href:"/admin/customers"},
      {label:"Repeat buyers",value:data.repeat,description:"2+ paid orders",Icon:UsersRound,href:"?group=repeat"},
      {label:"Customer localities",value:data.areas.length,description:"Saved or last ordered",Icon:MapPin}
    ]}/>
    <form className="admin-card ops-filter" key={query.toString()}>
      <input type="search" aria-label="Search customers" name="q" defaultValue={filters.q} maxLength={100} placeholder="Search name, phone or customer ID"/>
      <select name="area" aria-label="Locality" defaultValue={filters.area}><option value="">All localities</option>{data.areas.map(area=><option key={area}>{area}</option>)}</select>
      <select name="group" aria-label="Order history" defaultValue={filters.group}><option value="">All customers</option><option value="repeat">Repeat buyers</option></select>
      <button className="admin-secondary">Filters</button>
    </form>
    <section className="admin-card ops-block"><h2>Customer directory</h2>
      <div className="catalog-admin-scroll"><table><thead><tr>{["Customer","Contact","Locality / PIN","Paid orders","Last paid order","Delivered value",""].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data.rows.map(c=><tr key={c.id}><td><Link href={"/admin/customers/"+c.id}>{c.name}</Link><small>{c.id.slice(0,8)}</small></td>
        <td>{maskPhone(c.phone)}</td><td>{c.locality||"Not selected"} {c.pin}</td><td>{c.orders}</td>
        <td>{c.last_order?new Date(c.last_order).toLocaleDateString("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}):"No orders"}</td>
        <td>₹{money(c.delivered/100)}</td><td><Link href={"/admin/customers/"+c.id}>View →</Link></td></tr>)}</tbody></table></div>
      {!data.rows.length && <p>No customers match this selection.</p>}
      <nav className="admin-table-footer"><span>{data.count} {data.count===1?"customer":"customers"}</span>{page>1&&<Link href={href(page-1)}>Previous</Link>}{page*25<data.count&&<Link href={href(page+1)}>Next</Link>}</nav>
    </section>
  </>;
}
