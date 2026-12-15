"use client";

import { useActionState, useRef, useState } from "react";
import { submitAccount, type AccountResult } from "@/app/auth/actions";
import { saveOrderCutoff, signInAdmin, signOutAdmin } from "./actions";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState(signInAdmin, {});
  const [recover, setRecover] = useState(false);
  const [reset, resetAction, resetPending] = useActionState(async (_: AccountResult, form: FormData) => submitAccount("forgot", form), {});
  if (recover) return <form className="admin-form" action={resetAction}>
    <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    {reset.error && <p role="alert" className="admin-error">{reset.error}</p>}
    {reset.message && <p role="status">{reset.message}</p>}
    <button className="admin-primary" disabled={resetPending}>{resetPending ? "Sending…" : "Send reset link"}</button>
    <button type="button" className="admin-secondary" onClick={() => setRecover(false)}>Back to sign-in</button>
  </form>;
  return <form className="admin-form" action={action}>
    <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
    <button type="button" className="admin-text-link admin-staff-recovery" onClick={() => setRecover(true)}>Forgot password?</button>
    {state.error && <p className="admin-error" role="alert">{state.error}</p>}
    <button className="admin-primary" disabled={pending}>{pending ? "Signing in…" : "Sign in securely"}</button>
  </form>;
}

export function AdminSignOut() {
  const [state, action, pending] = useActionState(signOutAdmin, {});
  return <form action={action}>
    <button className="admin-menu-action" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
    {state.error && <p role="alert">{state.error}</p>}
  </form>;
}

export function CutoffForm({ cutoff, minutes, version,city,email,phone }: {city?:string;email?:string;phone?:string; cutoff: string; minutes?: number; version: number }) {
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
      <label>Order cutoff<input key={"time"+version} name="cutoff" type="time" step="60" required defaultValue={cutoff.slice(0, 5)} /></label>
      {minutes !== undefined && <>
      <label>Payment review grace window (minutes)<input key={"grace"+version} name="review_minutes" type="number" min={0} max={1440} required defaultValue={minutes} /></label>
      {city !== undefined && <>
      <div className="catalog-admin-fields">
        <label>Business city<input name="city" defaultValue={city} maxLength={100}/></label>
        <label>Support phone<input name="phone" type="tel" defaultValue={phone} maxLength={15}/></label>
      </div>
      <label>Support email<input name="email" type="email" defaultValue={email} maxLength={254}/></label>
      </>}
      <p>The cutoff uses Indian Standard Time. Only payments submitted before cutoff qualify for extra review time.</p>
      </>}
      {minutes === undefined && <p>Cutoff uses IST. Payment review and contact settings require the database update.</p>}
      <button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save business settings"}</button>
      {state.error && <p className="admin-error" role="alert">{state.error}</p>}
      {state.success && <p className="admin-success" role="status">{state.success}</p>}
    </form>
    <dialog ref={confirmation} className="admin-search-dialog admin-confirmation" aria-labelledby="confirm-cutoff-title">
      <h2 id="confirm-cutoff-title">Save business settings?</h2>
      <p>Changes apply to checkout scheduling and batch closure.</p>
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
