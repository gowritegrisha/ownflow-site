# ownflow-site
Ownflow website (ownflow.ai), served by GitHub Pages.

## Checkout and account (`billing.js`)

`pricing.html`, `account.html` and `billing/done.html` sell Pro and Business through Stripe Checkout (Stripe offer spec, slice W5, in the voice-app repo). The billing routes live on the voice-app `api` function under `/functions/v1/api/v1/billing` and allow the origin `https://ownflow.ai` only; `ops/billing-test-mode.md` in voice-app describes them.

- Sign-in is Google through the app's Supabase project (`vppwhrhiegiqijxupxvn`), so the same Google account is the same Ownflow account. supabase-js 2.119.0 comes from jsDelivr with an integrity hash. The pricing page loads it only on a "Get Pro" or "Get Business" click, on the way back from Google, or when a sign-in is already stored; a reader who only looks at prices loads nothing from another host.
- Supabase sends the browser back to the page it left (`/pricing`, `/account` or `/billing/done`) with `?code=…`. `billing.js` removes the code, Supabase's error fields and Stripe's `session_id` from the address bar before `analytics.js` counts the page view. Keep `billing.js` before `analytics.js` on these pages.
- The only key in the site is Supabase's publishable key, which is public by design. The access token goes in the `Authorization` header to the billing routes and nowhere else.
- `/billing/done` asks `GET /billing/status` every 3 seconds for up to a minute and says "Pro is on" (or Business) once Stripe reports the subscription. The plan itself is granted by the webhook, not by this page.
- `/account` shows the plan from `GET /billing/status`, opens Stripe's Customer Portal through `POST /billing/portal` ("Manage billing"), and changes plan through `POST /billing/change_plan` after a confirm step. Upgrades start at once; a switch down waits for the end of the paid month.
- "Download for free" is the pricing page's one call to action, on every card. Buying is a small "Already on Ownflow? Get Pro" link (`data-checkout`). The free Pro taste (3 meeting hours or 7 days, no card) starts in the Mac app, not here. The Mac app's Upgrade link, `pricing?plan=pro|business`, turns that card's link into the page's one filled button.
- Euros or dollars: from the browser's time zone (a US zone means dollars), `?currency=eur|usd`, or the switch, which is remembered in `localStorage` (`ownflow_currency`).
- Analytics, only after Allow: `checkout_started` (`plan_id`, `currency`, `trial_days`) and `checkout_done` (`plan_id`, `currency`, `status`) through `window.ownflowAnalytics.capture` in `analytics.js`, which drops unlisted names. The buttons carry CTA ids (`pricing-free_download`, `pricing-pro_download`, `pricing-pro_checkout`, `pricing-business_checkout`, `account-manage_billing`, …).

## Tests

With Node 22 and Google Chrome, from the repo root:

```
node --test _tests/analytics.test.mjs
node --test _tests/billing.test.mjs     # OWNFLOW_OFFLINE=1 skips the calls to production
```

`billing.test.mjs` serves a copy of the site with a fake supabase-js and stubbed billing routes. Its "production" tests forward checkout, portal, change_plan and status to the real `api` function with a fake token and check that the 401 is handled.
