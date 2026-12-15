import Link from "next/link";
import { requireAdmin } from "@/lib/adminData";
import { adminRoles, canManageOrders, canEditWebsite, canManageSupport, canPackOrders, canReadCatalog, canManageProcurement } from "@/lib/adminPermissions";
import { Workday } from "../Workday";

export default async function AdminOverview(){
  const {role}=await requireAdmin();
  if(canManageOrders(role)) return <Workday/>;
  const tasks=[
    ...(canReadCatalog(role)?[["Products","products"],["Daily pricing","pricing"]]:[]),
    ...(canManageSupport(role)?[["Customer support","support"],["Reviews","reviews"]]:[]),
    ...(canManageProcurement(role)?[["Purchase list","procurement"],["Inventory","inventory"]]:[]),
    ...(canPackOrders(role)?[["Packing queue","packing"]]:[]),
    ...(canEditWebsite(role)?[["Website CMS","website"]]:[]),
    ["Open daily tasks","team/tasks"]
  ];
  return <><div className="admin-page-heading"><div><h1>My work</h1><p>{adminRoles[role]}</p></div></div>
    <div className="ops-pair">{tasks.map(([label,href])=><Link key={href} href={"/admin/"+href} className="admin-card"><b>{label}</b></Link>)}</div></>;
}
