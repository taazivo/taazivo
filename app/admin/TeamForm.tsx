"use client";

import { useConfirmedSubmit } from "@/app/admin/AdminConfirm";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { adminRoles, operationalModules } from "@/lib/adminPermissions";
import type { TeamMember } from "@/lib/adminTeam";
import { saveTeamMember } from "./teamActions";

export function TeamForm({
  member,
  zones,
  modules,
}: {
  modules: string[];
  member?: TeamMember;
  zones: { id: string; name: string }[];
}) {
  const [role, setRole] = useState<string>(member?.role ?? "");
  const [extra,setExtra]=useState(modules);
  const baseRole=role==="store"?"order_manager":role==="field"?"delivery_agent":role;
  const [state, action, pending] = useActionState(saveTeamMember, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success && !member) {
      formRef.current?.reset();
      setRole("");
      setExtra([]);
    }
  }, [state, member]);
  const confirmSubmit = useConfirmedSubmit(action, { title: "Suspend access to staff tools?", action: "Suspend", destructive: true });
  return (
    <form
      ref={formRef}
      className="ops-split"
      action={action}
      onSubmit={event => {
        // A resolved React form action resets uncontrolled inputs even on a returned error.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (data.get("status") === "suspended") return confirmSubmit(event);
        startTransition(() => action(data));
      }}
    >
      <section className="admin-card catalog-admin-form">
        <h2>Employee information</h2>
        <div className="catalog-admin-fields admin-product-fields">
          <label>
            Full name
            <input name="display_name" defaultValue={member?.display_name} required maxLength={100} />
          </label>
          <label>
            Employee ID
            <input
              name="employee_code"
              defaultValue={member?.employee_code ?? ""}
              required
              pattern="[A-Za-z0-9_\-]{1,32}"
            />
          </label>
          <label>
            Account email
            <input
              name="email"
              type="email"
              defaultValue={member?.email}
              readOnly={Boolean(member)}
              required
              maxLength={254}
            />
          </label>
          <label>
            Mobile number
            <input name="phone" type="tel" defaultValue={member?.phone ?? ""} maxLength={15} />
          </label>
          <label>
            Role template
            <input type="hidden" name="role" value={baseRole}/>
            <select required value={role} onChange={(e) => {
              const next=e.target.value;
              setRole(next);
              setExtra(next==="store"?["catalog","support"]:next==="field"?["procurement","packing","release"]:[]);
            }}>
              <option value="" disabled>
                Select staff role
              </option>
              <option value="store">Store &amp; Order Manager</option>
              <option value="field">Field &amp; Delivery Manager</option>
              {Object.entries(adminRoles)
                .filter(
                  ([key]) => key !== "super_admin" && (key !== "website_manager" || member?.role === "website_manager"),
                )
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Access status
            <select name="status" defaultValue={member?.active === false ? "suspended" : "active"}>
              <option value="active" disabled={member?.invitation_pending}>
                Active
              </option>
              <option value="suspended">{member?.invitation_pending ? "Cancel pending access" : "Suspended"}</option>
            </select>
          </label>
        </div>
        {!member && (
          <fieldset>
            <legend>Account invitation</legend>
            <label className="phase-check">
              <input name="invite" type="checkbox" defaultChecked />
              Send an account invitation
            </label>
            <p>For an existing verified Taazivo account, uncheck this box and review the role before saving.</p>
            {zones.length > 0 && (
              <fieldset>
                <legend>Assigned delivery areas for invitation</legend>
                {zones.map((zone) => (
                  <label className="phase-check" key={zone.id}>
                    <input type="checkbox" name="zones" value={zone.id} />
                    {zone.name}
                  </label>
                ))}
              </fieldset>
            )}
          </fieldset>
        )}
        <button className="admin-primary" disabled={pending}>
          {pending ? "Saving…" : "Save team member"}
        </button>
        {state.error && (
          <p role="alert" className="admin-error">
            {state.error}
          </p>
        )}
        {state.success && (
          <p role="status" className="admin-success">
            {state.success}
          </p>
        )}
      </section>
      <section className="admin-card ops-block">
        <h2>Custom permissions</h2>
        <p>Additional management access beyond the role template</p>
        {baseRole==="website_manager" ? (
          <p>Dedicated workspace only</p>
        ) : (
          <div className="catalog-admin-form">
            {Object.entries(operationalModules).filter(([key])=>baseRole==="delivery_agent"?["release","packing","procurement"].includes(key):key!=="release").map(([key, label]) => (
              <label className="phase-check" key={key}>
                <input name="modules" type="checkbox" value={key} checked={extra.includes(key)} onChange={e=>setExtra(e.target.checked?[...extra,key]:extra.filter(m=>m!==key))} />
                {label}
              </label>
            ))}
          </div>
        )}
        <p>Payment verification, refunds, team access and settings are owner-only.</p>
      </section>
    </form>
  );
}
