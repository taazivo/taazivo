import Link from "next/link";
import { requireAdmin } from "@/lib/adminData";
import { indiaDateTime } from "@/lib/adminTime";
import type { Notice } from "@/lib/phase6";
import { readNotification } from "../../phase6Actions";

export const metadata = { title: "Notifications" };
export default async function Notifications() {
  const { auth } = await requireAdmin();
  const result = await auth.rpc("taazivo_notification_feed")
  const notices = (result.data ?? []) as Notice[];
  return <>
    <div className="admin-page-heading"><div><h1>Notifications</h1><p>Updates for your Taazivo workspaces.</p></div>
      {notices.some((notice) => notice.unread) && <form action={readNotification}><button className="admin-link-button">Mark all read</button></form>}
    </div>
    {result.error ? <p role="alert">Could not load notifications.</p> : notices.length ? <ul className="phase-notices">
      {notices.map((notice) => <li key={notice.key} className={notice.unread ? "is-unread" : undefined}>
        <div><Link href={notice.href}>{notice.title}</Link><time dateTime={notice.created_at}>{indiaDateTime(notice.created_at)} IST</time></div>
        {notice.unread && <form action={readNotification}><input type="hidden" name="key" value={notice.key} /><button className="admin-link-button">Mark read</button></form>}
      </li>)}
    </ul> : <p>No notifications yet.</p>}
  </>;
}
