# Native Boox booking — go-live checklist

VoidCard's booking section can now book straight into Boox ("Book on my page",
the default mode for new sections). Both repos need their branch
`claude/practical-hamilton-8i6qkd` merged and deployed.

## 1. Deploy Boox first (`chigoox/boox`)
- New public API: `GET /api/public/booking/{owner}`, `/slots`, `POST /checkout`
  (contract: `docs/ed5-contracts.md` §2d). No new secrets.
- `CheckoutConnected` now ignores browser-supplied deposit, Connect account,
  plan tier, promo amount and email HTML (all resolved server-side).
- Optional env: `VCARD_RETURN_ORIGINS` — extra VoidCard origins Stripe may send
  customers back to (defaults cover `vcard.ed5enterprise.com`,
  `voidcard.ed5enterprise.com` and `NEXT_PUBLIC_VCARD_URL`).
- Run `npm run build` in CI (the sandbox build hangs; `npm test` passes).

## 2. Deploy VoidCard
- `NEXT_PUBLIC_BOOX_URL` must point at the Boox deployment from step 1
  (default `https://boox.ed5enterprise.com`).
- Upstash rate limiting uses a new limiter key `booking_checkout`
  (6 attempts / 10 min per IP + business); no setup needed.

## 3. Smoke test (one real booking)
1. In the editor, add a Booking section, enter a Boox username: the panel
   should say "Connected to … · N services".
2. On the public page pick a service → time → details → "Pay $X deposit & book".
3. Pay with a Stripe test card; you land back on the page with "You're booked".
4. In Boox: the appointment exists with "Booked from: VoidCard page", and both
   confirmation emails arrived with the real date and amount.
5. Book the same slot again → "That time was just taken".

## Behaviour to know
- A business needs Stripe Connect and a deposit ≥ $0.50 in Boox; otherwise the
  section shows a link to their Boox page instead of the form.
- Times are wall-clock in the customer's time zone, same as Boox's own page.
