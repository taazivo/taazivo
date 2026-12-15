"use client";

import {downloadCatalogCsv} from "@/lib/catalogCsv";
export function HistoryExport({rows}:{rows:string[][]}){
  return <button className="admin-primary" disabled={!rows.length} onClick={()=>downloadCatalogCsv("selling-prices.csv",[["Effective date","Pack","Price INR","Recorded IST"],...rows])}>Export history</button>;
}
