# Taazivo admin Phase 2

The CMS is available to Super Admin and Website Manager accounts under **Website management → Pages & content**. The **Media library** is next to it in the sidebar. Storefront pages use the approved built-in content until they have a published CMS document.

## Editing and publishing

1. Open a page, Navbar & mobile navigation, or Footer. Empty override fields use the storefront defaults.
2. Pick separate desktop and mobile images from the media library. Images used across different screen widths should have suitable crops for each slot.
3. Use the section editor for additional promotional, text and information sections. Reorder with the drag handles or arrow buttons. Homepage highlights use product and category slugs from the storefront.
4. Save a draft and open the desktop, tablet, or mobile preview. Publish sends the saved version to the storefront. Restore puts a revision back in draft so it can be previewed before publishing.
5. Replace an image by uploading a new asset and selecting it in the editor. A published reference protects an asset against archiving. The library optimizes uploads to WebP and keeps one copy per uploaded asset.

The product details editor controls shared presentation. Individual catalog records and price updates are Phase 3. Blog article editing is Phase 6. The CMS adds editable support and policy page templates. Taazivo supplies the business and legal copy before publishing those pages.

## Database and verification

The approved `20261212093000_website_cms.sql` migration was applied to the hosted Taazivo Supabase project. Verified five RLS-enabled CMS tables, a private Storage bucket with four policies, and separate public and staff permissions. The migration published no storefront content. The SQL regression test covers draft and media privacy, staff-only publication, protected published assets, stale drafts, missing media on publish and restoration to a draft. Run `supabase/tests/website_cms.sql` on an isolated database with the catalog, Phase 1, and Phase 2 migrations installed.

The production build and TypeScript check passed. A dedicated Chrome profile and local PostgreSQL fixture verified staff sign-in, image upload, anonymous image isolation, 1440/768/390-pixel previews, publishing the saved draft to the storefront, and restoring a revision as a draft. The hosted storefront was not used to publish test content.
