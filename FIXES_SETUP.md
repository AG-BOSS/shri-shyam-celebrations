# Fix-All-Gaps Setup — Owner Checklist

Things only you (the shop owner) can do to switch on the latest fixes:
admin Orders page, checkout details on orders, the "I have paid" UPI flow,
and Google sign-in. Work through the sections in order. Nothing here needs
coding — it is SQL pasting, dashboard settings, and catalogue cleanup.

> ⚠️ Do **not** re-run `supabase/complete_setup.sql` or
> `supabase/storage_setup.sql`. They are superseded: the first drops the live
> catalogue tables, and both restore old permissive policies that would let
> any customer account edit products/images.

---

## 1. Run the SQL migrations (Supabase)

1. Open your project at [supabase.com](https://supabase.com) → **SQL Editor**
   → **New query**.
2. Run these files from this repo, **in this order**, pasting the whole file
   each time and clicking **Run**. Each is safe to run more than once, so if
   you are not sure whether one already ran, run it again:
   1. `supabase/migrations/20261204000000_customer_login.sql`
      (customer accounts, saved cart, orders — skip only if you are certain
      it already ran; re-running is harmless)
   2. `supabase/migrations/20261204010000_upi_payments.sql`
      (UPI payment columns — **run this if you have not already**; the next
      migration also re-adds these columns, but running both keeps the
      database matching the repo history)
   3. `supabase/migrations/20261204020000_fix_all_gaps.sql` ← **required**
      Adds checkout columns (customer name/phone, pickup/delivery, address,
      needed date, notes), the `mark_order_paid_unverified` function that
      makes the customer's "I have paid" button work, admin read/update
      policies for the Orders page, and admin-only image-upload policies.
   4. `supabase/migrations/20261204030000_top_bundle.sql` ← **required**
      One combined migration for the top bundle + competitive features:
      `site_settings` (offers banner, delivery charge, free-delivery limit,
      Instagram link), `product_reviews`, `coupons`, `customer_addresses`,
      order columns (`coupon_code`, `discount_amount`, `delivery_charge`,
      `marketing_consent`), profile `marketing_consent`, product
      `stock_quantity`, and admin read access to saved carts/profiles for
      abandoned-cart reminders. No default coupon/offer is created.
3. Each run should finish with "Success. No rows returned" (or similar).
   If you see an error mentioning `customer_orders` does not exist, the
   customer-login migration (step 1) has not run yet — run it first, then
   re-run the others.

## 2. Set your UPI ID in Vercel

The Pay button (GPay / PhonePe / any UPI app) only appears when the site
knows your UPI ID.

1. Go to [vercel.com](https://vercel.com) → your
   `shri-shyam-celebrations` project → **Settings** → **Environment
   Variables**.
2. Add:
   - **Name:** `VITE_UPI_ID`
   - **Value:** your UPI ID, e.g. `yourname@okhdfcbank` (the ID shown in
     your GPay/PhonePe app — not your phone number unless that is your UPI ID)
   - **Environment:** Production (and Preview if you test there)
3. **Redeploy** so the new variable takes effect: **Deployments** tab →
   latest deployment → **⋯** → **Redeploy**. (Environment variables are
   baked in at build time; just saving the variable is not enough.)

## 3. Enable Google sign-in (Supabase Auth)

Email/password login already works. Google sign-in additionally needs:

1. **Google Cloud Console** ([console.cloud.google.com](https://console.cloud.google.com)):
   - Create/select a project → **APIs & Services** → **OAuth consent
     screen** → set it up (External, app name "Shri Shyam Celebrations",
     your email) and publish it.
   - **APIs & Services** → **Credentials** → **Create Credentials** →
     **OAuth client ID** → type **Web application**.
   - Under **Authorized redirect URIs**, add your Supabase callback:
     `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (your project ref is the subdomain in your Supabase project URL /
     `VITE_SUPABASE_URL`).
   - Copy the generated **Client ID** and **Client secret**.
2. **Supabase Dashboard** → **Authentication** → **Providers** → **Google**:
   - Toggle **Enable Sign in with Google** on.
   - Paste the **Client ID** and **Client secret** from Google.
   - Save.
3. **Supabase Dashboard** → **Authentication** → **URL Configuration**:
   - **Site URL:** `https://shri-shyam-celebrations-g2jm.vercel.app`
   - **Redirect URLs** — add each of these:
     - `https://shri-shyam-celebrations-g2jm.vercel.app/**`
     - `http://localhost:5173/**` (only needed for testing on your computer)
4. Test: open the live site → **Login** → **Continue with Google**. You
   should land back on the site signed in. If Google shows a
   "redirect_uri_mismatch" error, the callback URI in step 1 does not match
   your Supabase project ref exactly.

## 4. Catalogue data only you can fix (Admin panel)

The code cannot invent these — they need your real shop data:

- [ ] **Real prices:** many products still show "Price on Request". In
      **Admin → All Products**, edit each product and set its real price.
      Products without a price cannot be paid for via UPI (customers can
      only enquire on WhatsApp), so priced products = payable products.
- [ ] **Stock / availability:** set each product's real availability
      (In Stock / Available on Order / Out of Stock) so customers are not
      told something is unavailable when it is sitting in the shop, or
      vice versa.
- [ ] **Duplicates & mismatched images:** delete duplicate products and
      replace any product image that shows the wrong item. Check the
      catalogue cards added from the PDF especially.
- [ ] **WhatsApp display name:** in the WhatsApp app on the shop number,
      set the profile/business display name to the shop name so customers
      see "Shri Shyam Celebrations" instead of a personal name or just a
      number when they tap to enquire.
- [ ] **Full shop address & opening hours:** confirm the complete address
      (with landmark/pin code) and opening hours shown on the site are
      correct and complete; tell your developer/Muse the exact text if
      anything is missing or wrong.

## 5. Test the whole flow yourself (5 minutes)

Do this on the live site after steps 1–2 (and 3 if using Google):

- [ ] **Sign up** as a customer with a fresh email (or Google), add a
      priced product to the cart, and check the cart is still there after
      logging out and back in.
- [ ] **WhatsApp enquiry:** send an enquiry from the cart, then check
      **Admin → Orders** — the enquiry should be listed with your name,
      phone, pickup/delivery choice and items.
- [ ] **Small UPI payment:** place a UPI order for a low-priced item, pay
      yourself via GPay/PhonePe, tap **"I have paid"** and enter the UTR.
      Then in **Admin → Orders**, open the order, confirm the money arrived
      in your UPI app, click **Mark Payment Verified**, and set the order
      status to **Confirmed**. The dashboard's "Payments to Verify" count
      should drop back to 0 and Revenue should include the amount.
- [ ] Confirm the order also shows correctly in the customer's
      **Account** page order history.

If "I have paid" reports a failure, the fix-all-gaps migration (section 1,
step 3) has almost certainly not been run yet.


## 6. Top bundle + competitive features (owner inputs)

After running migration `20261204030000_top_bundle.sql`, set these in
**Admin → Settings** (nothing is invented/defaulted in code):

- [ ] **Offers banner:** text + optional link, then turn on "Show banner".
- [ ] **Delivery charge (₹)** and **free delivery above (₹)** — leave
      empty/0 for free delivery with no threshold. The charge applies only
      to delivery orders and is included in the payable total, WhatsApp
      message and saved order.
- [ ] **Instagram link:** paste your profile URL
      (`https://instagram.com/...`); the footer link stays hidden until set.
- [ ] **Coupons:** create codes in Admin → Settings (percent or flat,
      optional minimum order and expiry). Customers apply them in the cart;
      discount is on priced items only.
- [ ] **Google Analytics (optional):** create a GA4 property, then set
      `VITE_GA_MEASUREMENT_ID` (looks like `G-XXXXXXXXXX`) in Vercel
      environment variables and redeploy. Analytics loads only when this
      is set.

### How the new features work

- **Reviews:** logged-in customers review from the product page; reviews
  appear only after you approve them in **Admin → Reviews** (Reject
  deletes). Star ratings then show on product cards.
- **Bulk Price Editor (Admin → Bulk Price Editor):** set prices, stock
  status and stock quantity for all products in one table, filter
  "Price on Request only", Save All. CSV export/import (by product id or
  name) with preview before applying — use this to fix the many
  Price-on-Request products quickly.
- **Stock quantity:** optional per product (empty = not tracked). 0 shows
  Out of Stock, 1–5 shows "Only N left" + admin low-stock warnings. It is
  **not auto-decremented** (orders are manual) — update it yourself.
- **Abandoned carts (Admin → Abandoned Carts):** saved carts older than a
  day from customers who ticked "WhatsApp me offers and cart reminders"
  (at sign-up, checkout or in their profile). Clicking the WhatsApp link
  opens a prefilled reminder — nothing is sent automatically.
- **Invoices:** in **Admin → Orders**, open an order → Invoice to print
  it, or send the invoice summary to the customer's WhatsApp.
- **Customers also get:** Share on WhatsApp + copy link on products,
  Reorder from order history, saved addresses (Account) that prefill
  checkout, related products, recently viewed, bestsellers, search
  suggestions, Hindi/English toggle, and an installable app (PWA) —
  "Install App" appears in the navbar/footer when the browser supports it.


## 7. Loyalty points, referral & festival pages

After running migration `20261204040000_loyalty_referral.sql`:

- [ ] **Check the rates in Admin → Settings → Loyalty points & referral.**
      Defaults seeded by the migration: **1 point per ₹100** on confirmed
      orders, **1 point = ₹1** off in the cart, **50 bonus points** to both
      sides on a referred friend's first confirmed order, and **5% off**
      the friend's first order. Change them there anytime; new rates apply
      to new orders/awards.
- **How earning works:** in **Admin → Orders**, set an order to
  **Confirmed** or **Delivered** — points are awarded automatically (once
  per order, even if you change the status again). If that customer was
  referred and it is their first confirmed order, both they and their
  friend get the bonus points.
- **How spending works:** logged-in customers with a balance see
  "Use points" in the cart. Points are deducted when the order is placed.
  If you **cancel** the order in Admin → Orders, redeemed points are
  returned automatically.
- **Referral links:** each customer finds their code + invite link in
  **Account → Loyalty points & referral** (copy link or share on
  WhatsApp). The friend's 5% first-order discount shows in their cart and
  on the order in Admin → Orders.
- **Admin → Loyalty Points:** all customer balances, recent points
  activity, and manual add/remove points with a reason (the customer sees
  the reason in their history).
- Note: order totals/discounts are still confirmed by you manually (same
  as coupons/UPI). What the database enforces: points only come from your
  admin actions, redemption cannot exceed the customer's balance or the
  order total, and referral bonus is paid once per referred friend.
- **Festival pages** need no setup: `/festival/diwali`, `/festival/rakhi`,
  `/festival/christmas`, `/festival/new-year` automatically show matching
  products from your catalogue (by name/category keywords), linked from
  the home page and footer and listed in the sitemap for Google. To show
  more products on a festival page, include words like "Diwali", "Rakhi",
  "Christmas" or "New Year" in the product name/description in admin.
