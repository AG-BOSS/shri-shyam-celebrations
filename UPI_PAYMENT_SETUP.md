# UPI Payments Setup (Pay Now → GPay / PhonePe)

The cart now has a **Pay Now** button. When a logged-in customer's cart has
prices for every item, Pay Now saves the order and opens a payment sheet with
**Pay with GPay**, **Pay with PhonePe**, and **Pay with any UPI app** buttons.
Each button opens the app with your UPI ID and the exact amount filled in.
After paying, the customer taps **I have paid** (they can also enter the UTR /
transaction ID).

## What Aman must do to activate it

1. **Give your UPI ID** (for example `9800312493@okhdfcbank` — the UPI ID shown
   in your GPay/PhonePe app). A UPI ID is public, like a shop QR code; it is
   not a password.
2. **Set it in Vercel:** Vercel project → Settings → Environment Variables →
   add `VITE_UPI_ID` = your UPI ID → save.
3. **Run the SQL:** Supabase → SQL Editor → paste and run
   `supabase/migrations/20261204010000_upi_payments.sql`.
4. **Redeploy** the site (push the code, or Vercel → Deployments → Redeploy)
   so the new environment variable is picked up.

Until step 2 is done, Pay Now safely shows "Online payment is being set up"
and customers keep using WhatsApp enquiry.

## Important: verify every payment yourself

A UPI link **cannot confirm** that money reached you. When a customer taps
"I have paid", their order shows **Payment pending verification** in their
account. Before confirming/delivering the order:

- Open your GPay/PhonePe app and check the amount actually arrived.
- Match it with the order amount and, if the customer entered it, the UTR.
- Only then confirm the order (for example on WhatsApp).

Never deliver only because the website says "paid" — it only means the
customer *says* they paid.

## Limitations

- Items marked **Price on Request** cannot be paid online (there is no amount
  to charge). Those carts keep using WhatsApp enquiry; confirm the price
  there first.
- The GPay/PhonePe buttons work on phones with those apps installed. On a
  computer, the payment sheet shows your UPI ID so the customer can pay from
  their phone manually.
- Customers must be logged in to pay, so the payment is attached to their
  order history.
