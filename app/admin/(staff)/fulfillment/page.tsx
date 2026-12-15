import { isoDay, requireOrders } from "@/lib/orderData";
import { Workday } from "../../Workday";

export const metadata = { title: "Daily operations" };
export default async function FulfillmentPage({searchParams}:{searchParams:Promise<{day?:string}>}){
  await requireOrders();
  return <Workday daily requested={isoDay((await searchParams).day)}/>;
}
