"use client";

import { useActionState, useState } from "react";
import { Camera, Phone, UserRound } from "lucide-react";
import { useSiteActions } from "@/components/SiteFrame";
import { saveProfile, saveProfilePhoto } from "./actions";

export function ProfileSignIn() {
  const open = useSiteActions();
  return <button className="home-button home-primary" type="button" onClick={() => open("account")}>Sign in</button>;
}

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [value, setValue] = useState(name);
  const [phoneValue, setPhone] = useState(phone);
  const [state, action, pending] = useActionState(saveProfile, {});
  return <form className="storefront-form profile-edit-form" action={action}>
    <label className="storefront-field">Display name
      <span className="storefront-field-control"><UserRound aria-hidden="true" />
        <input name="name" autoComplete="name" maxLength={80} value={value} onChange={(event) => setValue(event.target.value)} />
      </span>
    </label>
    <label className="storefront-field">Phone number
      <span className="storefront-field-control"><Phone aria-hidden="true" />
        <input name="phone" type="tel" autoComplete="tel" maxLength={24} value={phoneValue} onChange={(event) => setPhone(event.target.value)} />
      </span>
    </label>
    <button className="storefront-button storefront-solid" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.message && <p role="status" className="site-dialog-message">{state.message}</p>}
  </form>;
}

export function ProfilePhoto({ photo }: { photo?: string }) {
  const [state, action, pending] = useActionState(saveProfilePhoto, {});
  return <form className="profile-photo-form" action={action}>
    <div className="profile-photo">
      {photo ? <img src={photo} alt="Profile photo" width={136} height={136} /> : <UserRound aria-hidden="true" />}
      <label className="profile-photo-upload" title="Change profile photo">
        <Camera aria-hidden="true" />
        <input type="file" name="photo" aria-label="Change profile photo" accept="image/jpeg,image/png,image/webp" disabled={pending}
          onChange={(event) => { if (event.currentTarget.files?.length) event.currentTarget.form?.requestSubmit(); }} />
      </label>
    </div>
    {pending && <p role="status">Uploading photo…</p>}
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.message && <p role="status" className="profile-photo-status">{state.message}</p>}
  </form>;
}
