import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  const hasSessionCookie = request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
  if (!url || !key || !hasSessionCookie) return NextResponse.next();

  let response = NextResponse.next({ request });
  const auth = createServerClient(url, key, {
    cookieOptions: {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: (process.env.TAAZIVO_SITE_URL ?? "").startsWith("https://") ||
        Boolean(process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL) ||
        request.nextUrl.protocol === "https:",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies, headers) => {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });

  // Refresh session cookies here. Protected pages and actions verify the user with Auth.
  await auth.auth.getSession();
  return response;
}

export const config = { matcher: ["/admin/:path*", "/account/:path*", "/checkout", "/delivery"] };
