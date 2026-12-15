import Link from "next/link";
import { CalendarDays, ChartNoAxesCombined, ClipboardList, Truck, Wallet } from "lucide-react";
import { readPaymentQueue,requireAdmin, readBusinessSettings, readCatalogOverview } from "@/lib/adminData";
import { canManageFinance, canManageProcurement } from "@/lib/adminPermissions";
import { readScheduledOperations } from "@/lib/adminOperations";
import { nextOrderCutoff } from "@/lib/adminTime";
import { businessDay } from "@/lib/catalogAdmin";
import { money } from "@/lib/storefrontCatalog";
import { AdminMetrics, CollectionTrend } from "./OperationSummary";

const dayMs = 86400000;
const date = (value: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { ...options, timeZone:"Asia/Kolkata" }).format(value);

export async function Workday({ daily=false, requested }: { daily?: boolean; requested?: string }) {
  const { auth, role, modules } = await requireAdmin();
  // Only the delivery dates depend on business settings.
  const now = Date.now();
  const today = businessDay(new Date(now));
  const finance = canManageFinance(role);
  const summary = Promise.all([
    readCatalogOverview(auth,role,modules),
    finance ? readPaymentQueue(auth) : null,
    finance && !daily ? auth.rpc("taazivo_finance_report",{p_from:businessDay(new Date(now-6*dayMs)),p_to:today,p_period:"day"}) : null,
  ]);
  const settings = await readBusinessSettings(auth);
  if (!settings) { await summary; return <p role="alert">Could not load the business schedule.</p>; }
  const legacy = settings.city === undefined;
  const cutoff = nextOrderCutoff(now,settings.order_cutoff);
  const time = date(cutoff,{hour:"numeric",minute:"2-digit",hour12:true}).toUpperCase()+" IST";
  const next = requested ?? businessDay(new Date(cutoff+dayMs));
  const delivery = date(Date.parse(next),{day:"numeric",month:"short"});
  const [scheduled, current, [catalog, payments, receipts], buying] = await Promise.all([
    readScheduledOperations(auth,next,legacy), readScheduledOperations(auth,today,legacy), summary,
    canManageProcurement(role,modules) ? auth.rpc("taazivo_procurement",{p_day:next,p_zone:null}) : null
  ]);
  if (!scheduled || !current) return <p role="alert">Could not load delivery totals. Refresh to retry.</p>;
  const reviews = payments?.data?.filter((entry:{claimed_paid_at:string|null})=>entry.claimed_paid_at).length;
  const periods = new Map<string,number>(receipts?.data?.periods?.map((p:{period:string;receipts:number})=>[p.period,p.receipts]));
  const series = Array.from({length:7},(_,i)=>{
    const day = now-(6-i)*dayMs;
    return {label:date(day,{day:"numeric",month:"short"}),amount:periods.get(businessDay(new Date(day)))??0};
  });
  const orders = "/admin/orders?delivery="+next;
  const batch = "/admin/delivery-batches?day="+next;
  const purchase = "/admin/procurement?day="+next;
  const packing = "/admin/packing?day="+next;
  const assigned = "/admin/area-orders?delivery="+next;
  const review = {label:daily?"Payment holds":"Payment review",value:reviews,description:daily?"Not in procurement":"Needs bank verification",href:"/admin/payments?view=verify",Icon:Wallet};
  const pending = reviews == null ? "Unavailable" : reviews+" pending";
  const tasks = [
    ...(finance?[{label:"Verify submitted payments",status:pending,owner:"Owner",due:"Before cutoff",href:review.href,action:"Review",Icon:Wallet}]:[]),
    ...(catalog?[{label:"Publish daily prices",status:catalog.variants_due+" packs due",owner:"Store Manager",due:"Today",href:"/admin/pricing",action:"Pricing",Icon:ChartNoAxesCombined}]:[]),
    ...(daily?[{label:"Close eligible delivery batch",status:"Scheduled",owner:"Owner",due:time,href:batch,action:"Batch",Icon:CalendarDays}]:[]),
    ...(buying?[{label:"Prepare purchase list",status:scheduled.confirmed+(scheduled.confirmed===1?" order":" orders"),owner:"Field Manager",due:"After close",href:purchase,action:"Procurement",Icon:ClipboardList}]:[]),
    ...(daily?[{label:"Pack and quality check",status:scheduled.readyToPack+" ready",owner:"Field Manager",due:delivery,href:packing,action:"Packing",Icon:ClipboardList}]:[]),
    {label:"Assign ready deliveries",status:scheduled.unassigned+" unassigned",owner:"Field Manager",due:delivery,href:assigned,action:"Assign",Icon:Truck}
  ];
  const stages = [["Procurement",current.procured],["Packing",current.packed],["Dispatched",current.dispatched],["Delivered",current.delivered]] as const;
  return <>
    <div className="admin-page-heading"><div><h1>{daily?"Daily operations":"Business overview"}</h1>
      <p>{daily?"One checklist for your next delivery day.":"Today, "+date(now,{dateStyle:"long"})}</p></div>
      <Link className="admin-primary" href={daily?batch:"/admin/orders"}>{daily?"Open next batch":"View orders"}</Link></div>
    {payments?.error || buying?.error || receipts?.error ? <p className="admin-error" role="alert">Some totals are unavailable. Refresh before acting.</p>:null}
    <AdminMetrics metrics={daily?[
      {label:"Next delivery",value:delivery,description:"Delivery date",href:batch,Icon:CalendarDays},
      ...(finance?[review]:[]),
      ...(buying?[{label:"Purchase items",value:buying.data?.filter((row:{purchase_required:number})=>row.purchase_required>0).length,description:"Closed batches",href:purchase,Icon:ClipboardList}]:[]),
      {label:"Packing ready",value:scheduled.readyToPack,description:"Paid orders only",href:packing}
    ]:[
      ...(finance?[review]:[]),
      {label:"Confirmed orders",value:scheduled.confirmed,description:delivery+" delivery",href:orders,Icon:CalendarDays},
      {label:"Ready to deliver",value:current.packed-current.dispatched,description:"Today’s dispatch",href:"/admin/dispatch?day="+today,Icon:Truck},
      ...(finance?[{label:"Verified receipts",value:receipts?.data?"₹"+money(series[6].amount/100):null,description:"Today • Owner only",href:"/admin/reports",Icon:Wallet}]:[])
    ]}/>
    {daily ? <>
      <section className="admin-card"><h2>Business workflow</h2><div className="ops-flow">
        {tasks.filter(t=>t.action!=="Pricing").map((task,i)=><Link key={task.label} href={task.href}><b>0{i+1}</b><span>{task.action}<small>{task.status}</small></span></Link>)}
      </div></section>
      <section className="admin-card ops-block"><h2>Work to complete</h2><div className="catalog-admin-scroll">
      <table><thead><tr>{["Work queue","Owner","Due","Status","Open"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{tasks.map(t=><tr key={t.label}><td><Link href={t.href}>{t.label}</Link></td><td>{t.owner}</td><td>{t.due}</td><td><span className="ops-pill">{t.status}</span></td><td><Link href={t.href}>{t.action} →</Link></td></tr>)}</tbody></table></div>
      </section>
    </>:<>
      <div className={finance?"ops-receipts":""}>
        <section className="admin-card ops-clock"><div><small>NEXT ORDER CUTOFF</small><strong>{time}</strong>
          {finance && <b>Payment review · {pending}</b>}<p>Pending payments stay on hold. Confirm only eligible paid orders.</p>
          <Link href="/admin/fulfillment" className="admin-secondary">Open daily operations</Link></div></section>
        {finance && <section className="admin-card"><h2>Verified receipts</h2><small>Last 7 days • INR</small>
          {receipts?.data && <CollectionTrend days={series}/>}</section>}
      </div>
      <div className="ops-pair ops-block">
        <section className="admin-card"><h2>Today’s priorities</h2><small>Go directly to the work that needs attention</small>
          {tasks.map(({Icon,label,status,href})=><Link className="ops-priority" href={href} key={label}><Icon/>{label}<b className="ops-pill">{status}</b></Link>)}
        </section>
        <section className="admin-card"><h2>Fulfillment progress</h2><small>Today • Confirmed paid orders</small>
          {stages.map(([label,value])=><div className="ops-stage" key={label}><b>{label}</b><span>{value} / {current.confirmed}</span><progress aria-label={label} value={value} max={current.confirmed||1}/></div>)}
        </section>
      </div>
    </>}
  </>;
}
