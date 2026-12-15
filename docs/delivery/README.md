# Delivery coverage

The bundled directory is derived from the [Department of Posts All India PIN Code Directory](https://www.data.gov.in/resource/all-india-pincode-directory-till-last-month), Government Open Data License – India, resource 5c2f62fe-5afa-4119-a499-fec9d604d5bd. Downloaded on 15 December 2026 in 17 pages. The file keeps only PIN, office, district and state. Whitespace was normalized and identical rows were merged. 165,627 source rows yielded 165,617 records covering 19,586 PIN codes. Office names do not enumerate every colony or verify a physical address.

## Setup

1. Apply the postal directory migration. Run `python3 scripts/postal-batches.py /tmp/taazivo-postal` and execute the resulting insert files against the intended database. Existing rows are skipped. Compare `select count(*),count(distinct pin) from public.taazivo_postal_areas` with the counts above on an empty import.
2. Check for pending payments before changing the checkout schema. Apply the locality migration with the matching frontend. Existing checkout sessions without locality IDs cannot be released automatically. Historical orders keep their original snapshots.
3. In Delivery zones, review disabled PIN-wide and conflicting rules. Select offices and add colonies manually. Set city and state for the zone. Use separate zones across cities. A locality must be enabled and its zone active to serve orders. Disable the locality in its previous zone before moving it. Removing a locality clears its saved address link. Customers can reselect a locality without retyping their existing address.
4. Use the checker to confirm serviceability. Area Demand reads delivery waitlist requests from customer support. Deleting a zone or a completed or cancelled order archives the record. Financial history stays available.

## Verification

Run `tests/localities.sql` on a disposable migrated PostgreSQL database with Supabase Auth. It rolls its fixtures back. The existing phase-specific SQL files under supabase/tests include older PIN-only and payment assumptions. The new test covers the current prepaid path. The checkout quote does not reserve a slot or stock. Verification under a shared transaction lock rejects conflicting payments for manual review and refund.

The [zone editor](zone.png) and [saved address](address.png) screenshots use the production build with local test responses. No real customer data is shown.
