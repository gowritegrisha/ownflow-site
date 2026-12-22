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

## The home page (`index.html`)

`index.html`, `home-v4.css` and `home-v4.js` are built from `_src/home/`; its README has the build, the checks and the rules the page keeps. The page is "Just say the word": one dictation pill, five jobs, and the apps where the agents act. `home.css` and `home.js` from the previous page stay in place for cached visitors.

To roll back: `git revert` the commit that published the page (add `-m 1` if it was a merge commit), then restore the files that a browser still asks for while it holds the new `index.html`, which is up to ten minutes, and push both together:

```sh
git revert <commit>
git checkout <commit> -- home-v4.css home-v4.js 'assets/home/keyboard-*.webp'
git commit -m "Keep the new page's files for cached visitors"
```

CTA ids that the previous home page had and this one does not: `home-agent_demo_pause`, `home-agent_demo_run_all`, `home-dictation_demo_finish`, `home-dictation_demo_pause`, `home-dictation_demo_send`, `home-dictation_demo_shift_key`, `home-footer_dictation`, `home-footer_iphone`, `home-footer_meetings`, `home-footer_next_steps`, `home-footer_rewrite`, `home-footer_teams`, `home-footer_your_ai`, `home-header_agents`, `home-header_dictation`, `home-header_iphone`, `home-header_logo`, `home-header_meetings`, `home-header_privacy`, `home-hero_demo_bot`, `home-hero_demo_dictation`, `home-hero_demo_notes`, `home-iphone_demo_cancel`, `home-iphone_demo_dictate`, `home-iphone_demo_finish`, `home-iphone_demo_pause`, `home-iphone_demo_send`, `home-join_download`, `home-join_log_in`, `home-join_send_link`, `home-meetings_demo_no_bot`, `home-meetings_demo_pause`, `home-meetings_demo_record`, `home-meetings_demo_stop`, `home-meetings_demo_with_bot`, `home-privacy_link`, `home-rewrite_demo_cancel`, `home-rewrite_demo_fix`, `home-rewrite_demo_fix_mistakes`, `home-rewrite_demo_formal`, `home-rewrite_demo_friendly`, `home-rewrite_demo_pause`, `home-rewrite_demo_replace`, `home-rewrite_demo_rewrite`, `home-rewrite_demo_select`, `home-rewrite_demo_shorter`, `home-rewrite_demo_undo`, `home-team_demo_accept_<n>`, `home-team_demo_dismiss_<n>`, `home-team_demo_pause`. Events with these ids stop arriving when the page ships. New ids: `home-close_pause`, `home-close_send_link`, `home-faq_consent`, `home-faq_languages`, `home-faq_recordings`, `home-faq_sends_alone`, `home-footer_log_in`, `home-header_jobs`, `home-header_price`, `home-header_send_link`, `home-hero_pause`, `home-hero_send_link`, `home-iphone_replay`, `home-jobs_ask`, `home-jobs_dictation`, `home-jobs_done`, `home-jobs_rewrite`, `home-plan_free_download`, `home-plan_free_send_link`, `home-plan_compare`. The six funnel ids keep their names, order and targets, and `home-meetings_link` is now the "Catch it." job.

## Analytics (`analytics.js`)

PostHog (EU), only after "Allow" in the banner. `privacy.html#site-analytics` is what visitors are told; keep the code and that paragraph in step, and raise `CONSENT_VERSION` when what is collected, who receives it or how long it is kept changes, not for a wording fix. Raising it asks every visitor again, those who said no included.

- On the home page a first visit's banner shows only while the five jobs (`#jobs`) are above the screen, so it covers neither the hero nor a scene, also after scrolling back up. A visit that ends before that is never asked. It stays in the page but invisible, so Tab and a screen reader reach it first, and it shows when it takes focus, when the page is opened at an anchor below the jobs, or when Analytics in the footer is pressed. Nothing is stored or counted while it waits. Every other page asks at once.
- Every link and button carries `data-cta-id="<page>-<slot>"`, script-made ones included. One click sends one event: `download_click`, else `outbound_click`, else `cta_click`. Links that open an invoice carry `data-cta-private`, so only their host is sent. Home page sections carry `data-section-view` and report `section_view` once.
- Heatmaps and session replay are on, with every input masked and no canvas recording, except on `/pricing`, `/account`, `/billing/done` and any page with `data-billing-page`, which print the signed-in email address. Those pages send no scroll or content depth either, which PostHog would turn into a scroll heatmap. A new page that shows anything personal has to be added to `NO_RECORDING_PATH`.
- Network capture, request headers and bodies, console logs, canvas recording, exceptions, dead clicks, feature flags, surveys and autocapture are off in the code, whatever the PostHog project's settings say. Recording also has to be switched on in the project, and recordings are kept there for 30 days.
- "Don't allow" reaches pages that are already open: another tab, or a page brought back by Back, stops, deletes what was stored and reloads. Do Not Track or Global Privacy Control turned on after an "Allow" deletes what was stored too.
- PostHog keeps random IDs and details of the visit (the page the visitor arrived on, the site that sent them and campaign tags) in `localStorage` and `sessionStorage`, plus a copy of the project's settings. No cookie.
- The first `utm_*` values and referring host are kept in `ownflow_first_touch` for 90 days and sent with `download_click` and `checkout_started`.
- Open any page with `?ownflow_internal=1` and allow analytics to mark that browser as ours: its events carry `internal_visitor`.

### PostHog's script

