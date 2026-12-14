# Taazivo desktop admin redesign

The 75-page reference was rendered and reviewed page by page. The table maps each design to the closest implemented route and records remaining differences. A browser capture verifies the visible screen at 1440 × 960 with isolated sample data. It does not establish feature parity for a row marked Shared styling, Partial, or Existing.

## Implementation

- The admin shell separates Business Management and Website CMS, with compact tables, input spacing, native checkboxes, reachable actions and responsive navigation.
- Catalog flows reuse the existing product, category, price, CSV and storage backend. Product tabs, gallery controls, category assignment, catalog readiness and pricing review add to those workflows.
- The visual editor uses the actual storefront components. An authenticated, same-origin preview displays in-memory edits, published/draft comparison and three viewport sizes. Existing revision locks, publication controls and media restrictions remain in force.
- Team setup grants existing roles to email-confirmed accounts. Suspending a staff member revokes the staff role and preserves their staff profile and audit entries. Existing role permissions are enforced by the application and PostgreSQL. Global search queries only the workspaces allowed for that role.
- Operations, checkout, billing, packing, support and reviews continue to use their existing records and actions. Shared styling was updated across these workspaces. Dedicated layouts and missing features are listed per screen.

## Follow-up implementation

- Service Area Manager shows configured PIN and locality coverage, fees and capacity. The address test calls the same eligibility endpoint as the storefront. Map boundaries and live GPS are out of scope per the owner.
- Team Tasks supports manual assignment to active staff, IST deadlines, priority, status filters, paging and CSV export. Assigned staff can update their own tasks. Delivery agents can update open tasks on their delivery screen. Team profiles show recent access and task activity.
- Website Studio now includes Theme & SEO, with storefront typography, primary button colors and radius, default metadata, a social image and desktop/mobile previews of the actual Shop page. Drafts use existing CMS revisions, and changes take effect after publication.
- Blog editors can preview a saved article in its real storefront layout. Access to the preview is restricted to website editors.

## Database and verification

| Item | Result |
|---|---|
| Git checkpoint | `checkpoint/desktop-admin-before-redesign` at `89e650b` |
| `20261214233000_admin_catalog_media.sql` | Local PostgreSQL migration passed. Adds atomic product media alt text, idempotent additional-category assignment, and storage protection for referenced category images. |
| `20261214234000_admin_team_workspace.sql` | Local PostgreSQL migration passed. Adds the owner-only staff directory, profile updates and access suspension. |
| `20261214235000_admin_order_value.sql` | Local PostgreSQL migration passed. Adds a role-gated seven-day order value aggregate in IST. |
| SQL regression | Eight suites passed against isolated PGlite. Tests covered anonymous and staff permissions, owner protections, suspension, price publishing, CMS, orders and catalog media. The hosted `pg_cron` extension was outside this run. |
| TypeScript and production build | Passed. The isolated Next.js build used the repository’s local font test responses. |
| JavaScript regression | Three tests passed for workspace routing, slug handling and catalog filtering. |
| Responsive browser checks | Overview, products, add-product and CMS editor passed horizontal-overflow checks at 390, 768, 1280, 1440, 1600 and 1920px. |
| Browser interactions | Catalog search, checkbox sizing, product slug and upload retry, media selection, unsaved CMS updates, undo/redo, comparison view and preview permissions verified with sample data. |
| `20261215000000_admin_team_tasks.sql` | Applied in isolated PGlite. The task suite verifies assignment retries, version conflicts, assignee visibility and guest/staff access boundaries. |
| Follow-up verification | Nine SQL suites, three JavaScript tests, TypeScript and the isolated production build passed. Local Chrome verified task assignment and status, PIN coverage, saved theme draft, Shop preview, published comparison, mobile overflow and private blog preview access. |
| Hosted status | The redesign branch has four new migrations. Hosted migration execution, live deployment and SMTP invitation tests are pending. |

The main outstanding work includes staff invitations, editable multi-module permissions, automatic task assignment and page-specific redesigns for the operational screens marked below.

## Page-by-page checklist

