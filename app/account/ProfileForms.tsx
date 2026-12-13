"use client";

import { useActionState, useState } from "react";
import { useSiteActions } from "@/components/SiteFrame";
import { leaveProfile, saveProfile } from "./actions";

export function ProfileSignIn() {
  const open = useSiteActions();
  return <button className="home-button home-primary" type="button" onClick={() => open("account")}>Sign in</button>;
}

export function ProfileForm({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const [state, action, pending] = useActionState(saveProfile, {});
  return <form className="account-form" action={action}>
    <label>Display name
      <input name="name" autoComplete="name" maxLength={80} value={value} onChange={(event) => setValue(event.target.value)} />
    </label>
    <button className="home-button home-primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.message && <p role="status" className="site-dialog-message">{state.message}</p>}
  </form>;
}

export function ProfileSignOut() {
  const [state, action, pending] = useActionState(leaveProfile, {});
  return <form action={action}>
    <button className="home-button home-secondary" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
  </form>;
}
