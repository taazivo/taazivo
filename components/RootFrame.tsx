"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { LiveCms } from "@/lib/cmsModel";
import { WebsiteCmsProvider } from "@/components/WebsiteCms";
import { SiteFrame } from "@/components/SiteFrame";
import { StoreProvider } from "@/components/StoreProvider";

export function RootFrame({ children, published }: { children: ReactNode; published: LiveCms }) {
  const pathname = usePathname();
  if (pathname === "/delivery" || pathname === "/admin" || pathname?.startsWith("/admin/")) return children;
  return <WebsiteCmsProvider published={published}><StoreProvider><SiteFrame>{children}</SiteFrame></StoreProvider></WebsiteCmsProvider>;
}
