# Local test inventory

Run `npm run test:isolated` from the repository root with the locked development dependencies. The test script creates a disposable PGlite instance. It does not use the project environment. Run `node_modules/.bin/tsc --noEmit` for static checks.

## PostgreSQL suites

Each of the following passed against the same freshly migrated test database. Fixtures roll back after the suite.

- [bulk-delete.sql](../../tests/bulk-delete.sql)
- [business-workspace.sql](../../tests/business-workspace.sql)
- [dashboard-schedule.sql](../../tests/dashboard-schedule.sql)
- [directory.sql](../../tests/directory.sql)
- [localities.sql](../../tests/localities.sql)
- [admin_desktop_redesign.sql](../../supabase/tests/admin_desktop_redesign.sql)
- [admin_phase_1.sql](../../supabase/tests/admin_phase_1.sql)
- [admin_team_tasks.sql](../../supabase/tests/admin_team_tasks.sql)
- [areas_and_orders.sql](../../supabase/tests/areas_and_orders.sql)
- [catalog_management.sql](../../supabase/tests/catalog_management.sql)
- [finance_content_service.sql](../../supabase/tests/finance_content_service.sql)
- [fulfillment.sql](../../supabase/tests/fulfillment.sql)
- [prepaid_checkout.sql](../../supabase/tests/prepaid_checkout.sql)
- [security_and_integrity.sql](../../supabase/tests/security_and_integrity.sql)
- [team_invitation_lifecycle.sql](../../supabase/tests/team_invitation_lifecycle.sql)
- [website_cms.sql](../../supabase/tests/website_cms.sql)

## Node tests

[Admin navigation, slug and filter tests](../../tests/admin-redesign.test.mjs) · [UPI and cart tests](../../tests/prepaid.test.mjs)

[Customer directory fallback test](../../tests/order-directory.test.mjs)

The [price history regression tests](../../tests/price-history.test.mjs) cover sparse dates, selected variants and the difference between a calendar range and the latest seven recorded prices.

## Chrome observations

The browser checks ran in a temporary local harness with synthetic accounts. They are recorded observations and are separate from the repeatable SQL and Node command. The two rejected bank and refund submissions were expected validation errors. No live credentials, messages or payment apps were used.


### Checkout, access and operations

- Passed · Exact UPI amount
- Passed · QR and save
- Passed · Invalid UTR refused
- Passed · Claim prevents second payment
- Passed · Customer can see unpaid adjustment
- Passed · Assigned delivery and work link
- Passed · Field workspace
- Passed · Field denied payments
- Passed · Staff note persists
- Passed · Field template selected
- Passed · Blank bank evidence
- Passed · Flag persisted
- Passed · Stock filter
- Passed · Completed task filter
- Passed · Pending task filter
- Passed · Required inputs
- Passed · Draft default
- Passed · Consent required
- Passed · Review preview
- Passed · Deferred ticket
- Passed · Approved separate from issued
- Passed · Expense form visible
- Passed · Shop products loaded
- Passed · Team search
- Passed · Low stock filter
- Passed · Ready filter excludes dispatched
- Passed · Wrong payment refused
- Passed · Wrong refund refused
- Passed · Reopened ticket
- Passed · Bank confirmation creates order
- Passed · Confirmed customer redirects to their order

### Dispatch

- Passed · Dispatch action required
- Passed · Dispatch selection assigned and released

### Product states

- Passed · Product archived saved and filtered
- Passed · Product draft saved and filtered
- Passed · Product active saved and filtered

## Local migrations

After isolated testing and owner approval, the eleven files below were applied together to the linked production database. See the [hosted update](verification.md) for the backup and compatibility checks.

- [20261215160000_operations_foundation.sql](../../supabase/migrations/20261215160000_operations_foundation.sql)
- [20261215161000_operations_directory.sql](../../supabase/migrations/20261215161000_operations_directory.sql)
- [20261215162000_checkout_reference.sql](../../supabase/migrations/20261215162000_checkout_reference.sql)
- [20261215163000_paid_fulfillment.sql](../../supabase/migrations/20261215163000_paid_fulfillment.sql)
- [20261215164000_bank_reconciliation.sql](../../supabase/migrations/20261215164000_bank_reconciliation.sql)
- [20261215165000_team_modules_and_consent.sql](../../supabase/migrations/20261215165000_team_modules_and_consent.sql)
- [20261215170000_business_profile.sql](../../supabase/migrations/20261215170000_business_profile.sql)
- [20261215171000_customer_reconciliation.sql](../../supabase/migrations/20261215171000_customer_reconciliation.sql)
- [20261215172000_operations_regression.sql](../../supabase/migrations/20261215172000_operations_regression.sql)
- [20261215180500_dispatch_selection.sql](../../supabase/migrations/20261215180500_dispatch_selection.sql)
- [20261215181000_catalog_archive.sql](../../supabase/migrations/20261215181000_catalog_archive.sql)
- [20261215210000_dashboard_management.sql](../../supabase/migrations/20261215210000_dashboard_management.sql)
