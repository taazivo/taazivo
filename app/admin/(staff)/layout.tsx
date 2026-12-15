import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/adminData";
import type { Notice } from "@/lib/phase6";
import { AdminFrame } from "../AdminFrame";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const { email, role, auth, modules } = await requireAdmin();
  if (role === "delivery_agent"&&!modules.length) redirect("/delivery");
  const { data } = await auth.rpc("taazivo_notification_feed");
  return <AdminFrame modules={modules} email={email} role={role} notices={Array.isArray(data) ? data as Notice[] : []}>{children}</AdminFrame>;
}
