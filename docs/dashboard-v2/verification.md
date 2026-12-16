# Dashboard V2 verification and release review

## Three rates and checkout · 16 December 2026

- [x] Verified a private backup of 50 business tables and 127 functions before the approved database update. Compared stored rates after the update. All 37 price records, nine history rows and three cost records matched. No market values were invented.
- [x] Verified the authenticated branch preview at `8cd12c3` showed all three editable fields on Daily Pricing and Products → Selling packs. No live price was edited.
- [x] Verified a complete draft, publish, Products and Shop cycle locally. Verified checkout before and after review, address editing and a new non-default address. Tested widths from 320 to 1440 px. See [screenshots and test results](../storefront-refresh/README.md).
- [ ] Production frontend release remains subject to owner review and approval. The preview shares live data.

## Buyer eligibility, deletion and navigation · 15 December 2026

The approved migration `20261215210000` followed a verified private backup of 50 business tables and a rehearsal of the transaction in PGlite. It installs functions and changes no existing business rows. A read-only check found zero buyers with receipts. Staff accounts and abandoned checkouts are retained outside the customer list. An earlier receipt still counts after a refund.

The isolated build passed TypeScript, 16 SQL suites, nine Node tests and a 22-route dashboard smoke test in Chrome. Authentication and PostgREST were simulated locally. Chrome confirmed cancellation, deletion of two empty categories and two reviews, archival of five products, locality removal, zone archival, paid buyer export and Buy Now. The fixture order survived. Production deletion was not exercised.

On the authenticated Vercel preview at commit `152c40e`, Overview and Daily operations loaded. Customers showed zero paying customers. Products exposed Delete selected and cleared the selection. Category, review, locality and zone controls appeared. The storefront opened Shop and Potato from the home page. No live deletions or purchases were performed.

That preview exposed a product chart issue when the last effective price was older than seven calendar days. The product view now uses up to seven recorded dates from the available history, including the current effective price on its original date. Price Tracker calendar ranges are unchanged. A separate local Chrome run verified the older date and Buy Now with simulated data.

A local Chrome run measured the first visual response and appearance of destination content respectively. Home to Shop took 2 ms and 42 ms, Shop to Product took 22 ms and 50 ms, and Customers to Categories took 8 ms and 322 ms. Measurements used animation frames and DOM markers on a warm local server. These are not hosted timings or full asset load times.

