# ownflow-site
Ownflow website (ownflow.ai), served by GitHub Pages.

## Checkout and account (`billing.js`)

`pricing.html`, `account.html` and `billing/done.html` sell one paid plan, Pro, through Stripe Checkout (Stripe offer spec, slice W5, in the voice-app repo). Business was folded into Pro on 7 Dec 2026, so the pricing page shows two cards, Free and Pro. The billing routes live on the voice-app `api` function under `/functions/v1/api/v1/billing` and allow the origin `https://ownflow.ai` only; `ops/billing-test-mode.md` in voice-app describes them.

- Sign-in is Google through the app's Supabase project (`vppwhrhiegiqijxupxvn`), so the same Google account is the same Ownflow account. supabase-js 2.119.0 comes from jsDelivr with an integrity hash. The pricing page loads it only on a "Get Pro" click, on the way back from Google, or when a sign-in is already stored; a reader who only looks at prices loads nothing from another host.
- Supabase sends the browser back to the page it left (`/pricing`, `/account` or `/billing/done`) with `?code=…`. `billing.js` removes the code, Supabase's error fields and Stripe's `session_id` from the address bar before `analytics.js` counts the page view. Keep `billing.js` before `analytics.js` on these pages.
- The only key in the site is Supabase's publishable key, which is public by design. The access token goes in the `Authorization` header to the billing routes and nowhere else.
- `/billing/done` asks `GET /billing/status` every 3 seconds for up to a minute and says "Pro is on" once Stripe reports the subscription. The plan itself is granted by the webhook, not by this page.
- `/account` shows the plan from `GET /billing/status`, the date a cancelled plan ends, any open invoice, and "Manage billing", which opens Stripe's Customer Portal through `POST /billing/portal` for the card, invoices and cancelling. It has no plan change, because Pro is the only paid plan, and the site never calls `POST /billing/change_plan`.
- "Download for free" is the pricing page's one call to action, on every card. Buying is a small "Already on Ownflow? Get Pro" link (`data-checkout`). The Mac app's Upgrade link, `pricing?plan=pro`, turns the Pro card's link into the page's one filled button. An older app's `?plan=business` lands on the Pro card too, and a subscription the billing routes still report as `business` shows as Pro (`PLAN_ALIASES` in `billing.js`).
- The pricing page sells only what the published Mac app does. Pro's card says "6 h of meetings a month in cloud quality" until on-device meetings ship, and the no-card Pro trial isn't named until the app can start it.
- Euros or dollars: from the browser's time zone (a US zone means dollars), `?currency=eur|usd`, or the switch, which is remembered in `localStorage` (`ownflow_currency`).
- Analytics, only after Allow: `checkout_started` (`plan_id`, `currency`, `trial_days`) and `checkout_done` (`plan_id`, `currency`, `status`) through `window.ownflowAnalytics.capture` in `analytics.js`, which drops unlisted names. The buttons carry CTA ids (`pricing-free_download`, `pricing-pro_download`, `pricing-pro_checkout`, `account-manage_billing`, …).

## Sign-in values in the address (`analytics.js`)

A sign-in code, token or Auth error can reach any page: Supabase falls back to the Site URL when a redirect matches nothing, and its implicit flow puts tokens in the fragment. `analytics.js` removes `code`, `state`, `error`, `error_code`, `error_description`, `token_hash` and `type` from the query. It removes the whole fragment when the fragment names one of those or a token (`access_token`, `refresh_token`, `provider_token`, `provider_refresh_token`, `id_token`). This happens first in the script, before the key check, before the visitor's analytics choice is read and before PostHog's script is requested, so PostHog's page view, its storage and the next page's referrer never hold these values. Other query names (`utm_*` included) and plain anchors such as `#site-analytics` stay. The clean replaces the history entry and adds none.

No page sends the browser on to a URL taken from its query or fragment.

## Tests

With Node 22 and Google Chrome, from the repo root:

