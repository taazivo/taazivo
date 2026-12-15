import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canRunDeliveries } from "@/lib/adminPermissions";
import { businessDay } from "@/lib/catalogAdmin";
import { isoDay } from "@/lib/orderData";
import { readDeliveryWorkspace } from "@/lib/fulfillmentData";
import { readTeamTasks } from "@/lib/adminTeam";
import { indiaDateTime } from "@/lib/adminTime";
import { TaskStatus } from "@/app/admin/TeamTasks";
import { SiteLogo } from "@/components/SiteLogo";
import { AdminSignOut } from "@/app/admin/AdminForms";
import { DeliveryStopCard } from "./DeliveryStopCard";
import "./delivery.css";

export const dynamic="force-dynamic";
export const metadata={title:"Taazivo delivery route",robots:{index:false}};
export default async function DeliveryPage({searchParams}:{searchParams:Promise<{day?:string}>}) {
  const {auth,role,modules}=await requireAdmin();
  if(!canRunDeliveries(role,modules))notFound();
  const day=isoDay((await searchParams).day)??businessDay();
  const [result, tasks] = await Promise.all([readDeliveryWorkspace(auth,day), role === "delivery_agent" ? readTeamTasks(auth) : null]);
  const openTasks = tasks?.filter((task) => task.status !== "completed");
  return <main className="taazivo-home fulfill-mobile">
    <header className="fulfill-mobile-top"><SiteLogo/>{role==="delivery_agent"?<AdminSignOut/>:<Link href="/admin/dispatch">Dispatch</Link>}</header>
    <h1>{role==="delivery_agent"?"My delivery route":"Delivery route"}</h1>
    {role==="delivery_agent"&&modules.length>0&&<nav className="fulfill-stop-tools"><Link href="/admin">My work</Link><Link href="/admin/team/tasks">Daily tasks</Link></nav>}
    {!!openTasks?.length && <section className="fulfill-stop-card"><h2>My team tasks</h2>
      <ul>{openTasks.map((task) => <li key={task.id}><strong>{task.title}</strong> · {indiaDateTime(task.due_at)} IST <TaskStatus task={task} /></li>)}</ul>
    </section>}
    <form className="fulfill-route-date">
      <label>Delivery date<input name="day" type="date" defaultValue={day} required/></label><button className="home-button home-secondary">Open date</button>
    </form>
    {result.error?<p role="alert">Could not load the delivery route.</p>:result.data.length?<div className="fulfill-stop-grid">
      {result.data.map((stop)=><DeliveryStopCard key={stop.id} stop={stop} office={role!=="delivery_agent"||modules.includes("release")&&stop.status==="packed"} initialRequest={randomUUID()}/>)}
    </div>:<section className="fulfill-stop-card"><h2>No assigned deliveries</h2><p>Choose another date to check your route.</p></section>}
  </main>;
}
