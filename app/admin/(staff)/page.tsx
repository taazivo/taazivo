import Link from "next/link";
import { requireAdmin } from "@/lib/adminData";
import { adminRoles, canManageOrders, canEditWebsite, canManageSupport, canModerateReviews, canPackOrders, canReadCatalog, canManageProcurement } from "@/lib/adminPermissions";
import { Workday } from "../Workday";

export default async function AdminOverview(){
  const {role,modules}=await requireAdmin();
  if(canManageOrders(role,modules)) return <Workday/>;
  const tasks=[
    ...(canReadCatalog(role,modules)?[["Products","products"],["Daily pricing","pricing"]]:[]),
    ...(canManageSupport(role,modules)?[["Customer support","support"]]:[]),
    ...(canModerateReviews(role,modules)?[["Reviews","reviews"]]:[]),
    ...(canManageProcurement(role,modules)?[["Purchase list","procurement"],["Inventory","inventory"]]:[]),
    ...(canPackOrders(role,modules)?[["Packing queue","packing"]]:[]),
    ...(canEditWebsite(role)?[["Website CMS","website"]]:[]),
    ["Open daily tasks","team/tasks"]
  ];
  return <><div className="admin-page-heading"><div><h1>My work</h1><p>{adminRoles[role]}</p></div></div>
    <div className="ops-pair">{role==="delivery_agent"&&<Link className="admin-card" href="/delivery">Assigned deliveries</Link>}{tasks.map(([label,href])=><Link key={href} href={"/admin/"+href} className="admin-card"><b>{label}</b></Link>)}</div></>;
}
