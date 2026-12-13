import Link from "next/link";
import { ChevronRight, House } from "lucide-react";

export function CompanyBreadcrumb({ title }: { title: string }) {
  return <nav className="company-breadcrumb" aria-label="Breadcrumb">
    <Link href="/"><House aria-hidden="true" />Home</Link>
    <ChevronRight aria-hidden="true" />
    <span aria-current="page">{title}</span>
  </nav>;
}
