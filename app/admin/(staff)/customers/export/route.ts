import type { NextRequest } from "next/server";
import { readAdminAccess } from "@/lib/adminData";
import { directory } from "@/lib/customerDirectory";
import { catalogCsvText } from "@/lib/catalogCsv";

export async function GET(request: NextRequest){
  const access=await readAdminAccess();
  const headers={"Cache-Control":"private, no-store"};
  if(access.state!=="staff" || access.role!=="super_admin")return new Response("Owner access required",{status:403,headers});
  const filters=Object.fromEntries(request.nextUrl.searchParams);
  const rows=[["Customer ID","Name","Phone","Locality","PIN","Paid orders","Delivered INR"]];
  for(let page=1;;page++){
    const data=await directory(access.auth,{...filters,page:String(page)});
    if(!data)return new Response("Export unavailable",{status:503,headers});
    if(data.count>10000)return new Response("Narrow the search to 10,000 customers.",{status:400,headers});
    for(const c of data.rows)rows.push([c.id,c.name,c.phone,c.locality,c.pin,String(c.orders),(c.delivered/100).toFixed(2)]);
    if(rows.length-1>=data.count||!data.rows.length)break;
  }
  return new Response("\uFEFF"+catalogCsvText(rows),{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=customers.csv"}});
}
