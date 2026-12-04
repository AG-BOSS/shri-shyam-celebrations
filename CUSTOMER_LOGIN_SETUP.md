# Customer Login — Setup Guide (for Aman)

Customer login, saved cart, and order history are built into the website code.
Before they work on the live site, do these one-time steps in Supabase.
Total time: about 5 minutes. No passwords or keys need to be shared with anyone.

## Step 1: Run the database script

1. Open your project at https://supabase.com/dashboard
2. In the left menu, open **SQL Editor** → **New query**.
3. Open the file `supabase/migrations/20261204000000_customer_login.sql`
   from this repo, copy everything, paste it into the editor, and click **Run**.
4. You should see "Success. No rows returned". That is normal.
   (The script is safe to run again if you are ever unsure.)

This creates the customer tables (profiles, saved carts, orders) and also
locks product editing to admins only, so a customer account can never change
your catalogue.

## Step 2: Check email login is switched on

1. In Supabase, go to **Authentication → Sign In / Providers** (older screens
   call it **Authentication → Providers**).
2. Make sure **Email** is enabled.

## Step 3: Set your website address (important for email links)

1. Go to **Authentication → URL Configuration**.
2. Set **Site URL** to your live website:
   `https://shri-shyam-celebrations-g2jm.vercel.app`
3. Under **Redirect URLs**, add:
   - `https://shri-shyam-celebrations-g2jm.vercel.app/account`
   - `https://shri-shyam-celebrations-g2jm.vercel.app/login`
   - (For testing on your own computer, also add `http://localhost:5173/account`
     and `http://localhost:5173/login`.)

Without this, the confirmation / password-reset links in emails will not
bring customers back to your site correctly.

## Step 4: Decide about email confirmation

In **Authentication → Sign In / Providers → Email** there is a
**"Confirm email"** option:

- **ON** (recommended): customers must click a link in their email before
  their first login. Safer, but one extra step. Note: Supabase's free email
  sending has low limits, so confirmation emails can occasionally be slow.
- **OFF**: customers are logged in immediately after signing up. Simpler for
  a local shop; you can turn confirmation on later.

The website handles both settings automatically — if confirmation is on,
customers see a "check your email" message after signing up.

## Step 5: Make sure you are still the admin

Your admin login is unchanged. Admin access comes from the `admin_users`
table: your admin email must be listed there (it already should be, since
your admin panel works). Customer sign-ups do **not** get admin access.

## How it works for customers

- **Login button** in the top bar → sign up with name, phone, email, password.
- Items added to the cart are saved to their account automatically. If they
  added items before logging in, those merge into their saved cart.
- When they send a WhatsApp enquiry while logged in, it is saved under
  **My Account → past orders & enquiries**.
- On logout, the cart is cleared from that device (it stays saved in their
  account), so the next person using the phone/computer cannot see it.
- Guests can still browse and enquire on WhatsApp exactly as before.

## If something does not work

- Login page says "accounts are not set up yet" → the website is missing its
  Supabase environment variables on Vercel (`VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY`, the same ones the admin/products already use).
- Cart does not save / orders do not appear → Step 1 SQL was not run yet.
  The shop still works; the cart just stays on that one device.
- Confirmation email never arrives → check spam, and check Step 3 URLs.
