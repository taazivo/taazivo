"use client";
import {downloadCatalogCsv} from "@/lib/catalogCsv";
export function ExportCsv({file,rows,label}:{file:string;rows:(string|number|null)[][];label:string}){
  return <button type="button" className="admin-primary" disabled={rows.length<2} onClick={()=>downloadCatalogCsv(file+".csv",rows)}>{label}</button>;
}
