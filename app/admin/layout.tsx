import { AdminConfirmProvider } from "./AdminConfirm";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";
import "./operations.css";

export const metadata: Metadata = {
  title: { default: "Taazivo Admin", template: "%s | Taazivo Admin" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminRoot({ children }: { children: ReactNode }) {
  return <div className="admin-root"><AdminConfirmProvider>{children}</AdminConfirmProvider></div>;
}
