# Dashboard V2 verification log

Baseline e3fb6be is saved in checkpoint/pre-dashboard-v2-e3fb6be. Local work is on dashboard-v2-implementation. No hosted migrations or deployments were run.

## Foundation

The 29 pre-existing migrations contain definitions for all 76 literal application RPC calls. This does not prove their signatures, grants or presence on the hosted instance. The earlier audits flagged missing migrations, merchant and email configuration, placeholder policy and contact details, payment races, mobile tables and empty workspaces. Check live configuration separately with the owner before release.

A disposable PGlite instance ran the migration chain in filename order except the pg_cron installer. The harness supplies minimal auth.users, auth.uid(), storage objects with RLS and buckets. Core PostgreSQL supplies UUID generation. The pgcrypto extension installation is omitted. SQL fixtures use synthetic identities and roll back. These tests do not contact Supabase Auth, mail, Storage, a bank or a real customer.

Initial failures included a 9:45 pm boundary, private review permissions breaking storage reads, outdated tests for whole-PIN eligibility and unpaid orders, and the prepaid guard rejecting delivery after a shortage discount. The new migration corrects these and separates the review window from the checkout cutoff. Review grace starts at zero until configured by the owner. Existing unverified legacy orders require manual reconciliation. The new tests exercise 9:59:59 and 10:00 pm IST, stale settings, customer denial, capacity, price snapshots, duplicate receipts, payment and stock checks, shortage approval, assigned delivery and retry. All 13 SQL files and three Node tests passed. TypeScript passed.

Chrome uses the real Next.js routes, local fonts and isolated SQL data via a test-only HTTP adapter with simulated Auth. The adapter covers a subset of PostgREST. Screenshots document presentation only. API and RLS acceptance requires a separate Supabase test project or local stack. The shared shell was compared at 1440 × 908 and 390 × 844. A low-contrast cutoff card and narrow mobile header were corrected. The CMS navigation and storefront remain separate.

Production readiness is withheld. Reconcile migration history, backup and recovery, pg_cron, email, bank and environment settings, policies and real support details before considering release. No verified isolated Vercel preview environment is linked locally.

## Core workspaces

D2–17 have 1440 px full-page Chrome captures in screens/. The initial pass showed an oversized product gallery stretching the form, broken chart hydration, a blank SEO frame, and filters wrapping into three lines. Subsequent captures show the corrected gallery, direct preview with published pack price, chart and filters. The mobile overview was checked at 390 px. The data is synthetic and the price history capture shows an empty series. The design has illustrative data. The app must not generate historical records to fill the chart.

The directory now includes customers without orders, and excludes staff-only identities. Customer CSV is restricted to the owner. The new membership RPC adds and removes additional categories in one transaction. Primary membership is protected. The directory and membership tests bring the SQL total to 14.

Open differences include a search field plus explicit Apply in orders, the existing order progress control, an inactive product state instead of separate draft and archive states, a modal media picker, compact pack editing, an additional date toolbar, and a combined pack selector. The preview links to the live product instead of adding items to a staff cart. True file upload, production data parity, permission variants, all form interactions and full responsive acceptance are still open.

## Delivery and payment initiation

D18 shows PIN groups and filters, D19 postal selection and fee settings, D20 confirmed orders by locality and D21 the empty demand state. Captures use the local postal directory. The D19 mobile form stacks vertically. Differences include the extra schedule fields, collapsible address test and batch controls, and a separate address setup link. Demand deferral and populated demand acceptance are open.

The payment page now offers QR download and merchant copy. It hides payment actions after a claim. Checkout remembers the submitted basket in this tab and removes only unchanged lines after a successful claim. The reference is required, immutable and repeat-safe for the customer. Node tests cover encoded merchant and amount and cart changes. SQL covers blank, replaced and reused references. Real app switching, browser clipboard permissions and device QR scans remain unverified.

## Physical fulfillment

D22–26 were compared in Chrome. The first inventory capture was 38 rows long and phone packing required horizontal scrolling to enter issues. The second pass shows eight packs per page and stacked mobile checklist fields. The queue now prints individual slips. D22 retains separate supplier, receipt and wastage controls and has no thumbnails. D23 uses pack-level counts and a separate movement tab. D24 shows pack progress and quality. D25 uses editable fields in the checklist. D26 shows an empty queue with agent management. Assignments still open individual orders. Bulk assignment from the dispatch table and printer output are unverified.

The migration filters packing and dispatch to collected UPI orders and refuses saving an unpaid packing checklist. Cash collection UI was removed. All 14 SQL suites and TypeScript passed, including duplicate packing, partial quantities, packer permission denial, delivery retry, rescheduling and refusal of a cash event. These are database checks. Browser submissions and a real delivery device remain open.

## Finance, staff and customer care

D27–39 have Chrome captures. These replace the earlier empty D21 and D26 captures with a request and an assigned stop. The payment queue now separates claims, ledger, exceptions and refunds. D28 requires independent bank evidence, timestamp and recipient confirmation. D29 shows ₹81 received, ₹60 net and ₹21 due. Approval alone leaves ₹0 issued. A separate capture shows the approved state. D30 separates receipts, delivered sales, expenses and purchase totals, with private order-time cost snapshots. Legacy margins stay unavailable when missing a cost.

D31 uses the existing ticket thread for assignment, public and internal replies. D32–33 add rating and target filters, a live preview, consent, source audit and unpublished default. D34–36 add operational modules, template selection and task views. Role changes clear old extras atomically. The store template starts from order manager with catalog and support. The field template uses a delivery agent with procurement, packing and assigned stop release. Assignment is checked in SQL. Many module permissions still combine reading and writing. There is no general view-only matrix. Finance and settings remain owner-only. The later field-template change was tested in SQL and type checked. Chrome used the prior SQL fixture for the owner view, without an employee invitation or actual email.

D37 adds versioned city and support details for staff, grace and schedule audit. This does not change published policy or contact content. D38 uses the merchant snapshot with a recent password check. D39 shows the manager's route on a phone. SQL tests cover agent isolation. A second phone pass moved the task status into a stacked row. The customer order page now shows refund totals and the payment page distinguishes late credits. Production email, payment compatibility, actual file storage and preview integration remain open.

Run npm run test:isolated from the project root after installing the locked dependencies. PGlite is development-only. In the latest run all 15 database suites and five Node tests passed. The additional suites cover customer-only refund visibility, consent and unpublished testimonials, invalid contact rollback, bank reauthentication claims, adjustment approval, amount mismatch, retry, full and partial refunds, demand deferral and reopening, and employee access changes. Tests simulate JWT claims. No external bank or identity provider was contacted.
