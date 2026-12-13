# Taazivo Admin and Operations Dashboard

## Existing implementation audit

- The storefront uses Next.js 15 App Router, React, TypeScript, Tailwind, and page-specific styles. Its root currently renders shared storefront navigation and a client-side cart.
- The existing Supabase integration exposes categories, products, product images, product variants, current prices, and selling-price history. All six were confirmed through read-only hosted table requests and a PostgreSQL schema inventory through the Supabase Management API. The hosted project contained these six tables before Phase 1.
- The checked-in catalog migration stores prices as integer paise and exposes active, non-demo catalog rows through RLS. The public catalog API and tracker also use local fallback data when the catalog or history is incomplete. The administration overview must use database rows only.
- Customer Auth already has email and password flows with server-owned session cookies. PIN 302026 is served by the application allowlist. Orders, profiles, delivery zones, and business settings were absent from the hosted public schema before Phase 1. The cart is local, online checkout is disabled, and Contact opens an email draft.
- Homepage, category, About, Farmers, and other page content is authored in code. Blog articles are also authored in code. Changing either requires a publishing model and frontend integration in a later phase.

## Architecture and routes

The administration UI lives under `/admin`. It shares the existing logo and Supabase Auth backend. Route-specific styles and a separate dashboard frame keep it independent of storefront navigation and cart state.

| Route | Purpose | Access |
| --- | --- | --- |
| `/admin/login` | Email and password staff sign-in | Public entry |
| `/admin` | Overview, live catalog metrics for catalog-authorized staff, and next cutoff | Verified staff |
| `/admin/settings` | Configure the order cutoff and view recent settings changes | Super Admin |
| `/admin/catalog` | Read-only status of active products and available pricing records | Super Admin or Product Manager |

The shell has a collapsible sidebar, fixed header, breadcrumb, permission-filtered workspace search, notifications based on real settings changes, and a sign-out menu. Website, operations, and product navigation are organized into the three requested divisions. Workspace links appear as their features are available.

The UI uses the requested green, cream, neutral and border tokens with the existing DM Sans family. The working area places a compact metric row above two panels for the order cutoff and catalog coverage, with release status shown where operational data is still unavailable.

## Database gaps and migration sequence

| Area | Reuse | Implement in |
| --- | --- | --- |
| Identity and administration | Supabase Auth users | Phase 1 staff roles, settings, and audit |
| Website | Approved React components, local assets | Phase 2 typed page content, media, revisions and publication |
| Catalog and pricing | Categories, products, images, variants, current prices and history | Phase 3 enrich existing catalog and add transactional draft/publish |
| Checkout and fulfillment | Existing catalog and PIN availability | Phase 4 addresses, delivery zones, batches, orders and immutable price/address snapshots |
| Warehouse and dispatch | Future confirmed orders and reserved quantities | Phase 5 procurement, inventory, packing, assignment and delivery |
| Finance and communications | Future orders and existing customer Auth | Phase 6 verified payments, reports, articles, reviews, support and notifications |

Phase 1 adds `taazivo_staff_roles`, `taazivo_business_settings` and `taazivo_admin_audit`. Staffing is an explicit owner-managed grant tied to a confirmed Auth user ID. It does not use editable profile metadata. The application checks both a verified user and the user's database role on protected reads and actions. Staff can read their own role. Only Super Admin can view audit records or invoke the cutoff write. SQL validates the setting and writes its audit record in the same transaction. A settings version check prevents concurrent edits from silently overwriting one another.

## Safe rollout

1. Apply the catalog and Phase 1 migrations to a disposable database and run `supabase/tests/admin_phase_1.sql`.
2. Confirm the hosted catalog baseline and obtain authorization before running the Phase 1 migration on the hosted project.
3. Run the additive Phase 1 migration with a database owner. It changes no existing catalog rows, creates no production jobs, and grants no user an admin role.
4. After the intended administrator verifies their Supabase Auth account, grant the role using their confirmed UUID in the SQL Editor. Replace the sample UUID with the approved account's UUID.

   ```sql
   insert into public.taazivo_staff_roles (user_id, role)
   select id, 'super_admin'
   from auth.users
   where id = '00000000-0000-0000-0000-000000000000'
     and email_confirmed_at is not null;
   ```

5. Verify the hosted application with a Super Admin and a non-staff test account. If access needs to be removed, revoke the affected role assignment first. Retain settings and audit records for review.

## Phase 1 checklist

- Audit local code and the reachable hosted schema.
- Isolate the admin routes, protect sign-in, and apply role checks at the app and database boundaries.
- Connect settings reads and writes, with validation, concurrency control, and audit history.
- Connect live catalog metrics and show explicit unavailable states for orders, customers, delivery and finance until their sources exist.
- Verify the local migration, role policies, responsive navigation, sign-in redirects and public storefront regression.
- Verify hosted access after the approved migration and first staff grant. Complete this gate before beginning Phase 2.

## Phase 1 files

- `app/admin/` contains sign-in, the admin shell, overview, catalog status, business settings, cutoff confirmation and error/loading states.
- `lib/adminPermissions.ts`, `lib/adminData.ts`, and `lib/adminTime.ts` contain permissions, authenticated reads and IST cutoff calculation.
- `middleware.ts` refreshes existing Auth sessions on admin requests. `components/RootFrame.tsx`, `app/layout.tsx` and `lib/storefrontAuth.ts` separate the admin frame and support read-only cookie access in Server Components.
- `supabase/migrations/20261211173227_admin_phase_1.sql` is the additive migration. `supabase/tests/admin_phase_1.sql` is the authorization and audit regression test.

## Deployment status

The authorized hosted migration was applied to project `wjfkfkbotekdvevazaje` and recorded as version `20261211173227`. All three tables have RLS enabled and anonymous callers lack access to the staff table and cutoff mutation. The approved first Super Admin role was granted and verified after the owner created and confirmed the Auth account. The catalog tables predate the migration ledger and were left untouched. Reconcile that catalog baseline before running a bulk migration push. The existing Next.js dependency still pulls in a PostCSS version reported by npm audit. Review the framework dependency patch before making the dashboard public.

Hosted Auth requires email confirmation. The two approved `localhost:3000` confirmation and recovery callbacks were added after the migration. Existing redirects and the site URL were preserved. Resend is the selected SMTP provider and has not been connected yet.

## Verification

- The production build and TypeScript checks passed. The public storefront and delivery PIN checker continued to work after the migration. An anonymous hosted request was denied access to all three admin tables.
- PostgreSQL regression tests covered role isolation, invalid settings, direct-update denial, stale versions and auditing. Browser tests used a disposable database to verify admin authentication, the HttpOnly cookie, workspace search, mobile sidebar, cutoff confirmation, notifications, role-gated routes and sign-out.
- The local Auth fixture covered storefront signup, sign-in, session persistence, sign-out and password recovery without sending live email.

## Signup email setup

1. Verify the sender domain in Resend. Connect the project through Resend's Supabase integration, or enter `smtp.resend.com`, port `465`, user `resend`, and a sending-only Resend key in the Supabase SMTP settings. The browser and storefront environment do not need the SMTP secret. [Resend SMTP setup](https://resend.com/changelog/smtp-service)
2. Localhost callbacks are already approved. For a deployment, allow the exact callback URLs for the deployed storefront origin and configure the application's `TAAZIVO_SITE_URL` to match. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. Verify signup and password recovery with an address authorized for testing. Confirm the intended administrator's email before applying the first role grant.
