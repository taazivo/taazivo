# Taazivo Admin Dashboard

Dashboard `/admin` par khulta hai. Verified staff account se sign in karne ke baad sidebar mein role ke hisaab se workspaces dikhte hain. Delivery agents ka apna mobile workspace `/delivery` par hai.

## Overview aur business settings

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Overview** · `/admin` | Aaj ke orders, kal ki scheduled deliveries, aaj collect hui payments aur Shop mein selling price ke saath active products. Yahin se cutoff countdown aur pricing readiness dekh sakte ho. |
| **Business settings** · `/admin/settings` | Daily order cutoff ka IST time change karo. Recent changes ka audit history yahin dikhata hai. |
| **Dashboard controls** | Sidebar collapse ya mobile menu, workspace search, unread notifications, profile menu aur sign out. |

## Website management

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Pages & content** · `/admin/website` | Homepage, Shop, category pages, product detail template, Price Tracker, Our Farmers, About Us, Contact Us, Blog landing, FAQs, policy pages, navbar, footer aur mobile navigation. Editor existing storefront content se start hota hai. Supported fields mein copy, banner images, buttons aur links, aur page ke sections aate hain. |
| **Drafts aur publishing** · `/admin/website/[key]` | Changes draft mein save karo, preview dekho, phir publish karo. Revision history se purana version draft ke taur par restore kar sakte ho. |
| **Media library** · `/admin/website/media` | Existing storefront artwork browse karo, single ya bulk images upload karo, collection aur alt text manage karo. Image publish hui page ya blog post mein use ho rahi ho to archive karne se pehle uska reference replace karna hota hai. |
| **Blog** · `/admin/blog` | Existing articles edit karo ya naya article banao. Slug, category, author, cover image, excerpt, tags, SEO fields aur related articles manage karo. Article heading, paragraph, list aur quote blocks se banta hai. Featured article select kar sakte ho aur abhi publish ya future IST time ke liye schedule kar sakte ho. |

## Product aur pricing

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Catalog status** · `/admin/catalog` | Active categories, products aur selling packs. Dekh sakte ho kitne variants ki effective selling price available hai aur kitne daily update ke liye due hain. |
| **Products** · `/admin/products` | Produce add/edit karo, SKU aur selling pack configure karo, images, descriptions, category, active status aur SEO edit karo. Product CSV import aur export available hai. |
| **Categories** · `/admin/categories` | Category names, hierarchy, order, images, desktop/mobile banners, SEO aur availability. |
| **Daily Pricing** · `/admin/pricing` | Pack-wise ya selected packs ka bulk price update. CSV import/export, draft, preview, publish aur future date ke liye scheduling. Scheduled prices effective date ki midnight IST se apply hoti hain. |
| **Price history** · `/admin/pricing/history` | Pack ke dated selling prices dekho. Product detail pages apni relevant price history fetch karte hain, aur Price Tracker comparison ke liye broader history leta hai. |

Shop, category pages aur product pages ka catalog Supabase se aata hai. Checkout final amount server par calculate karta hai aur order ke saath us waqt ka price aur address snapshot save karta hai.

## Orders aur delivery

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Orders** · `/admin/orders` | Order number, customer, PIN/locality, order date, delivery date, zone, agent, status aur payment se filter. Bulk status aur agent updates, filtered CSV export, aur individual order ka status history, invoice aur packing slip. Order detail se delivery stop sequence aur internal notes update kar sakte ho. |
| **Area-wise orders** · `/admin/area-orders` | Date aur delivery area ke hisaab se orders dekho. Area-level assignment aur CSV export available hain. |
| **Delivery zones** · `/admin/delivery-zones` | Serviceable PIN/locality rules, fees, minimum order, free-delivery threshold, slots, capacity aur holidays manage karo. Website checker aur checkout in rules se serviceability verify karte hain. |
| **Delivery batches** · `/admin/delivery-batches` | Zone aur delivery date ke batches, cutoff/close status, orders aur produce requirements. |
| **Dispatch** · `/admin/dispatch` | Packed orders ko dispatch ke liye release karo. Agents ki availability aur zones dekho, stop sequence orders mein manage karo aur daily delivery manifest print karo. |
| **Mobile delivery** · `/delivery` | Agent ko assigned stops dikhte hain. Call/directions, out-for-delivery, delivered, failed/customer unavailable, rescheduling aur COD collection ke actions milte hain. |

