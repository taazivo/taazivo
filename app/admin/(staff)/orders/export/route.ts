import { NextRequest } from "next/server";
import { catalogCsvText } from "@/lib/catalogCsv";
import { listStaffOrders,orderActionAccess,readAgents,readZones } from "@/lib/orderData";
import { orderCsvRows } from "@/lib/orderModel";

export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  const auth=await orderActionAccess();
  const headers={"Cache-Control":"private, no-store"};
  if(!auth)return new Response("Order management access required.",{status:403,headers});
  const filters=Object.fromEntries(request.nextUrl.searchParams);
  const size=500;
  const [first,zones,agents]=await Promise.all([listStaffOrders(auth,filters,{size}),readZones(auth),readAgents(auth)]);
  if(first.error||zones.error||agents.error)return new Response("Could not export orders.",{status:503,headers});
  if((first.count??0)>20000)return new Response("Reduce the date range before exporting more than 20,000 orders.",{status:400,headers});
  const orders=[...first.data];
  for(let page=2;orders.length<(first.count??0);page++){
    const next=await listStaffOrders(auth,filters,{page,size});
    if(next.error)return new Response("Could not export all matching orders. Try again.",{status:503,headers});
    if(!next.data.length)break;
    orders.push(...next.data);
  }
  return new Response("\uFEFF"+catalogCsvText(orderCsvRows(orders,zones.data,agents.data)),{
    headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="taazivo-orders.csv"'},
  });
}
