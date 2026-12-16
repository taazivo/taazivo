"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Trash2 } from "lucide-react";
import { deleteSelection, type DeleteKind } from "./deleteActions";

const details = {
  product:
    "Products move to Archived and disappear from the store. You can restore them later.",
  review: "These reviews will be permanently removed.",
  category:
    "Only empty categories can be permanently removed. Include any subcategories.",
  zone: "This stops new deliveries in every locality of the selected zones. Past orders stay intact.",
  area: "These localities will stop accepting new orders. Existing orders stay intact.",
};
const plural = {
  product: "products",
  category: "categories",
  review: "reviews",
  area: "areas",
  zone: "zones",
};

export function DeleteButton({
  kind,
  ids,
  onDone,
  name,
  disabled,
  retentionEnabled,
}: {
  kind: DeleteKind;
  ids: string[];
  onDone?: () => void;
  name?: string;
  disabled?: boolean;
  retentionEnabled?: boolean;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const ask = useAdminConfirm();
  async function remove() {
    const warning = kind === "product" && retentionEnabled
      ? "Products move to Archived and leave the store. Restore them within 30 days before automatic permanent deletion. Protected records are kept."
      : details[kind];
    if (!await ask({
      title: `Delete ${name || ids.length + " " + (ids.length === 1 ? kind : plural[kind])}?`,
      description: warning,
      action: kind === "product" ? "Move to Archived" : "Delete",
      destructive: true,
    })) return;
    setMessage("");
    start(async () => {
      try {
        const result = await deleteSelection(kind, ids);
        if (result.error) setMessage(result.error);
        else onDone?.();
      } catch {
        setMessage("Connection interrupted. Refresh to check the selection.");
      }
    });
  }
  return (
    <>
      <button
        type="button"
        className="admin-secondary ops-delete"
        onClick={remove}
        aria-label={name ? "Delete " + kind + " " + name : undefined}
        disabled={disabled || pending || !ids.length || ids.length > 250}
      >
        <Trash2 aria-hidden size={15} />
        {pending ? "Deleting…" : name ? "Delete " + kind : "Delete selected"}
      </button>
      {ids.length > 250 && (
        <span role="alert">Choose up to 250 at a time.</span>
      )}
      {message && (
        <span role="alert" className="admin-error">
          {message}
        </span>
      )}
    </>
  );
}

const Selection = createContext<{
  ids: string[];
  toggle: (id: string) => void;
} | null>(null);

export function SelectRow({ id, name }: { id: string; name: string }) {
  const selection = useContext(Selection)!;
  return (
    <input
      type="checkbox"
      className="ops-select"
      aria-label={"Select " + name}
      checked={selection.ids.includes(id)}
      onChange={() => selection.toggle(id)}
    />
  );
}

export function BulkList({
  kind,
  ids,
  onDeleted,
  children,
}: {
  kind: DeleteKind;
  ids: string[];
  onDeleted?: (ids: string[]) => void;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const visible = new Set(ids);
  const active = selected.filter((id) => visible.has(id));
  function toggle(id: string) {
    setSelected(
      active.includes(id) ? active.filter((v) => v !== id) : [...active, id],
    );
  }
  return (
    <Selection.Provider value={{ ids: active, toggle }}>
      {!!ids.length && (
        <div className="ops-bulk">
          <label>
            <input
              className="ops-select"
              type="checkbox"
              checked={active.length === ids.length}
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    active.length > 0 && active.length < ids.length;
              }}
              onChange={(e) => setSelected(e.target.checked ? ids : [])}
            />{" "}
            Select all visible {plural[kind]}
          </label>
          {!!active.length && (
            <>
              <b>{active.length} selected</b>
              <DeleteButton
                kind={kind}
                ids={active}
                onDone={() => {
                  onDeleted?.(active);
                  setSelected([]);
                }}
              />
              <button
                type="button"
                className="admin-secondary"
                onClick={() => setSelected([])}
              >
                Clear selection
              </button>
            </>
          )}
        </div>
      )}
      {children}
    </Selection.Provider>
  );
}
