import Link from "next/link";
import {readAdminCatalog, requireCatalog, businessDay,type AdminPrice} from "@/lib/catalogAdmin";
import {indiaDateTime} from "@/lib/adminTime";
import {money} from "@/lib/storefrontCatalog";
import {HistoryExport} from "../../../HistoryExport";
import {CollectionTrend} from "../../../OperationSummary";

export const metadata={title:"Price history"};
export default async function HistoryPage({searchParams}:{searchParams:Promise<{variant?:string;days?:string;page?:string}>}){
  const query=await searchParams;
  const {auth}=await requireCatalog();
  const catalog=await readAdminCatalog(auth);
  if(!catalog)return <p role="alert">Catalog unavailable.</p>;
  const packs=catalog.products.flatMap(p=>p.product_variants.map(v=>({id:v.id,name:(p.display_name||p.name)+" / "+v.label+" · "+v.sku})));
  const pack=packs.find(p=>p.id===query.variant)??packs[0];
  if(!pack)return <p>No selling packs have been created.</p>;
  const days=[7,30,90,365].includes(Number(query.days))?Number(query.days):7;
  const today=businessDay();
  const since=new Date(Date.parse(today)-(days-1)*86400000).toISOString().slice(0,10);
  const history=await auth.from("price_history").select("price_paise,effective_on,created_at,product_variant_id")
    .eq("product_variant_id",pack.id).gte("effective_on",since).lte("effective_on",today).order("effective_on",{ascending:false}).returns<AdminPrice[]>();
  if(history.error)return <p role="alert">Price history could not be loaded.</p>;
  const rows=history.data;
  const page=Math.max(1,Math.min(Math.ceil(rows.length/8),Number.parseInt(query.page??"1",10)||1));
  const href=(n:number)=>"?"+new URLSearchParams({variant:pack.id,days:String(days),page:String(n)});
  const csv=rows.map(r=>[r.effective_on,pack.name,(r.price_paise/100).toFixed(2),r.created_at?indiaDateTime(r.created_at):""]);
  return <>
    <div className="admin-page-heading"><div><h1>Price history</h1><p>Review the selling price history shown on the existing Price Tracker.</p></div><HistoryExport rows={csv}/></div>
    <nav className="ops-tabs"><Link href="/admin/pricing">Daily price editor</Link><Link href={href(1)} aria-current="page">Price history</Link></nav>
    <form className="admin-card ops-filter" key={pack.id+days}>
      <label>Product / selling pack<select name="variant" defaultValue={pack.id}>{packs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Period<select name="days" defaultValue={days}>{[7,30,90,365].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></label>
      <button className="admin-secondary">Apply</button>
    </form>
    <section className="admin-card"><h2>{pack.name} • Selling price</h2><small>Actual published records only</small>
      {rows.length?<><h2>₹{money(rows[0].price_paise/100)}</h2>
      {rows.length>1&&<CollectionTrend days={[...rows].reverse().map(r=>({amount:r.price_paise,label:r.effective_on.slice(0,10)}))}/>}</>:<p>No prices recorded for this pack in this period.</p>}
    </section>
    {rows.length>0&&<section className="admin-card ops-block"><div className="catalog-admin-scroll"><table>
      <thead><tr>{["Effective date","Selling price","Previous","Change","Recorded (IST)"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.slice((page-1)*8,page*8).map((r,i)=>{
        const previous=rows[(page-1)*8+i+1]?.price_paise;
        return <tr key={r.effective_on}><td>{r.effective_on.slice(0,10)}</td><td>₹{money(r.price_paise/100)}</td>
          <td>{previous?"₹"+money(previous/100):"—"}</td><td>{previous?((r.price_paise/previous-1)*100).toFixed(1)+"%":"—"}</td>
          <td>{r.created_at?indiaDateTime(r.created_at):"—"}</td></tr>;
      })}</tbody></table></div>
      <nav className="admin-table-footer">{page>1&&<Link href={href(page-1)}>Previous</Link>}{rows.length>page*8&&<Link href={href(page+1)}>Next</Link>}</nav>
    </section>}
  </>;
}
