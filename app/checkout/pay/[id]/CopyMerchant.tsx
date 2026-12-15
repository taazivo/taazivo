"use client";
import { useState } from "react";
export function CopyMerchant({value}:{value:string}){
  const [message,setMessage]=useState("Copy UPI ID");
  return <button type="button" className="home-text-link" aria-live="polite" onClick={async()=>{
    try{await navigator.clipboard.writeText(value);setMessage("Copied");}
    catch{setMessage("Select the UPI ID above to copy it manually.");}
  }}>{message}</button>;
}