## Procurement, inventory aur packing

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Procurement** · `/admin/procurement` | Closed delivery batches ke confirmed orders se produce requirements banti hain. Required, reserved, available aur purchase balance dekho. Supplier-wise purchase receipts, paid cost aur unusable packs record karo. Purchase list CSV aur print view bhi available hain. |
| **Inventory** · `/admin/inventory` | Available, reserved, purchased, packed aur sold quantities, low-stock items aur stock movement history. Stock adjustment aur relevant pack ki preorder cap manage kar sakte ho. |
| **Packing** · `/admin/packing` | Area/date ki packing queue, per-item requested aur packed quantity, quality result aur shortage reason. Jahan zaroori ho, Order Manager ki approval ke baad order pack hota hai. Packing label print kar sakte ho. |

## Finance aur customer service

| Screen | Kya manage kar sakte ho |
| --- | --- |
| **Payments** · `/admin/payments` | Confirmed COD collections automatically ledger mein aati hain. Admin bank-verified UPI receipt, failed attempt aur pehle se issued full/partial refund record kar sakta hai. Refund amount original collection ke remaining balance tak allowed hai. |
| **Reports** · `/admin/reports` | Date filters, daily/weekly/monthly collections aur CSV exports. Product/area sales, area-wise order/customer counts, procurement requirements, price history, inventory movements, delivery events aur expense breakdown. Profit figures estimates hain aur current variant cost par depend karte hain. |
| **Customer support** · `/admin/support` | Contact Us submissions aur account se aaye order issues. Missing/damaged produce, quality, replacements aur refunds ko ticket status, assigned staff, customer-visible replies, internal notes aur resolution ke saath manage karo. Signed-in customers apni ticket history `/account/support` par dekhte hain. Guest enquiries staff inbox mein aati hain. |
| **Reviews** · `/admin/reviews` | Delivered orders ke verified reviews approve, hide aur reply karo. Abuse reports dekh sakte ho. Approved reviews storefront par dikhte hain. |
| **Notifications** · `/admin/notifications` | Role-based in-app alerts. New orders, cutoff, pending procurement, packing shortages, prices due, unassigned deliveries, delivery failures, failed payments, replacements aur support messages. Bell badge aur per-user read status available hain. |

## Role access

| Role | Main access |
| --- | --- |
| **Super Admin** | Saare dashboard sections, business settings aur financial workspaces. |
| **Website Manager** | Website CMS, media, Blog aur review moderation. |
| **Product Manager** | Catalog, Products, Categories aur Daily Pricing. |
| **Order Manager** | Orders, area reports, zones, batches, packing aur dispatch. |
| **Procurement Manager** | Procurement, suppliers, inventory aur related alerts. |
| **Packing Staff** | Packing workspace aur relevant packing alerts. |
| **Delivery Agent** | Apne assigned stops ke liye mobile delivery workspace. |
| **Support Executive** | Support tickets, ticket-linked order details aur review moderation. |

Permissions server aur Supabase database dono par enforce hoti hain. Sensitive actions ke audit records bhi save hote hain. Staff-role assignments Supabase mein store hote hain.

## Current status

- Checkout COD par hai. UPI aur refund entries manual reconciliation ke liye hain. Online payment gateway se charge/refund aur automatic email, SMS ya WhatsApp ke liye provider setup pending hai.
- Phase 7 mein security headers, dependency patch, database permission tests, mobile Reports overflow, keyboard focus aur reduced-motion controls verify kiye gaye. Hosted migrations applied hain. Last verification mein is machine se hosted REST access timeout hua tha, isliye live authenticated checkout ka browser check baaki tha.

## Design snapshots

Images actual Taazivo app ke browser screenshots hain. Inmein sample operational records hain.

- [Desktop overview](admin-screenshots/01-overview.jpg)
- [Website editor](admin-screenshots/02-website-editor.jpg)
- [Products](admin-screenshots/03-products.jpg)
- [Orders](admin-screenshots/04-orders.jpg)
- [Packing checklist](admin-screenshots/05-packing.jpg)
- [Payments](admin-screenshots/06-payments.jpg)
- [Reports](admin-screenshots/07-reports.jpg)
- [Customer support](admin-screenshots/08-support.jpg)
- [Blog CMS](admin-screenshots/09-blog.jpg)
- [Mobile overview](admin-screenshots/10-overview-mobile.jpg)
- [Mobile delivery agent view](admin-screenshots/11-delivery-mobile.jpg)
- [Daily Pricing](admin-screenshots/12-daily-pricing.jpg)
- [Media library](admin-screenshots/13-media-library.jpg)
- [Notifications](admin-screenshots/14-notifications.jpg)
