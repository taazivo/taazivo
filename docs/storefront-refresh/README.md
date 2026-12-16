# Storefront review

Chrome captured these screenshots from a local production build using test products, simulated Auth responses and a disposable PostgreSQL database. Prices are examples. No live account was created, email sent or transaction placed.

| Area | Evidence | What passed |
| --- | --- | --- |
| Today’s Price Drops | [Desktop](drops-desktop.png) · [Mobile](drops-mobile.png) · [Banana](banana.png) | Checked the shared shop card at 320, 390, 760, 800, 1024 and 1440 px. The banana fixture showed ₹52/kg against ₹54/kg and 4% below market. Two packs cost ₹104. Changing the potato pack reset quantity and updated both rates. Favorites, Add and related cards worked. |
| Catalog pagination | [Products](products-10.png) · [Daily pricing](pricing-10.png) | Both tables showed 10 rows per full page. Tested page selection, search and navigation through the last partial page. Four archived records occupied one page. A price edit survived changing pages. |
| Three rates | [Daily Pricing](pricing-three.png) · [Confirm](confirm-rates.png) · [Published](pricing-updated.png) · [Selling packs](product-three.png) | A draft survived reload. Publishing changed ₹24 to ₹22, set market to ₹26 and saved ₹16.75 private cost. Products showed all three. Shop showed ₹22, ₹26 and 15% below market. |
| Checkout | [Desktop](checkout-laptop.png) · [Mobile](checkout-mobile.png) · [Quote](review.png) · [After saving](checkout-return.png) | Address and order sit side by side on desktop and stack on mobile as in the reference. The shared header, existing product photos and basket artwork are retained. A ₹24 basket matched the server quote. Delivery slots and UPI appear after review. |
| Address changes | [New Work address selected](checkout-return.png) | Editing Home and adding Work returned to checkout with the saved address visible. The basket survived. A delayed locality check blocked premature saves. Switching addresses invalidated the quote. An invalid address ID fell back to the customer's default. |
| Catalog | [Desktop grid](cards.png) · [Phone](mobile-products.png) | Four cards across on desktop and two on mobile. The favorite toggle, quantity, Add, category and related cards worked. Cards fit 320, 390 and 1440 px viewports. |
| Cart | [Desktop](cart.png) · [Phone](mobile-cart.png) | Two ₹24 packs totaled ₹48. Decreasing to one restored ₹24. Checkout opened, removal showed the empty state. |
| Product editor | [Selling packs](editor.png) | Cancelling kept the old values. A confirmed save persisted ₹23.50 selling price, ₹27 market price and ₹17.31 private cost. The buyer could not read the cost table. |
| Daily override | [After publishing](daily-published.png) | Drafting ₹22 left the price at ₹23.50. Publishing updated the product, customer card and checkout quote to ₹22. Five packs totaled ₹110 before delivery. Market and cost stayed unchanged. The public response omitted the cost. |
| Market rate | [Daily Pricing](pricing.png) | Entering ₹27 for the ₹24 pack showed 11% below market. Changing to a 500 g pack reset quantity and displayed its own ₹15 comparison. Cart charged ₹13. |
| Loading | [Delayed catalog](loader.png) | A 1.4 s delay triggered the 240 ms indicator. It cleared when the catalog arrived. |
| Registration | [Confirmation](confirm.png) | Two rapid submissions made one request. The email quota message appeared for a simulated 429. A successful signup showed the confirmation panel and a 60 s resend cooldown with no automatic resend. |

The card and cart references guided the layout. The existing header, mobile shortcuts and CMS stayed in place. Mobile comparison text moves below the selling price. Unpriced comparisons stay hidden. The homepage uses the change from the previous selling price to determine which products qualify for Today’s Price Drops. The percentage on each card compares the selected pack’s selling price to its market price.

## Checks and rollout

The Next build, TypeScript, diff checks, 19 isolated SQL suites and 11 Node tests passed. Run `npm run test:isolated` to repeat the database and unit checks. The database tests cover permissions, stale updates, audit logging, validation, clearing and preserving the selling price.

For today, fill only the rates that changed. Use Review & publish, then Publish today’s prices. Empty inputs retain current values. Future dates schedule only selling prices. The daily editor uses migration `20261215235900`. The isolated SQL tests include cost-only updates, market-only updates, untouched packs, stale versions and customer permissions.

The paired migrations `20261215224000` and `20261215235500` add market rates and an atomic save for product packs. The product editor uses the same price history as Daily Pricing. A saved daily draft blocks a competing selling price edit from the product form. Market rates are entered by catalog staff. Rates persist until edited or cleared. A simulated missing-column response confirmed that older schemas still serve the shop and the selling price editor.

The built-in Auth email quota still applies to the whole project. Production verification requires a configured sender, appropriate limits and an end-to-end email test including the confirmation link. See the [signup email setup guide](signup-email.md) and [Supabase email limits](https://supabase.com/docs/guides/auth/rate-limits). No release to production is implied by these checks.