[Buyer directory](comparison.html#D6) · [Products](comparison.html#D8) · [Categories](comparison.html#D13) · [Areas and zones](comparison.html#D18) · [Reviews](comparison.html#D32)

## Hosted database update · 15 December 2026

The owner approved applying the eleven V2 migrations after backup and compatibility checks. A private logical backup covers 46 application tables, migration history, public functions, column metadata, policies and triggers. It excludes Supabase Auth accounts, stored files and the reproducible postal directory. The copy was decompressed, compared with the source and checksummed. Full disaster recovery remains untested.

All 105 public Taazivo function definitions matched the baseline after whitespace and comment normalization. Public columns and types matched. A single transaction applied the eleven selected updates to the linked production database after an isolated rehearsal. Read-only verification confirmed all eleven ledger entries, required schedule fields, directory access controls and ten additional V2 functions.

Existing checkout accepts an optional reference for manual review. V2 requires a reference. Both payment verification paths enforce owner, amount, stock and duplicate checks. The original admin has no bank timestamp field. V2 records the supplied bank timestamp. Use the V2 dashboard for refund issuance and new manual reviews. The preview can access live business data. Use an isolated environment for test submissions.

Local checks passed for 15 SQL suites, seven Node tests, TypeScript and a production build. The 22 Chrome route checks used isolated data with an HTTP adapter. The old schema reproduced missing refund and demand review support. The V2 schema loaded all 22 views including the original three affected pages.

## Initial review before the branch push

**Release withheld on 15 December 2026.** The branch has a working local implementation with partial acceptance across the two specifications. Exact visual parity, hosted integrations and the complete browser journey remain unverified. No merge, push, Vercel deployment, paid integration or production database operation took place.

[Compare all 47 PDF pages](comparison.html) · [Acceptance checklist](checklist.md) · [Chrome captures](screens/) · [Test inventory](tests.md)

## Initial regression results

|Check|Result|Scope|
|---|---|---|
|Isolated PostgreSQL|15 of 15 SQL suites passed|Fresh PGlite database, simulated identities and storage tables. 39 of 40 migration files ran, including all 11 additions. Excludes the scheduler installer and pgcrypto installation.|
|Node|6 of 6 tests passed|Navigation, slugs, catalog selection, UPI amount and cart retention. Node warned about automatic module detection.|
|Chrome|36 checks passed across three runs|Real Next.js pages and actions, simulated sessions and limited PostgREST adapter with PostgreSQL. Runs used separate fixtures.|
|TypeScript and build|Passed|TypeScript with no emit. Optimized Next.js build in an isolated copy with cached font responses and test URLs. Nine CMS content warnings occurred during prerender. Live CMS content was unavailable in the fixture.|
|Visual review|Partial|75 full-page browser captures. All 47 comparison entries and 122 distinct images opened in Chrome. Individual observations are in the comparison. The approval gate remains open on each screen.|
|Source checks|Passed|Git whitespace check, no changed CMS or storefront presentation files. Checkout, customer order status and the delivery workspace have functional UI changes.|

## Phase 6 · storefront and regression

The public home, shop, category directory and price tracker rendered using the test catalog. The customer opened a database-created checkout session. Chrome checked the ₹39 UPI amount, QR image and save link, rejected an invalid reference and submitted a claim. The payment buttons disappeared. The owner recorded matching synthetic bank evidence and Chrome redirected the customer to their new confirmed order. On a separate packed order the buyer saw a ₹21 outstanding adjustment against ₹81 collected and ₹60 net. No money moved. See [QR](screens/40qr.png), [claim](screens/40pay.png), [verification](screens/28.png), [order](screens/40confirmed.png) and [adjustment](screens/40order.png).

The final pass added private, audited staff notes, paid-only workday counts, queue paging, preserved secondary agents during edits and checks against references from late credits. Field staff opened My work and assigned deliveries and were denied the payments route. A populated demand request was deferred and reopened. An approved refund remained unpaid and the wrong issue amount was refused. The final dispatch queue now accepts multiple selections. Database checks reject missing and stale rows and field-user bulk actions. Chrome changed the agent and submitted release for a single already-ready order. SQL separately verified the packed-to-ready transition.

Existing inactive products appear as drafts without changing their visibility. Archive status is separate and reversible. Chrome exercised archive, draft and active transitions on the same synthetic product and checked the stored state and filtered list. Direct publication of an archived product through the old editor path is blocked. Bulk selection is required to restore an archive. A CSV import that tries to activate an archived item must be corrected before it can succeed.

## Resolved defects

- Enforced the 10 PM IST boundary separately from the bank review grace period. Corrected the former 9:45 PM cutoff.
- Excluded unverified orders from operational counts and release. Kept verified orders eligible after an approved shortage. Removed collection actions from delivery.
- Blocked replacement of submitted references, duplicate payments and mismatched refund amounts. Preserved changed cart lines after a claim.
- Fixed chart hydration, product image sizing, the blank saved-product preview, inventory page length and mobile packing inputs.
- The original registration-based rule was superseded by the verified buyer rule above. Restricted note access and checked duplicate submissions.
- Replaced the old 100-row payment query limit with batched reads. Included other assigned agents when saving a zone.

## Open implementation and launch risks

1. D35 still combines read and write permissions for several modules. The owner retains finance, refund approval and settings. Field staff can release assigned orders only. The owner must confirm whether sensitive actions may be delegated before expanding authority. The full independent View and Manage matrix is unfinished.
2. D31 staff-created inbox tickets, D37 notification preferences and D38 optional static QR backup and separate payment-attempt expiry remain incomplete. Grace defaults to zero until configured. The merchant settings and public contact details require owner verification.
3. D8–17 require real storage, media reorder, SEO, populated history, CSV and publishing checks. D22–30 need multi-order browser acceptance, physical print checks and historical financial reconciliation. D33–36 need actual invitation, activation, recovery and suspension checks. Some phone tables use horizontal scrolling.
4. I1–I6 require an isolated Supabase stack with Auth, Storage, PostgREST, email and scheduler support. Confirm migration history and backups, test the entire cart-to-delivery journey with real test sessions, verify device UPI handoff, policy links and recovery. Check public design against a baseline. Confirm that the postal directory is loaded. Screens reflect different moments in separate test runs.
5. No verified, isolated Vercel preview configuration was available. The local adapter is for testing only. Production secrets and customer data must stay out of the preview. No deployment should occur until the applicable review gates are met.

## Phase history

The following notes record intermediate states. The regression section above supersedes older counts and open items. The checkpoint is `checkpoint/pre-dashboard-v2-e3fb6be` and the development branch is `dashboard-v2-implementation`. The initial untracked audit and skill files remain outside the commits.

|Phase|Local change|Main affected areas|
|---|---|---|
|1|7f420be|Admin shell and scoped styles, fonts, checkout schedule, isolated testing|
|2|0945908|Overview, daily work, orders, customers, catalog, category membership and pricing|
|3|320387b|Zone and locality screens, delivery batches, checkout and payment claims|
|4|eacd09b|Procurement, inventory, packing, dispatch and delivery|
|5|eb6b536|Payments, reports, support, reviews, team permissions, settings and customer adjustments|
|6|Regression and acceptance evidence|Customer and catalog actions, dispatch selection, analytics, screenshots and comparison|

## Foundation

The 29 pre-existing migrations contain definitions for all 76 literal application RPC calls. This does not prove their signatures, grants or presence on the hosted instance. The earlier audits flagged missing migrations, merchant and email configuration, placeholder policy and contact details, payment races, mobile tables and empty workspaces. Check live configuration separately with the owner before release.

A disposable PGlite instance ran the migration chain in filename order except the pg_cron installer. The harness supplies minimal auth.users, auth.uid(), storage objects with RLS and buckets. Core PostgreSQL supplies UUID generation. The pgcrypto extension installation is omitted. SQL fixtures use synthetic identities and roll back. These tests do not contact Supabase Auth, mail, Storage, a bank or a real customer.

Initial failures included a 9:45 pm boundary, private review permissions breaking storage reads, outdated tests for whole-PIN eligibility and unpaid orders, and the prepaid guard rejecting delivery after a shortage discount. The new migration corrects these and separates the review window from the checkout cutoff. Review grace starts at zero until configured by the owner. Existing unverified legacy orders require manual reconciliation. The new tests exercise 9:59:59 and 10:00 pm IST, stale settings, customer denial, capacity, price snapshots, duplicate receipts, payment and stock checks, shortage approval, assigned delivery and retry. All 13 SQL files and three Node tests passed. TypeScript passed.

Chrome uses the real Next.js routes, local fonts and isolated SQL data via a test-only HTTP adapter with simulated Auth. The adapter covers a subset of PostgREST. Screenshots document presentation only. API and RLS acceptance requires a separate Supabase test project or local stack. The shared shell was compared at 1440 × 908 and 390 × 844. A low-contrast cutoff card and narrow mobile header were corrected. The CMS navigation and storefront remain separate.

Production readiness is withheld. Reconcile migration history, backup and recovery, pg_cron, email, bank and environment settings, policies and real support details before considering release. No verified isolated Vercel preview environment is linked locally.

## Core workspaces

D2–17 have 1440 px full-page Chrome captures in screens/. The initial pass showed an oversized product gallery stretching the form, broken chart hydration, a blank SEO frame, and filters wrapping into three lines. Subsequent captures show the corrected gallery, direct preview with published pack price, chart and filters. The mobile overview was checked at 390 px. The data is synthetic and the price history capture shows an empty series. The design has illustrative data. The app must not generate historical records to fill the chart.

The later paid-only update excludes accounts without receipts. Customer CSV is restricted to the owner. The new membership RPC adds and removes additional categories in one transaction. Primary membership is protected. The directory and membership tests bring the SQL total to 14.

Open differences include a search field plus explicit Apply in orders, the existing order progress control, an inactive product state instead of separate draft and archive states, a modal media picker, compact pack editing, an additional date toolbar, and a combined pack selector. The preview links to the live product instead of adding items to a staff cart. True file upload, production data parity, permission variants, all form interactions and full responsive acceptance are still open.

## Delivery and payment initiation

D18 shows PIN groups and filters, D19 postal selection and fee settings, D20 confirmed orders by locality and D21 initially the empty demand state. Captures use the local postal directory. The D19 mobile form stacks vertically. Differences include the extra schedule fields, collapsible address test and batch controls, and a separate address setup link. Demand deferral and populated demand acceptance are open.

The payment page now offers QR download and merchant copy. It hides payment actions after a claim. Checkout remembers the submitted basket in this tab and removes only unchanged lines after a successful claim. The reference is required, immutable and repeat-safe for the customer. Node tests cover encoded merchant and amount and cart changes. SQL covers blank, replaced and reused references. Real app switching, browser clipboard permissions and device QR scans remain unverified.

## Physical fulfillment

D22–26 were compared in Chrome. The first inventory capture was 38 rows long and phone packing required horizontal scrolling to enter issues. The second pass shows eight packs per page and stacked mobile checklist fields. The queue now prints individual slips. D22 retains separate supplier, receipt and wastage controls and has no thumbnails. D23 uses pack-level counts and a separate movement tab. D24 shows pack progress and quality. D25 uses editable fields in the checklist. D26 shows an empty queue with agent management. Assignments still open individual orders. Bulk assignment from the dispatch table and printer output are unverified.

The migration filters packing and dispatch to collected UPI orders and refuses saving an unpaid packing checklist. Cash collection UI was removed. All 14 SQL suites and TypeScript passed, including duplicate packing, partial quantities, packer permission denial, delivery retry, rescheduling and refusal of a cash event. These are database checks. Browser submissions and a real delivery device remain open.

## Finance, staff and customer care

D27–39 have Chrome captures. These replace the earlier empty D21 and D26 captures with a request and an assigned stop. The payment queue now separates claims, ledger, exceptions and refunds. D28 requires independent bank evidence, timestamp and recipient confirmation. D29 shows ₹81 received, ₹60 net and ₹21 due. Approval alone leaves ₹0 issued. A separate capture shows the approved state. D30 separates receipts, delivered sales, expenses and purchase totals, with private order-time cost snapshots. Legacy margins stay unavailable when missing a cost.

D31 uses the existing ticket thread for assignment, public and internal replies. D32–33 add rating and target filters, a live preview, consent, source audit and unpublished default. D34–36 add operational modules, template selection and task views. Role changes clear old extras atomically. The store template starts from order manager with catalog and support. The field template uses a delivery agent with procurement, packing and assigned stop release. Assignment is checked in SQL. Many module permissions still combine reading and writing. There is no general view-only matrix. Finance and settings remain owner-only. The later field-template change was tested in SQL and type checked. Chrome used the prior SQL fixture for the owner view, without an employee invitation or actual email.

D37 adds versioned city and support details for staff, grace and schedule audit. This does not change published policy or contact content. D38 uses the merchant snapshot with a recent password check. D39 shows the manager's route on a phone. SQL tests cover agent isolation. A second phone pass moved the task status into a stacked row. The customer order page now shows refund totals and the payment page distinguishes late credits. Production email, payment compatibility, actual file storage and preview integration remain open.

Run npm run test:isolated from the project root after installing the locked dependencies. PGlite is development-only. In the latest run all 15 database suites and five Node tests passed. The additional suites cover customer-only refund visibility, consent and unpublished testimonials, invalid contact rollback, bank reauthentication claims, adjustment approval, amount mismatch, retry, full and partial refunds, demand deferral and reopening, and employee access changes. Tests simulate JWT claims. No external bank or identity provider was contacted.

## Product archive retention

In [desktop Chrome](screens/product-archive.png) and [mobile layout](screens/product-archive-mobile.png), the Archived tab shows a Super Admin action for selected products. The isolated browser test archived two products, cancelled the confirmation, verified both were still present and then permanently deleted both. No live records were used for the test.

The first delete preserves the original archive time. Restoring to Active or Draft clears it. The hourly job removes up to 250 eligible products per run after 720 hours. Order, procurement, inventory, batch and open payment references protect products. Shared image files remain intact. Manual deletion checks the exact archive time and rejects the entire selection if any product is stale or protected.

Run `npm run test:isolated` for the retention boundary, permissions, history, stale selections, draft cleanup and audit checks. The isolated database skips pg_cron migrations. The schedule and command were checked separately using a mock scheduler. Verify the active job named `taazivo-product-retention` in `cron.job` after applying both migrations.