The site serves its own copy of one `posthog-js` release, `third-party/posthog-js-<version>/array.full.js`, with the package's `LICENSE` and `THIRD-PARTY-NOTICES` beside it. `analytics.js` names the file (`POSTHOG_SCRIPT`) and its hash (`POSTHOG_SCRIPT_INTEGRITY`), and the browser does not run a file that doesn't match. No script is fetched from PostHog, so the library changes only when this repo does. The tests run against that file.

To update it:

1. Take `dist/array.full.js` and `LICENSE` from the release's npm package, unchanged: `npm pack posthog-js@<version>`. Put them in `third-party/posthog-js-<version>/`.
2. Set `POSTHOG_SCRIPT` to the new path and `POSTHOG_SCRIPT_INTEGRITY` to `sha384-` plus the output of `openssl dgst -sha384 -binary array.full.js | base64`.
3. Write `THIRD-PARTY-NOTICES` again. The minified file keeps no licence comments, so read what it bundles from the package's `dist/array.full.js.map`: every package under `node_modules`, and rrweb, which is built from the `posthog-js` repository. Copy each one's copyright line and licence text at that version.
4. Run `node --test --test-force-exit --test-concurrency=1 _tests/analytics.test.mjs`. A test that goes red says the library behaves differently.
5. Delete the old folder. A browser that still has the old `analytics.js` cached asks for the old file for a few more minutes, and that visit goes uncounted.

## Sign-in values in the address (`analytics.js`)

A sign-in code, token or Auth error can reach any page: Supabase falls back to the Site URL when a redirect matches nothing, and its implicit flow puts tokens in the fragment. A link from elsewhere can carry an email address, a newsletter's reader id or an ad click id. `analytics.js` therefore keeps only `utm_*`, the names this site's scripts read (`KEPT_QUERY_NAMES`: `plan`, `currency`, `still`, `ownflow_internal`) and `src` when its value is a short snake_case id, which the Mac app's upgrade link sets. It drops a kept value that holds an email address. A fragment stays only when it is shaped like an anchor, such as `#site-analytics`. A script that starts reading a new name has to add it to the list, or the name never reaches it.

This happens first in the script, before the key check, before the visitor's analytics choice is read and before PostHog's script is requested, so PostHog's page view, its storage and the next page's referrer never hold the rest. The referring address loses its query before PostHog reads it, and every address of this site inside an event goes through the same list again, because page speed reports the address as the page was opened. The clean replaces the history entry and adds none.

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

## Sign-up security check (`captcha`)

The Ownflow apps' email sign-up and log-in can carry a Cloudflare Turnstile token. Turnstile runs on `https://ownflow.ai/captcha` rather than inside an app, and the page gives the app the token and nothing else:

| Item | Value |
|---|---|
| Origin the app accepts | `https://ownflow.ai` |
| Message | `{ "token": "<string>" }`, no other key |
| Token not empty | A solved check: at most 2048 characters, valid for 300 seconds and for one request |
| Token empty | The token expired or the check failed (also a timeout or an unsupported browser); the app drops the one it holds |
| Mac app, which frames the page | `window.parent.postMessage(message, "tauri://localhost")` |
| iPhone app, which loads it at the top of a web view | `window.webkit.messageHandlers.ownflow_captcha.postMessage(message)` |
| App to page | Nothing. An app that wants a new token reloads the page |

The rules the page keeps:

1. It acts only when it is framed directly by `tauri://localhost` with nothing above it (`location.ancestorOrigins`), or when it is at the top of a view that has the `ownflow_captcha` handler. For anyone else, a browser tab included, it loads no Turnstile script and renders no widget.
2. It posts to the named origin `tauri://localhost`, never to `*`, so the browser delivers the message to no other parent.
3. It loads two scripts, its own `captcha.js` and Turnstile's `api.js`, plus Turnstile's frame. It loads no analytics, no other site script and no font.
4. The token stays in the call that hands it over: never in the address, storage, a cookie, the DOM (`response-field` is off) or the console.
5. It is `noindex, nofollow`, no page links to it, and it stays out of `sitemap.xml`.
6. The widget is `interaction-only` at the normal size (300 × 65), so most people see nothing. `captcha.css` sets `line-height: 0` on its container, so a visible widget is 65 px tall and fits the Mac app's frame.
7. The site key in `captcha.js` is empty until the production Turnstile site exists, and while it is empty the page does nothing. A site key is public by design; the secret never comes near this repo. The Turnstile site lists only `ownflow.ai` as its hostname, with no `localhost`.

GitHub Pages can't set response headers, so there is no `frame-ancestors` and no CSP header. The CSP is a meta tag, and the frame check and the named target origin stand in for `frame-ancestors`. Anyone can still frame the page or open it: they get an empty page, no widget and no message. A native app of someone else's that loads the page in its own web view with a handler named `ownflow_captcha` gets a token, just as a person who solves the check on ownflow.ai does. So does any Tauri app, because every Tauri app's page on macOS and Linux has the origin `tauri://localhost`, and the frame check can't tell them apart. Both are acceptable: a token is single-use, expires after 300 seconds, only shows that a person solved the check, and holds nothing from anyone's account.

The test, from the repo root:

```
node --test _tests/captcha.test.mjs
OWNFLOW_REAL_TURNSTILE=1 node --test --test-name-pattern "real Turnstile" _tests/captcha.test.mjs
```

The first runs static checks, the message contract against a fake window (where the exact target `tauri://localhost` is checked), and the page in headless Chrome with a fake Turnstile, top-level and framed by allowed and other origins. The second loads Cloudflare's real `api.js`, which needs the network: with the always-pass test key it checks the token and the CSP, top-level and framed, and with the forced-interactive test key it checks that the visible widget is 65 px tall in a 300 × 65 frame. Without Chrome the browser cases are skipped, and a run that skips them is not a pass.