```
node --test _tests/analytics.test.mjs
node --test _tests/billing.test.mjs     # OWNFLOW_OFFLINE=1 skips the calls to production
```

`billing.test.mjs` serves a copy of the site with a fake supabase-js and stubbed billing routes. Its "production" tests forward checkout, portal and status to the real `api` function with a fake token and check that the 401 is handled.

## Sign-in hand-off page (`auth/callback`)

The Mac app's sign-in in the browser ends on `https://ownflow.ai/auth/callback?code=…&state=…`. The page hands the sign-in to the app at `ownflow://auth/callback` and tells the person they can close the tab. It is self-contained: `auth/callback.html`, `auth/callback.css` and `auth/callback.js` use no site stylesheet or script, only the site's `fonts/onest.woff2` and `favicon.svg`, so a site redesign can't break it. The plan, the design and the security review are in voice-app, `docs/design/sessions/2026-12-website/sign-in-page/sign-in-hand-off.md`.

The states are `handed-off` (a code and a state, on a Mac), `handed-off-link` (a code with no state, from an email link), `expired`, `not-finished`, `no-app` (anything but a Mac) and `nothing-here` (no code and no error, a code the app would refuse because it is empty or longer than 512 characters, a reload, or a frame). The copy of each state is the plan's, and it names no sign-in provider, because the page can't tell which one sent the browser here. Change it in the plan first.

The code is a one-time credential, so the page keeps these rules:

1. It sends the code only to the constant `ownflow://auth/callback`, never to a URL taken from the query.
2. It forwards only `code`, `state` and `error`. `error_code` and `error_description` choose the page's state and stay on the page. An error name that isn't lower-case snake_case goes as `server_error`. A token in the fragment is never forwarded.
3. It makes no request of its own: no `fetch`, beacon, socket, storage or cookie, and never `analytics.js`, `billing.js` or supabase-js. The CSP meta comes right after the charset.
4. `<meta name="referrer" content="no-referrer">` comes before any request. The script clears the address bar and the history entry first, before the stylesheet and the font are requested.
5. The code is never in the DOM. "Open Ownflow" is a button, so hovering it shows no URL and there is no link address to copy.
6. After 5 minutes it forgets the code. It keeps its message if the browser lost focus after the hand-off, and shows `expired` only if focus never left.
7. Inside a frame it does nothing and shows `nothing-here`.
8. Off a Mac it forwards nothing.
9. It is `noindex, nofollow`, and it stays out of `sitemap.xml`.

GitHub Pages can't set response headers. The meta tags stand in for `Referrer-Policy` and a CSP header, and the script's frame check stands in for `frame-ancestors`.

The page mirrors these voice-app constants. Keep them equal:

- `APP_CALLBACK` in `callback.js` is `BETA_REDIRECT` in `apps/desktop/src-tauri/src/session/pkce.rs`: `ownflow://auth/callback`.
- The page's own address is `WEB_REDIRECT` in the same file: `https://ownflow.ai/auth/callback`. The app sends the browser here once `USE_WEB_REDIRECT` is `true`.
- `LIMITS` in `callback.js` holds the sizes that `parse_callback` in `apps/desktop/src-tauri/src/session/callback.rs` accepts: code 512, state 256 and error 64. The app counts UTF-8 bytes and the page counts characters. The two agree for the ASCII codes and states that Supabase and the app use.
- `FORGET_AFTER_MS` is Supabase's 5-minute PKCE code lifetime. The app drops its pending sign-in after `PENDING_TTL` (10 minutes) in `apps/desktop/src-tauri/src/session/engine.rs`.

The test, from the repo root:

```
node --test _tests/auth-callback.test.mjs
```

It checks the three files, then runs the page in headless Chrome: every state at 1440 and 390 px in both color schemes, and one or more cases named for each rule. A copy of the page that also loads `analytics.js` has to fail it. Without Chrome the browser cases are skipped, and a run that skips them is not a pass.
