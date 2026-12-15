export function paymentIntent(session:{id:string;merchant_id:string;merchant_name:string;total_paise:number}){
  if(!Number.isSafeInteger(session.total_paise)||session.total_paise<=0)throw new Error("Invalid payment total");
  const query=new URLSearchParams({
    pa:session.merchant_id,pn:session.merchant_name,tr:session.id.replaceAll("-",""),
    am:(session.total_paise/100).toFixed(2),cu:"INR",
  });
  return "upi://pay?"+query.toString().replaceAll("+","%20");
}

export function unchangedCartKeys(cart:Record<string,number>,snapshot:string|null){
  if(!snapshot)return [];
  try{
    const saved:unknown=JSON.parse(snapshot);
    if(!saved||typeof saved!=="object"||Array.isArray(saved))return [];
    return Object.entries(saved).filter(([key,value])=>Object.hasOwn(cart,key)&&cart[key]===value).map(([key])=>key);
  }catch{return []}
}
