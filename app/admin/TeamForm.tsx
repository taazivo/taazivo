"use client";

import { useActionState } from "react";
import { adminRoles } from "@/lib/adminPermissions";
import type { TeamMember } from "@/lib/adminTeam";
import { saveTeamMember } from "./teamActions";

export function TeamForm({ member, zones }: { member?: TeamMember; zones: {id: string; name: string}[] }) {
  const [state, action, pending] = useActionState(saveTeamMember, {});
  return <form className="admin-card catalog-admin-form admin-form" action={action}
    onSubmit={(event) => {
      if (new FormData(event.currentTarget).get("status") === "suspended" &&
          !window.confirm("Suspend this employee’s access to staff tools?")) event.preventDefault();
    }}>
    <div className="catalog-admin-fields admin-product-fields">
      <label>Full name<input name="display_name" defaultValue={member?.display_name} required maxLength={100} /></label>
      <label>Employee ID<input name="employee_code" defaultValue={member?.employee_code ?? ""} required pattern="[A-Za-z0-9_-]{1,32}" /></label>
      <label>Account email<input name="email" type="email" defaultValue={member?.email} readOnly={Boolean(member)} required maxLength={254} /></label>
      <label>Mobile number<input name="phone" type="tel" defaultValue={member?.phone ?? ""} maxLength={15} /></label>
      <label>Staff role<select name="role" required defaultValue={member?.role ?? ""}>
        <option value="" disabled>Select staff role</option>
        {Object.entries(adminRoles).filter(([key]) => key !== "super_admin").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Access status<select name="status" defaultValue={member?.active === false ? "suspended" : "active"}>
        <option value="active" disabled={member?.invitation_pending}>Active</option><option value="suspended">{member?.invitation_pending ? "Cancel pending access" : "Suspended"}</option>
      </select></label>
    </div>
    {!member && <fieldset><legend>Account invitation</legend>
      <label className="phase-check"><input name="invite" type="checkbox" defaultChecked />Send an account invitation</label>
      {zones.length > 0 && <fieldset><legend>Assigned delivery areas for invitation</legend>
        {zones.map((zone) => <label className="phase-check" key={zone.id}><input type="checkbox" name="zones" value={zone.id} />{zone.name}</label>)}</fieldset>}
    </fieldset>}
    <button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save team member"}</button>
    {state.error && <p role="alert" className="admin-error">{state.error}</p>}
    {state.success && <p role="status" className="admin-success">{state.success}</p>}
  </form>;
}
