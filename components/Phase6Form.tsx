"use client";

import { startTransition, useActionState, useId, useRef, type ReactNode } from "react";
import type { ActionState } from "@/lib/phase6";

export function Phase6Form({ action, children, label, className, requestKey = false, showId = false }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children: ReactNode; label: ReactNode; className?: string; requestKey?: boolean; showId?: boolean;
}) {
  const request = useRef("");
  const element = useRef<HTMLFormElement>(null);
  const messageId = useId();
  const [state, dispatch, pending] = useActionState(async (previous: ActionState, form: FormData) => {
    if (requestKey) {
      request.current ||= crypto.randomUUID();
      form.set("request", request.current);
    }
    const result = await action(previous, form);
    if (!result.error && requestKey) {
      request.current = "";
      element.current?.reset();
    }
    return result;
  }, {});
  return <form ref={element} className={className} aria-describedby={messageId} onSubmit={(event) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }}>
    {children}
    <button disabled={pending} type="submit">{pending ? "Saving…" : label}</button>
    <div id={messageId} className="phase-form-result">
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}{showId && state.id && <> Reference <strong>{state.id}</strong></>}</p>}
    </div>
  </form>;
}
