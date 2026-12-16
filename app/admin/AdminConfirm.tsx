"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode, startTransition } from "react";
import { AlertTriangle, ClipboardCheck, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Confirmation = {
  title: string;
  description?: string;
  action: string;
  destructive?: boolean;
  changes?: { sku: string; label: string; from: string; to: string }[];
};
type Ask = (options: Confirmation) => Promise<boolean>;
const ConfirmContext = createContext<Ask | null>(null);

export function useAdminConfirm() {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("Missing AdminConfirmProvider");
  return ask;
}

export function AdminConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<Confirmation | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const resolve = useRef<((accepted: boolean) => void) | null>(null);
  const pathname = usePathname();

  const ask = useCallback<Ask>((next) => new Promise<boolean>((done) => {
    if (resolve.current) return done(false);
    resolve.current = done;
    setOptions(next);
  }), []);

  const finish = useCallback((accepted: boolean) => {
    dialog.current?.close();
    resolve.current?.(accepted);
    resolve.current = null;
    setOptions(null);
  }, []);

  useEffect(() => {
    if (options) dialog.current?.showModal();
  }, [options]);
  useEffect(() => () => finish(false), [finish, pathname]);

  const Icon = options?.destructive ? AlertTriangle : ClipboardCheck;
  return <ConfirmContext.Provider value={ask}>
    {children}
    {options && <dialog ref={dialog} className="admin-confirm" data-danger={options.destructive}
      aria-labelledby="admin-confirm-title" aria-describedby={options.description ? "admin-confirm-note" : undefined}
      onCancel={event => { event.preventDefault(); finish(false); }}
      onClick={event => { if (event.target === event.currentTarget) finish(false); }}>
      <div>
        <header>
          <span><Icon aria-hidden="true" /></span>
          <h2 id="admin-confirm-title">{options.title}</h2>
          <button type="button" aria-label="Close" onClick={() => finish(false)}><X /></button>
        </header>
        {options.description && <p id="admin-confirm-note">{options.description}</p>}
        {options.changes && <ul>{options.changes.map(({ sku, label, from, to }, i) =>
          <li key={i}><span>{sku}<small>{label}</small></span><span>{from} → <b>{to}</b></span></li>
        )}</ul>}
        <footer>
          <button type="button" className="admin-secondary" onClick={() => finish(false)}>Cancel</button>
          <button type="button" className="admin-primary" onClick={() => finish(true)}>{options.action}</button>
        </footer>
      </div>
    </dialog>}
  </ConfirmContext.Provider>;
}

// Capture form fields before awaiting user input and dispatch the action only once.
export function useConfirmedSubmit(action: (data: FormData) => void, options: Confirmation) {
  const ask = useAdminConfirm();
  return async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (await ask(options)) startTransition(() => action(data));
  };
}
