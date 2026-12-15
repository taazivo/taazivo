/* Run from the project root with @electric-sql/pglite 0.6.3 available. This disposable database never reads .env or connects to Supabase. */
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;grant usage on schema auth,storage to anon,authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz, raw_user_meta_data jsonb,created_at timestamptz,last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table storage.objects(id uuid,bucket_id text,name text,owner uuid,owner_id text);
alter table storage.objects enable row level security; grant all on storage.objects to authenticated,anon; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`);
for (let f of fs.readdirSync("supabase/migrations").sort()) {
  if (f.includes("cron")) continue;
  let sql = fs.readFileSync("supabase/migrations/" + f, "utf8").replace("create extension if not exists pgcrypto;", "");
  try {
    await db.exec(sql);
  } catch (e) {
    console.log(f, e.message, e.detail, e.where, sql.slice(Math.max(0, e.position - 80), +e.position + 120));
    process.exit(1);
  }
}
console.log("migrations OK");
for (const dir of ["tests", "supabase/tests"])
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
    try {
      await db.exec(fs.readFileSync(dir + "/" + file, "utf8"));
      console.log("PASS", file);
    } catch (e) {
      console.log("FAIL", file, e.message, e.where?.slice(0, 850));
      process.exitCode = 1;
      await db.exec("rollback");
    }
  }
await db.close();
