import { NextRequest, NextResponse } from "next/server";
import { storefrontAuth, storefrontOrigin } from "@/lib/storefrontAuth";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const destination = new URL("/", storefrontOrigin());
  destination.searchParams.set("account", "link-error");

  try {
    const auth = await storefrontAuth();
    const code = searchParams.get("code");
    const token = searchParams.get("token_hash");
    const type = searchParams.get("type");
    const recovery = searchParams.get("flow") === "recovery" || type === "recovery";
    if (auth && code) {
      const { error } = await auth.auth.exchangeCodeForSession(code);
      if (!error) destination.searchParams.set("account", recovery || type === "invite" || searchParams.get("flow") === "invite" ? "reset" : "confirmed");
    } else if (auth && token && (type === "email" || type === "signup" || type === "invite" || type === "recovery")) {
      const { error } = await auth.auth.verifyOtp({ token_hash: token, type });
      if (!error) destination.searchParams.set("account", recovery || type === "invite" || searchParams.get("flow") === "invite" ? "reset" : "confirmed");
    }
  } catch { /* Return visitors to the account dialog if the authentication provider is unavailable. */ }

  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