| PDF | Screen | Route or state | Existing or implemented functionality | Design work | Remaining difference or dependency | Status | Visual verification |
|---:|---|---|---|---|---|---|---|
| 1 | Business overview | `/admin` | Cutoff, daily order value, collections, delivery counts, priorities | Reference layout with real seven-day IST order totals and contextual actions | Order value uses the new migration | Redesigned | Captured at 1440 × 960 |
| 2 | Staff sign-in | `/admin/login` | Supabase sign-in and password recovery | Reference split-panel layout and recovery form | Persistent-device choice needs an agreed staff session policy | Redesigned | Captured at 1440 × 960 |
| 3 | Daily operations | `/admin/fulfillment` | Cutoff, closed batches, confirmed orders, packing and dispatch status | Shared controls and typography | Individual card positions and all PDF actions still need a dedicated pass | Shared styling | Captured at 1440 × 960 |
| 4 | Products | `/admin/products` | Catalog DB listing, prices, bulk availability and CSV | Search, thumbnail rows, sorting, filter tabs and pagination | Row edit link remains direct; no full actions menu | Redesigned | Captured at 1440 × 960 |
| 5 | Add product | `/admin/products/new` | Product, selling pack, and media save | Four tabs, cover, picker, dropzone, category chips and visibility switches | Inactive is the draft state; there is no separate product revision model | Redesigned | Captured at 1440 × 960 |
| 6 | Edit product | `/admin/products/[id]` | Product and pack editing | Current media, reorder, replace, remove and alt text | Alt text persistence uses the new migration | Redesigned | Captured at 1440 × 960 |
| 7 | Product selling packs | `/admin/products/[id]` | SKU, units, quantities, stock, order limits and recorded cost | Dedicated selling packs tab | Pack cards use existing form fields | Redesigned | Captured at 1440 × 960 |
| 8 | Product SEO and storefront preview | `/admin/products/[id]` | SEO attributes and storefront route | Live search snippet and actual saved product page preview | An unsaved/inactive item shows a preview card; active unpriced products can be unavailable | Partial | Captured at 1440 × 960 |
| 9 | Categories | `/admin/categories` | Existing hierarchy and counts | Searchable table, images, hierarchy, display order and assignment links | No tree drag-and-drop | Redesigned | Captured at 1440 × 960 |
| 10 | Add category | `/admin/categories/new` | Category and banner metadata save | Two-column editor, generated slug, upload and picker | Parent uses a native selector; storefront access to new uploads uses the media migration | Redesigned | Captured at 1440 × 960 |
| 11 | Edit category | `/admin/categories/[id]` | Category edit and storefront link | Media previews, file replacement and SEO section | Unpublished preview uses only the local asset preview | Partial | Captured at 1440 × 960 |
| 12 | Select product images | Product editor dialog | Bundled and existing catalog media | Searchable reusable dialog, collection filters and thumbnails | Private CMS folders stay role-scoped | Redesigned | Captured at 1440 × 960 |
| 13 | Daily pricing | `/admin/pricing` | Price drafts, bulk/CSV, schedule and publish | Metrics, category and status filters, pagination and row selection | Future prices open by date | Redesigned | Captured at 1440 × 960 |
| 14 | Price history | `/admin/pricing/history` | Historical prices, pack filter and pagination | Shared tables and form controls | PDF chart layout needs its own pass | Shared styling | Captured at 1440 × 960 |
| 15 | Catalog readiness | `/admin/catalog` | Catalog counts and coverage | Readiness table, price-due/missing-media/inactive filters and pagination | No date filter for the readiness view | Redesigned | Captured at 1440 × 960 |
| 16 | Orders | `/admin/orders` | Search, date/payment/zone filters, CSV and bulk status actions | Shared spacing, table cells and status chips | Existing more granular order tabs retained | Shared styling | Captured at 1440 × 960 |
| 17 | Order detail | `/admin/orders/[id]` | Stored address and price, order progress, agent, status history and notes | Shared detail cards, form controls and status presentation | Card arrangement remains close to original workflow | Shared styling | Captured at 1440 × 960 |
| 18 | Area-wise orders | `/admin/area-orders` | Area list, delivery dates and assignments | Shared compact shell and tables | Dedicated area layout pending | Shared styling | Captured at 1440 × 960 |
| 19 | Service area manager | `/admin/delivery-zones` | Delivery zones, PIN/locality rules, fees and capacity | Coverage counts, rules list and address test | Geographic discovery and polygons excluded by owner | Redesigned | Follow-up Chrome with sample data |
| 20 | Delivery coverage | `/admin/delivery-zones/[id]` | Stored rules and the storefront eligibility test | Zone form and address test | Map boundary preview and point-in-polygon checkout excluded by owner | Redesigned | Shared test verified via Service Area Manager |
| 21 | Delivery batches | `/admin/delivery-batches` | Batch filters, cutoff, locking and counts | Shared tables/forms | Dedicated batch layout pending | Shared styling | Captured at 1440 × 960 |
| 22 | Batch detail | `/admin/delivery-batches/[id]` | Batch order detail, required packs, print and status | Shared tables/cards | Dedicated batch layout pending | Shared styling | Captured at 1440 × 960 |
| 23 | Procurement | `/admin/procurement` | Demand, quantities, purchase balance, costs, wastage and CSV | Shared tables with compact controls | Dedicated procurement layout pending | Shared styling | Captured at 1440 × 960 |
| 24 | Purchase and supplier forms | `/admin/procurement` | Supplier records and real receipts | Shared controls/validation | Inline forms retain existing placement | Shared styling | Captured at 1440 × 960 |
| 25 | Inventory | `/admin/inventory` | Available packs, reservations, filters and movement history | Shared table controls | Dedicated inventory layout pending | Shared styling | Captured at 1440 × 960 |
| 26 | Stock detail | `/admin/inventory?variant=[id]` | Inventory counts, movement actions and stock history | Shared forms and tables | Uses in-page form and movements | Shared styling | Captured at 1440 × 960 |
| 27 | Packing queue | `/admin/packing` | Orders by date and zone | Shared table styling | Dedicated queue layout pending | Shared styling | Captured at 1440 × 960 |
| 28 | Packing checklist | `/admin/packing?order=[id]` | Packed quantity, QA, shortage approvals and label | Shared controls | Dedicated checklist layout pending | Shared styling | Captured at 1440 × 960 |
| 29 | Dispatch and delivery tracker | `/admin/dispatch` | Assignments, sequence, hand-off and delivery progress | Shared tables and filters | Live GPS excluded by owner | Partial | Captured at 1440 × 960 |
| 30 | Delivery agent management | `/admin/dispatch` | Roster, agent availability and assigned zones | Shared form controls | Roster remains in dispatch; dedicated view pending | Shared styling | Captured at 1440 × 960 |
| 31 | Area demand | `/admin/area-demand` | Unserved PIN enquiries and locality demand | Shared tables and status chips | Dedicated demand layout pending | Shared styling | Captured at 1440 × 960 |
| 32 | Customers | `/admin/customers` | Customer history and area derived from authorized orders | Shared table and metrics | Dedicated directory layout pending | Shared styling | Captured at 1440 × 960 |
| 33 | Customer profile | `/admin/customers/[id]` | Customer order activity and addresses from snapshots | Shared cards and tables | Dedicated profile layout pending | Shared styling | Captured at 1440 × 960 |
| 34 | Payments | `/admin/payments` | COD, verified payment ledger and authorized refunds | Shared tables and controls | Dedicated finance layout pending | Shared styling | Captured at 1440 × 960 |
| 35 | Record payment or refund | `/admin/payments` | Role-restricted receipt and refund forms | Shared form controls | Existing offline reconciliation retained; live gateway not configured in this work | Shared styling | Captured at 1440 × 960 |
| 36 | Business analytics | `/admin/reports` | Date filters, real finance, exports and estimates | Shared cards and tables | Reference-specific chart set pending; estimates retain their current-cost label | Shared styling | Captured at 1440 × 960 |
| 37 | Customer support | `/admin/support` | Inbox, status filters and assignments | Shared table styling | Dedicated inbox layout pending | Shared styling | Captured at 1440 × 960 |
| 38 | Support ticket | `/admin/support/[id]` | Ticket detail, internal notes, replies and status | Shared forms and cards | Dedicated ticket layout pending | Shared styling | Captured at 1440 × 960 |
| 39 | Reviews | `/admin/reviews` | Moderation and review status | Shared styles | Dedicated reviews layout pending | Shared styling | Captured at 1440 × 960 |
| 40 | Notifications | `/admin/notifications` | Feed, unread state and navigation | Shared toolbar and screen styles | Dedicated feed layout pending | Shared styling | Captured at 1440 × 960 |
| 41 | Team and permissions | `/admin/team` | Owner-only staff directory and profile status | New table for role, employee and access status | Team migration required | Added | Captured at 1440 × 960 |
| 42 | Add team member | `/admin/team/new` | Grant staff role to a confirmed account | New owner-only staff form with validated data | Invite/resend requires email activation integration | Partial | Captured at 1440 × 960 |
| 43 | Roles and custom permissions | `/admin/team/[id]` | Existing role mappings, DB enforcement and suspension | Owner can change existing staff role and suspend access | Editable grant templates and multiple module permissions require coordinated RLS migration across existing policies | Partial | Related screen captured on p. 44 |
| 44 | Employee profile | `/admin/team/[id]` | Name, code, email, mobile, role and account status | Owner-only editing and recent staff activity | Latest 20 matching events | Redesigned | Captured at 1440 × 960 |
| 45 | Team tasks | `/admin/team/tasks` | Manual assignment, status, priority, due date, CSV and task history | Dedicated metrics, filters, table and assignment dialog | Automatic operational task generation pending | Partial | Follow-up Chrome and SQL with sample data |
| 46 | Business settings | `/admin/settings` | Versioned cutoff setting and audit | Shared form styling and existing confirmation | Other PDF organization settings deferred | Partial | Captured at 1440 × 960 |
| 47 | Website CMS overview | `/admin/website` | Real published preview and draft/media counts | Separate CMS sidebar and visual editor access | Sample reference counts are replaced by actual counts | Redesigned | Captured at 1440 × 960 |
| 48 | Pages and templates | `/admin/website#cms-pages` | Catalog of editable pages and templates | Image rows, published/draft status and direct edit links | Pages live within overview | Redesigned | Reference reviewed, local capture pending |
| 49 | Homepage editor | `/admin/website/home` | Current storefront defaults and draft actions | Three-panel editor, protected immediate preview, device sizes, section settings and undo/redo | Native sections still share a settings panel; custom section styling choices are constrained | Partial | Captured at 1440 × 960 |
| 50 | Shop editor | `/admin/website/shop` | Shop text, banners and actual shop preview | Three-panel editor and direct media picker/upload | Existing shop section layout is fixed | Redesigned | Captured at 1440 × 960 |
| 51 | Category template editor | `/admin/website/category-vegetables` | Individual category documents and all-categories template | Shared visual editor and real page preview | Category data and taxonomy use category management | Redesigned | Captured at 1440 × 960 |
| 52 | Product template editor | `/admin/website/product` | Product template with product placeholders | Actual sample product storefront and reusable settings | Preview uses the tomato route and its available catalog data | Redesigned | Captured at 1440 × 960 |
| 53 | Price Tracker editor | `/admin/website/tracker` | Price Tracker banner and content | Same visual editor and device previews | Pricing data comes from separate pricing workspace | Redesigned | Captured at 1440 × 960 |
| 54 | Our Farmers editor | `/admin/website/farmers` | Storefront text and banners | Three-panel editor, picker and live preview | Native sections keep their storefront structure | Redesigned | Captured at 1440 × 960 |
| 55 | About and Contact editor | `/admin/website/about` and `/admin/website/contact` | Current About and Contact copy and images | Three-panel editor and real preview on each route | Contact form behavior remains its own existing workflow | Redesigned | Captured at 1440 × 960 |
| 56 | Blog and policy editors | `/admin/website/blog` and `policy editors` | Blog index, FAQs and published policy documents | Three-panel editor, actual storefront preview and revisions | Blog article body uses the article editor | Redesigned | Captured at 1440 × 960 |
| 57 | Compare and publish | Website editor toolbar | Saved/published versions and optimistic revision checks | Live draft/published comparison, device toggles, undo/redo and restore | Hosted publishing was not exercised by this local audit | Redesigned | Captured at 1440 × 960 |
| 58 | Media library | `/admin/website/media` | Uploaded and bundled assets, search and protection from archiving published assets | Shared workspace layout and linked reusable picker | Distinct full-screen mock styling partially carried forward | Partial | Captured at 1440 × 960 |
| 59 | Upload and manage image | `/admin/website/media` and `editor right panel` | Batch WebP processing, alt text, collection and archive | Inline editor file replacement and preview, reused storage | Pending/finished feedback is shown without per-byte transport progress | Partial | Captured at 1440 × 960 |
| 60 | Blog articles | `/admin/blog` | Published/scheduled/draft article list | Separate CMS nav and shared styles | Dedicated list table pending | Shared styling | Captured at 1440 × 960 |
| 61 | Article editor | `/admin/blog/[slug]` | Content blocks, SEO, related articles and schedule | Searchable image picker and authenticated desktop/mobile storefront preview | Preview uses the last saved draft | Redesigned | Follow-up Chrome with sample data |
| 62 | Navigation | `/admin/website/navigation` | Editable navbar and mobile dock links and assets | Three-panel editor and authorized preview | Reordering default link groups pending | Partial | Captured at 1440 × 960 |
| 63 | Footer | `/admin/website/footer` | Editable logo, description and footer links | Three-panel editor and footer highlighting | Structure remains fixed to the approved storefront footer | Partial | Captured at 1440 × 960 |
| 64 | Theme and SEO | `/admin/website/theme` | Theme presets, default SEO metadata and social image | Edit side by side with the actual Shop page, compare with published settings | Restricted color and typography presets | Redesigned | Follow-up Chrome with desktop and mobile preview |
| 65 | Publishing history | `/admin/website/publishing` | Previously stored CMS revisions | New history list and link to per-page restoration | Latest 100 events shown | Added | Captured at 1440 × 960 |
| 66 | Order invoice | `/admin/orders/[id]?print=invoice` | Printable order details using stored totals | Shared document styling | Existing browser print workflow | Shared styling | Captured at 1440 × 960 |
| 67 | Packing slip and label | Order invoice route with print=packing and packing label query | Printable slips and labels | Shared document styles | Dedicated PDF typography and paper-size presets pending | Shared styling | Captured at 1440 × 960 |
| 68 | Delivery manifest and address sheet | `/admin/dispatch?print=manifest` | Date/agent manifest and authorized address fields | Shared document styling | Manifest is the existing address sheet | Shared styling | Captured at 1440 × 960 |
| 69 | Category product assignment | `/admin/categories/[id]#category-assignment` | Primary category preserved | Search and add products in bulk via authorized idempotent RPC | Removing an existing secondary category remains in product edit | Added | Captured at 1440 × 960 |
| 70 | Store manager workspace | `/admin as Order Manager` | Role-gated orders, priorities and relevant quick actions | Dedicated title and authorized dashboard data | Combined Store & Order Manager role template pending | Partial | Captured at 1440 × 960 |
| 71 | Field manager workspace | `/admin as Procurement Manager or Packing Staff` | Authorized purchasing, inventory, or packing workload | Role-specific headline, counts and shortcuts | Combined Field & Delivery Manager role template pending | Partial | Captured at 1440 × 960 |
| 72 | Assigned delivery stops | `/delivery` | Agent assignment, address/navigation, delivery updates and COD rules | Existing agent workspace preserved | Separate desktop redesign pending | Existing | Captured at 1440 × 960 |
| 73 | Review price publication | `/admin/pricing dialog` | Versioned save, review and effective-date publishing | Price review table, gross profit and below-cost indication | Publishing verified by SQL against isolated data | Redesigned | Captured at 1440 × 960 |
| 74 | Global search | Toolbar Ctrl/Cmd+K and /admin/search | Workspace and authorized product, order, customer, ticket and article search | Keyboard shortcut and real record results | No direct editable command actions | Added | Captured at 1440 × 960 |
| 75 | Design implementation reference | Shared admin components and stylesheet | Existing Next.js authorizations and Supabase workflows | Desktop shell, form geometry, tables, picker and editor patterns | Scope and open differences are recorded above | Reference | Reference reviewed |
