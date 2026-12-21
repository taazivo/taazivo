export type EmailSession = { type: "invite" | "recovery"; access: string; refresh: string };

// Browsers forward the fragment through the server redirect, but never send it to the callback.
export function readEmailLink(url: URL): EmailSession | "confirmed" | "reset" | "link-error" | null {
  const params = new URLSearchParams(url.hash.slice(1));
  const type = params.get("type");
  const notice = url.searchParams.get("account");
  if (params.has("access_token") || params.has("refresh_token") || params.has("error_code") || params.has("error")) {
    url.hash = "";
    url.searchParams.delete("account");
    const access = params.get("access_token");
    const refresh = params.get("refresh_token");
    if (params.has("error") || params.has("error_code") || !access || !refresh) return "link-error";
    if (type === "invite" || type === "recovery") return { type, access, refresh };
    return type === "signup" ? "confirmed" : "link-error";
  }
  if (notice !== "confirmed" && notice !== "reset" && notice !== "link-error") return null;
  url.searchParams.delete("account");
  return notice;
}
