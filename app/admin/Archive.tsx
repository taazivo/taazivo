"use client";
import { useActionState } from "react";
import { archiveRecord } from "./orderActions";

export function Archive({
  kind,
  id,
  blocked,
}: {
  kind: "order" | "zone";
  id: string;
  blocked?: boolean;
}) {
  const [state, action, pending] = useActionState(archiveRecord, {});
  return (
    <form
      action={action}
      className="catalog-admin-toolbar"
      onSubmit={(event) => {
        if (
          !confirm(
            `Archive this ${kind} from the dashboard? Historical records will be retained.`,
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button
        className="admin-secondary"
        style={{ color: "#a52922" }}
        disabled={pending || blocked}
      >
        {kind === "zone" ? "Delete zone" : "Archive order"}
      </button>
      <small>
        {blocked
          ? "Deliver or cancel the order first."
          : "Archives this record and preserves history."}
      </small>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
