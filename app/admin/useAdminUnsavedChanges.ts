"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function useAdminUnsavedChanges(dirty: boolean) {
  const ask = useAdminConfirm();
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    function warnUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    async function warnLink(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!target || target.target && target.target !== "_self" || target.hasAttribute("download")) return;
      const next = new URL(target.href, window.location.href);
      if (next.origin !== window.location.origin || next.pathname === window.location.pathname && next.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      if (await ask({ title: "Discard unsaved changes?", action: "Discard & leave", destructive: true })) {
        router.push(next.href);
      }
    }
    window.addEventListener("beforeunload", warnUnload);
    document.addEventListener("click", warnLink, true);
    return () => {
      window.removeEventListener("beforeunload", warnUnload);
      document.removeEventListener("click", warnLink, true);
    };
  }, [dirty, ask, router]);
}
