import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import type { BlogPost } from "./blogArticles";

export const getBlogPosts = cache(async (): Promise<BlogPost[]> => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Blog is temporarily unavailable");
  const client = createClient(url, key, { auth: { persistSession: false }, global: { fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }) } });
  const signal = AbortSignal.timeout(8000);
  const posts: BlogPost[] = [];
  for (let start = 0; ; start += 100) {
    const { data, error } = await client.from("taazivo_blog_posts").select("*")
      .order("publish_at", { ascending: false }).order("slug").range(start, start + 99).abortSignal(signal).returns<BlogPost[]>();
    if (error) throw new Error("Blog is temporarily unavailable");
    posts.push(...data);
    if (data.length < 100) return posts;
  }
});
