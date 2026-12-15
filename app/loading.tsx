import { StoreLoader } from "@/components/StoreLoader";

export default function Loading() {
  return <div aria-busy="true" style={{ minHeight: "65vh" }}><StoreLoader /></div>;
}
