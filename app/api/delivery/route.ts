import { NextRequest,NextResponse } from "next/server";
import { publicCmsClient } from "@/lib/cmsData";
import { isCmsId } from "@/lib/cmsModel";
import { validPin } from "@/lib/orderModel";

export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  const pin=request.nextUrl.searchParams.get("pin")??"";
  const locality=request.nextUrl.searchParams.get("locality")?.trim() || null;
  if (!validPin(pin) || (locality && !isCmsId(locality))) return NextResponse.json({error:"Enter a valid 6-digit PIN code and locality."},{status:400});
  const client=publicCmsClient();
  const result=client && await client.rpc("taazivo_check_delivery",{p_pin:pin,p_locality:locality}).abortSignal(AbortSignal.timeout(8000));
  if (!result || result.error) return NextResponse.json({error:"Delivery availability could not be checked."},{status:503});
  return NextResponse.json(result.data,{headers:{"Cache-Control":"no-store"}});
}
