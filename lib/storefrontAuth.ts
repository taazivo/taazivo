import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function storefrontOrigin() {
  return new URL(process.env.TAAZIVO_SITE_URL || "http://localhost:3000").origin;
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
