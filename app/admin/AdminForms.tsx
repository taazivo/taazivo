"use client";

import { useActionState, useRef } from "react";
import { saveOrderCutoff, signInAdmin, signOutAdmin } from "./actions";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState(signInAdmin, {});
  return <form className="admin-form" action={action}>
    <label>Work email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
    {state.error && <p className="admin-error" role="alert">{state.error}</p>}
    <button className="admin-primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
  </form>;
}

export function AdminSignOut() {
  const [state, action, pending] = useActionState(signOutAdmin, {});
  return <form action={action}>
    <button className="admin-menu-action" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
    {state.error && <p role="alert">{state.error}</p>}
  </form>;
}

export function CutoffForm({ cutoff, version }: { cutoff: string; version: number }) {
  const [state, action, pending] = useActionState(saveOrderCutoff, {});
  const form = useRef<HTMLFormElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);

  return <>
    <form ref={form} className="admin-form admin-settings-form" action={action} onSubmit={(event) => {
      if (confirmed.current) { confirmed.current = false; return; }
      event.preventDefault();
      confirmation.current?.showModal();
    }}>
      <input type="hidden" name="version" value={version} />
      <label>Order cutoff<input key={version} name="cutoff" type="time" step="60" required defaultValue={cutoff.slice(0, 5)} /></label>
      <p>Indian Standard Time (Asia/Kolkata).</p>
      <button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save cutoff"}</button>
      {state.error && <p className="admin-error" role="alert">{state.error}</p>}
      {state.success && <p className="admin-success" role="status">{state.success}</p>}
    </form>
    <dialog ref={confirmation} className="admin-search-dialog admin-confirmation" aria-labelledby="confirm-cutoff-title">
      <h2 id="confirm-cutoff-title">Save the new cutoff?</h2>
      <p>The dashboard will use the new time when it calculates the next order cutoff.</p>
      <div className="admin-confirmation-actions">
        <button type="button" className="admin-secondary" autoFocus onClick={() => confirmation.current?.close()}>Cancel</button>
        <button type="button" className="admin-primary" onClick={() => {
          confirmation.current?.close();
          if (!form.current?.reportValidity()) return;
          confirmed.current = true;
          form.current.requestSubmit();
        }}>Confirm cutoff</button>
      </div>
    </dialog>
  </>;
}
