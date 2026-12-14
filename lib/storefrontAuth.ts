import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function storefrontOrigin() {
  const configured = process.env.TAAZIVO_SITE_URL?.trim();
  if (configured) return new URL(configured).origin;
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return vercelHost ? `https://${vercelHost}` : "http://localhost:3000";
}

export async function storefrontAuth({ writable = true }: { writable?: boolean } = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: storefrontOrigin().startsWith("https://"),
      path: "/",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        if (!writable) return;
        for (const { name, value, options } of values) jar.set(name, value, options);
      },
    },
  });
}
