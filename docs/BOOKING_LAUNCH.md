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
- Run `npm run build` in CI (the sandbox build hangs; `npm test` passes, 38 tests).
- Security fixes on the same branch (all server-side, no config):
  - `CheckoutConnected` (boox's own booking page): deposit, payout account, fee
    tier and promo codes come from the owner's record; emails rendered server-side.
  - `ManageAppointment`: cancel/reschedule window comes from the owner's record;
    cancellations now notify VoidCard Insights.
  - Public booking page loads only taken times (`/busy`), not other customers' details.
- **Then** deploy the stricter Firestore rules (see boox `MANUAL-STEPS.md`): first
  sign in as an owner and check Admin → orders/calendar still list appointments.

## 2. Deploy VoidCard
- `NEXT_PUBLIC_BOOX_URL` must point at the Boox deployment from step 1
  (default `https://boox.ed5enterprise.com`).
- `ED5_SERVICE_SECRET` must be set on VoidCard with the same value as on Boox:
  Boox only starts checkouts for requests carrying it (VoidCard already uses it
  for its internal endpoints). Without it, checkout fails with 401.
- Upstash rate limiting uses a new limiter key `booking_checkout`
  (6 attempts / 10 min per IP + business); no setup needed.

## 3. Automated checks
- VoidCard: `pnpm --filter web exec vitest run lib` (70 tests) and the E2E specs
  `e2e/booking-native.spec.ts`, `e2e/builder-booking.spec.ts`,
  `e2e/try-draft-import.spec.ts` (need the Supabase test env / auth state; they skip without it).
- boox: `npm test`.

## 4. Smoke test (one real booking)
1. In the editor, add a Booking section, enter a Boox username: the panel
   should say "Connected to … · N services".
2. On the public page pick a service → time → details → "Pay $X deposit & book".
3. Pay with a Stripe test card; you land back on the page with "You're booked".
4. In Boox: the appointment exists with "Booked from: VoidCard page", and both
   confirmation emails arrived with the real date and amount.
5. Book the same slot again → "That time was just taken" stays visible above the times.
6. After paying, "You're booked" shows the service/time with Add to calendar.
7. Cancel via the email's manage link → VoidCard Insights shows a Boox cancellation.

## Behaviour to know
- The VoidCard dashboard shows the next 5 Boox appointments when the page has a
  booking section (looked up by the signed-in user's id, which equals the Boox uid
  for owners who joined via VoidCard; others see "isn't linked yet").
- A business needs Stripe Connect and a deposit ≥ $0.50 in Boox; otherwise the
  section shows a link to their Boox page instead of the form.
- Times are wall-clock in the customer's time zone, same as Boox's own page.
