# ownflow-site
Ownflow website (ownflow.ai), served by GitHub Pages.

## Buying, account and withdrawal (`billing.js`)

`buy.html`, `account.html`, `billing/done.html` and `withdraw.html` sell, show, cancel and withdraw from Pro. They share `billing.js`. `withdraw.html` is styled by `billing/sky.css`, `buy.html` by `billing/sky.css` and `billing/buy.css`, the other two by `billing/pay.css`. `data-billing-page` on `<body>` says which part runs. The billing routes live on the voice-app `api` function under `/functions/v1/api/v1/billing` and allow the origin `https://ownflow.ai` only; `ops/billing-test-mode.md` in voice-app describes them. `pricing.html` takes no payments and loads `billing.js` for `sales_open` alone; see "The pricing page" below.

- `sales_open` in `BILLING_CONFIG` is the site's switch. It is `true`. While it is `false`, no page starts a payment or offers one, and `/buy` calls nothing, and `/account` and `/billing/done` leave out Stripe's link to an open invoice and say payments aren't open. Withdrawing works either way.
- `max_open` is Max's switch, on top of `sales_open`. It is `true`. While it is `false`, "Get Max" on `/pricing` and `/buy?plan=max` say Max isn't open, `/account` offers no Max, and `/buy?plan=max` calls nothing. With it on, the server decides: `/buy?plan=max` sells Max only from the euro price in `max_prices`, sends `plan_id` `max`, and never sells Pro. A sign-in started there comes back to `/buy` without its query, so the plan is noted in `localStorage` (`ownflow_buy_plan`). Every `GET /billing/status` sends `x-ownflow-plans: max`. `_tests/max.test.mjs` checks all of this.
- Words for buyers are in `billing/words.en.json` and `billing/words.es.json`. A sentence nobody has accepted is a `[[words: key]]` mark, and the seller's name, address, phone and tax number are `[[seller: …]]` marks at the foot of `/buy` and in `terms.html`. Before publishing, `node _tests/publish-ready.mjs` has to pass; it fails while a mark is left. A sentence written in the HTML is what shows when a word file can't be read (and, for `noscript_support`, without JavaScript): accepted words go into the page too, and `_tests/billing.test.mjs` checks that they match `words.en.json`.
- English or Spanish: the visitor's choice (`ownflow_lang` in `localStorage`), else the browser's language. On `/account` and `/billing/done` the header and footer follow it too. `/buy` has one button for the other language and its footer follows the choice.
- `terms.html` holds the terms of the day of the sale in English and Spanish, the same text voice-app attaches to the purchase email (`sale_terms_text.ts`), and shows its version (`SALE_TEXT_VERSION`). Change both together.
- Sign-in is Google or a code sent by email, through the app's Supabase project (`vppwhrhiegiqijxupxvn`). supabase-js 2.119.0 comes from jsDelivr with an integrity hash. The only key in the site is Supabase's publishable key. Before the code service requires a human check, set the Turnstile site key in both `billing.js` (`turnstile_site_key`) and `captcha.js` (`SITE_KEY`): the email code then sends the answer. Both are empty, and then no widget is loaded. With a key, the check starts when the email field is first used, so a visitor who signs in with Google is not checked, and the newest answer is the one sent. The website uses the Turnstile action `site_email` and the app bridge uses `app_email`. A failed check leaves the provider buttons available.
- On `/account`, `/buy` and `/withdraw`, the page asks `POST /sign-in-codes` for a code. A 32-byte random verifier stays in memory for this sign-in, including resends. The request sends its SHA-256 digest. The response sets the length (six boxes over one input or ten digits in a plain field) and lifetime in seconds. The page sends the code, email, code ID and verifier only to `POST /sign-in-codes/verify`. Supabase exchanges the returned token hash for a session.
- Only a `404` with `error.code` equal to `sign_in_codes_off` on the send request selects Supabase email delivery (ten digits, one hour). A different error never triggers a second delivery. Verification stays with the sender even if the switch changes. A successful resend replaces the previous delivery. Leaving the code screen discards the verifier.
- `providers_open` in `BILLING_CONFIG` adds Apple and GitHub to both account forms. It stays off until Mac 0.12.0 supports those providers. Before enabling it, check the OAuth callbacks, Apple relay addresses, verified GitHub identities and the allowed return to `https://ownflow.ai/account`. Verify that each provider reaches the same account on the Mac.
- `code_sign_up_open` controls account creation by email independently. Keep it off until the six-digit code service is live and a released Mac app supports emailed codes. While it is off, the sign-up form offers only the available providers. Email login still sends `create_account: false` (or `shouldCreateUser: false` for Supabase). The code service checks account eligibility at verification. The Supabase fallback can return `otp_disabled` when asked to send. Both use `err_no_account` for a missing account. Keep email confirmation enabled.
- With `providers_open` on, signed-out buyers and people choosing to sign in on `/withdraw` go through `/account`, including its Apple button and Hide My Email reminder. Only that page can create accounts by code. The open withdrawal form still works without signing in. The return choice (`pro`, `max` or `withdraw`) travels in `?from=` and, during provider sign-in, in this tab’s `sessionStorage` (`ownflow_billing_return`). The account page restores the choice after a cancelled provider sign-in. For a Supabase email button opened in another tab, the latest successful fallback request stores the choice or `none` and the send time in `localStorage` (`ownflow_email_return`). This record lasts at most one hour for routing and is removed on use. Only a fresh sign-in returns to billing.
- Signed out, `/account` advertises no Mac app and offers no file. With both switches off, its one mention of the Mac is the "No Google account?" help on "Create an account", which says the Mac needs no account and gives the download page's address. Signed in, a computer gets "Download for Mac", however narrow its window. A phone or a tablet gets the Mac's address and "Copy Mac link". The line under it names Google for an account that has Google, and the email address for any other. With `providers_open` on, only the login form reminds people who hid their email to choose Apple again. The Mac hint names the method used here. When email registration is closed, an email login uses a linked provider for the Mac hint if one is available. If the tab has no record of that sign-in, the hint uses the account’s primary provider.
- `testflight_open` and `testflight_url` in `BILLING_CONFIG` switch on the iPhone beta link; both are unset. With both set, a member on an iPhone with iOS 26 or later gets "Try it on this iPhone" first. Open it only while the beta takes new people and the link works.
- `buy.html`, `withdraw.html` and `account.html` load `billing.js?v=4`. The account page loads `billing/account.css?v=4`, and `billing.js` asks for the two word files with `?v=4`, so a browser holding an older copy of any of them fetches the new one. Raise the number with a change that the old file can't serve. The word files share the script's number, which is written in both `account.html` and `billing.js`; a test keeps them equal.
- CTA ids that `/account` had and no longer has: `account-header_sign_up`, `account-header_log_in`, `account-header_back`, `account-share_mac_link`. Events with these ids stop arriving when the page ships. New ids: `account-form_sign_up`, `account-form_log_in`, `account-no_google`, `account-no_google_download`, `account-copy_mac_link`, `account-testflight`.
- `/account`, `/billing/done`, `/buy` and `/withdraw` carry a content security policy, show nothing inside a frame, and follow a payment link from the api only to `stripe.com` hosts. A new host, or a change to `STYLE` in `analytics.js`, has to go into those policies (`_tests/sale-pages.test.mjs`).
- Supabase sends the browser back with `?code=…`. `billing.js` removes the code, Supabase's error fields and Stripe's `session_id` from the address bar before `analytics.js` counts the page view. Keep `billing.js` before `analytics.js`.
- One price is written in these pages: `/buy` shows a signed-out visitor the list price from `data-pro` and `data-max` in `buy.html`, in cents, because `GET /billing/status` needs a sign-in. `_tests/buy.test.mjs` holds it to `pricing.html`, so change both together. Every other price comes from the server: signed in, `/buy` and the plan box read it from `GET /billing/status`, which also has to send what the pages show beside it: `prices` (a list of `{amount, currency}` in cents) for `/buy`; `price`, `refund_until` and `withdrawal` (`{state: "requested" | "returned", received_at, refund_by, amount}`) for `/account`; and `granted_plan_id` (`pro` or `max`) when the plan comes from a grant and there is no subscription, so that `/buy` says they already have Pro and sells nothing (a Pro trial is not a grant). While it is `requested`, a `refund_by` that has passed shows `withdraw_stuck_refund`, never a promise; without `amount` that sentence says `first_payment`. `/buy` reads the terms version from `GET /billing/terms`. Without a price and a terms version it sells nothing; without the others the line is left out, and the withdrawal button stays. After the last day the server may send no `refund_until` or the passed one: `/account` and `/withdraw` treat both alike (a calendar day lasts to its end in Madrid, a timestamp to its moment). With `withdrawal` `requested` or `returned`, `/withdraw` names no amount.
- `/buy` is one card: price, what Pro is, the conditions, one box, "Continue to payment", the account. The button is always active; without the tick it shows the error, moves focus to the box and calls nothing. The mark above the title is one part (`.mark` in `buy.html` and `billing/buy.css`).
- `/buy` sends `{plan_id, currency, consent: {terms_version, starts_now: true, language}}` to `POST /billing/checkout`, only with the box ticked. When `GET /billing/status` says `takes_purchase_source`, it also sends `purchase_source`: a listed `src` from the incoming link or the preceding pricing entry when available, or `website` for a plain visit. Invalid and repeated values are omitted. Where the page can no longer know what the link said, it sends nothing: back from a sign-in through another site (Google's, say), after a reload or Back, opened from a page of this site in a new tab, or coming from such a page in a browser without the Navigation API. A return from account sign-in uses an empty `src=` so checkout omits the source even if an earlier pricing entry is visible. Nothing is stored to carry the value across a sign-in. Pricing links stay `/buy` and `/buy?plan=max`.
- `/withdraw` calls `POST /billing/withdraw` with a sign-in and `POST /billing/withdraw_form` without. Both send `language`, the language on screen (`en` or `es`), which the server uses for its emails; an `api` that doesn't know the field ignores it. After the second one the page is the same for every address.
- `/withdraw` shows one card and one button at each step, and its title says which. Every sentence of every state has its own key in the word files; dates, amounts and addresses go in as `{…}` parameters, and times are Madrid time. Signed in, it reads `GET /billing/status` to fill the last day, the amount and the period end of step 1 where the server sends them; withdrawing doesn't wait for it. Without sign-in, the last page repeats the typed address and nothing that was found. The header mark is one `<img>` in `withdraw.html`.
- No page says an email was sent. None goes out while the sale switch, a seller setting or the Resend key is missing, and the purchase email waits for a paid first invoice; the server's answers say neither. So `done_received`, `withdraw_done_email` and `withdraw_done_keep` are in the word files and on no page. Draw them only when an answer says the email is going out.
- `/billing/done` asks `GET /billing/status` every 3 seconds for up to a minute. The plan itself is granted by the webhook, not by this page. "Open Ownflow" is held back until the first answer. With none, it comes 5 seconds after the request left, and 20 seconds after the page at the latest if none has left (`billing/hold.js`). `/account` has no plan change, and the site never calls `POST /billing/change_plan`.
- Analytics, only after Allow: `checkout_started` (`plan_id`, `currency`, `trial_days`) and `checkout_done` (`plan_id`, `currency`, `status`). No name or address goes into an event, and these pages are never recorded.

## Addresses

Links, canonical tags and the text copies give each page without ".html" (`/pricing`, `/download`, `/privacy`). GitHub Pages answers both spellings without redirecting, so the files keep their names and the old addresses still work. The apps and the release script open some of each. Links between pages are relative (`pricing`, `./#dictation`, `../support`). `/pricing/` with a slash answers 404. A preview server has to resolve `/pricing` to `pricing.html`, as `_src/home/tools/serve-home.mjs` does. `_tests/addresses.test.mjs` checks all of this.

## The pricing page (`pricing.html`)

`pricing.html`, `pricing-v3.css` and `pricing-v2.js` are built from `_src/pricing/` by the same build as the home page. It shows Free, Pro at 18 and Max at 69 a month, in euros, with a table of what each has under the prices. The table is the one for the day of the sale, so publish it together with the server.

- While sales are closed, "Get Pro" and "Get Max" only answer under the button and start no sign-in; without JavaScript they open `/download`. Nothing is stored. The page loads `billing.js` for `sales_open` alone: with it on, "Get Max" is a link to `/buy?plan=max` when `max_open` is on too (else it says Max isn't open), and "Get Pro" is a link to `/buy`, signed in or not, also from the Mac app's `pricing?plan=pro&src=…`.
- Prices are in euros only. `?currency=` and a currency chosen before change nothing.
- The Mac app's Upgrade link, `pricing?plan=pro`, brings the Pro card into view; an older app's `?plan=business` does the same, and `?plan=max` shows Max.

CTA ids that the previous pricing page had and this one does not: every `pricing-menu_*` and `pricing-faq_*`, `pricing-pro_download`, `pricing-header_dictation`, `pricing-header_meetings`, `pricing-header_privacy`, `pricing-footer_meetings`, `pricing-footer_connect_your_ai`, `pricing-footer_download`, `pricing-footer_release_notes`, `pricing-privacy_link_2`, and the ones `billing.js` made (`pricing-continue_checkout`, `pricing-sign_out`, `pricing-your_account`, `pricing-go_to_account`, `pricing-sign_in_again`). `pricing-currency_eur` and `pricing-currency_usd` went with the switch between euros and dollars, and `pricing-compare` with the closed table. Events with these ids stop arriving when the page ships. New ids: `pricing-data_cloud`, `pricing-data_local`, `pricing-footer_changelog`, `pricing-footer_log_in`, `pricing-free_send_link`, `pricing-header_jobs`, `pricing-header_log_in`, `pricing-header_send_link`, `pricing-max_checkout`, `pricing-max_note_download`, `pricing-max_note_write`, `pricing-pro_note_download`, `pricing-replay`, `pricing-write_bullet_points`, `pricing-write_fix`, `pricing-write_formal`, `pricing-write_friendly`, `pricing-write_shorter`, `pricing-write_warmer`. `pricing-pro_checkout` now counts a press of "Get Pro" while payments are off.

## The home page (`index.html`)

`index.html`, `home-v7.css` and `home-v7.js` are built from `_src/home/`; its README has the build, the checks and the rules the page keeps. The page is "Just say the word": one dictation pill with a language choice, two stories that play by themselves and can be tried (two stages from 1001 px, one sentence on an iPhone below that), and the apps where the agents act. `home.css`, `home.js`, `home-v4.css`, `home-v4.js`, `home-v5.css`, `home-v5.js`, `home-v6.css`, `home-v6.js` and `pricing-v2.css` from earlier pages stay in place for cached visitors. A change that the old script or style can't serve gets a new name.

To roll back the home and pricing pages: `git revert` the commit that published them (add `-m 1` if it was a merge commit), then restore the files that a browser still asks for while it holds the new `index.html` or `pricing.html`, which is up to ten minutes, and push both together:

```sh
git revert <commit>
git checkout <commit> -- home-v7.css home-v7.js pricing-v3.css pricing-v2.js assets/home/voice assets/home/photo-mira.webp assets/home/photo-leo.webp assets/home/photo-you.webp 'assets/home/story-*.webp' assets/pricing
git commit -m "Keep the new pages' files for cached visitors"
```

CTA ids that the previous home page had and this one does not: `home-agent_demo_pause`, `home-agent_demo_run_all`, `home-dictation_demo_finish`, `home-dictation_demo_pause`, `home-dictation_demo_send`, `home-dictation_demo_shift_key`, `home-footer_dictation`, `home-footer_iphone`, `home-footer_meetings`, `home-footer_next_steps`, `home-footer_rewrite`, `home-footer_teams`, `home-footer_your_ai`, `home-header_agents`, `home-header_dictation`, `home-header_iphone`, `home-header_logo`, `home-header_meetings`, `home-header_privacy`, `home-hero_demo_bot`, `home-hero_demo_dictation`, `home-hero_demo_notes`, `home-iphone_demo_cancel`, `home-iphone_demo_dictate`, `home-iphone_demo_finish`, `home-iphone_demo_pause`, `home-iphone_demo_send`, `home-join_download`, `home-join_log_in`, `home-join_send_link`, `home-meetings_demo_no_bot`, `home-meetings_demo_pause`, `home-meetings_demo_record`, `home-meetings_demo_stop`, `home-meetings_demo_with_bot`, `home-privacy_link`, `home-rewrite_demo_cancel`, `home-rewrite_demo_fix`, `home-rewrite_demo_fix_mistakes`, `home-rewrite_demo_formal`, `home-rewrite_demo_friendly`, `home-rewrite_demo_pause`, `home-rewrite_demo_replace`, `home-rewrite_demo_rewrite`, `home-rewrite_demo_select`, `home-rewrite_demo_shorter`, `home-rewrite_demo_undo`, `home-team_demo_accept_<n>`, `home-team_demo_dismiss_<n>`, `home-team_demo_pause`. Events with these ids stop arriving when the page ships. New ids: `home-close_pause`, `home-hero_more`, `home-faq_consent`, `home-faq_languages`, `home-faq_recordings`, `home-faq_sends_alone`, `home-footer_log_in`, `home-header_jobs`, `home-header_price`, `home-header_phone_log_in`, `home-hero_pause`, `home-hero_sign_up`, `home-jobs_ask`, `home-jobs_dictation`, `home-jobs_done`, `home-jobs_ready`, `home-jobs_rewrite`, `home-plan_free_download`, `home-close_sign_up`, `home-plan_free_sign_up`, `home-plan_compare`. At 600 px and below the Mac link buttons are now "Sign up free" and the header button is "Log in" (`home-header_phone_log_in`), so `home-header_send_link`, `home-hero_send_link`, `home-plan_free_send_link` and `home-close_send_link` stop arriving from this page. The six funnel ids keep their names, order and targets, and `home-meetings_link` is now the "You talk." title over the first stage. The `home-jobs_*` ids and `home-meetings_link` are the titles over the computer's stages, so a phone or tablet sends none of them.

## The privacy page, the full notice and the processor terms

`privacy.html`, `notice.html` and `dpa.html` say what the rendered notice says, word for word. The words come from the renderer in the voice-app repo, so don't type them here. To make the pages again for another date of publication, from the repo root:

```sh
python3 -I _src/notice.py --voice-app ../voice-app --date YYYY-MM-DD --set site_email_code=true --keep /tmp/notice
python3 -I _tests/notice-words.py /tmp/notice
```

`_src/notice.py` keeps each page's head, header and footer and writes `<main>` again with the table of contents and the labelled table cells. `_tests/notice-words.py` takes the three rendered files as input and fails when a word or a link differs, or when a file is missing.

## The version on the download page

The button on `download.html` serves the latest release of `gowritegrisha/ownflow-releases`. One script writes that release's number under the button and into the copies of the page in `llms.txt` and `llms-full.txt`, so don't type it by hand. After a release, run these and commit what changed:

```sh
python3 -I _src/version.py
node --test _tests/version.test.mjs
```

The script asks GitHub for the latest release; `python3 -I _src/version.py x.y.z` writes a number you give it instead. The test fails while the page is behind the release. `OWNFLOW_OFFLINE=1` skips its call to GitHub.

## Analytics (`analytics.js`)

PostHog (EU), only after "Allow" in the panel. `privacy.html#site-analytics` is what visitors are told; keep the code and that paragraph in step, and raise `CONSENT_VERSION` when what is collected, who receives it or how long it is kept changes, not for a wording fix. Raising it asks every visitor again, those who said no included.

- The panel stands in the page and never floats, so it lies over nothing. On the home page it follows the two stories (`#jobs`), and at 600 px and below the keyboard section after them (`#iphone`). On the pricing page it follows the plans (`#plans`), on `/download` and `/meetings` the sky, and on a page to read its first section. On a page of one screen it stands just above the footer: `/account`, `/buy`, `/withdraw`, `/billing/done` and the wrong-address page. On "Your account" it stands right after the next step (`[data-analytics-after]`). `/account` asks only once its first screen is there and moves the panel when the screen changes. It takes no focus and scrolls nowhere, and nothing is stored or counted until it is answered.
- One line says what may happen, and "Details" holds the rest, in place. The choices are two equal buttons drawn by one rule. Its style is `STYLE` in `analytics.js`, the same on every page.
- "Analytics" in the footer opens it just above the footer, with the focus on the question and the choice made before; after an answer the focus goes back to "Analytics". Answering moves nothing above it. `_tests/banner.test.mjs` measures all of this.
- The panel and the footer's button are Spanish where the page is (`<html lang>`, so only on pages with a language button), and follow that button while the panel is open. The words are in `BANNER_WORDS`; an answer counts in both languages.
- Every link and button carries `data-cta-id="<page>-<slot>"`, script-made ones included. One click sends one event: `download_click`, else `outbound_click`, else `cta_click`. Links that open an invoice carry `data-cta-private`, so only their host is sent. Home page sections carry `data-section-view` and report `section_view` once; no other page reports sections, because `privacy.html` names only the home page's.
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

A sign-in code, token or Auth error can reach any page: Supabase falls back to the Site URL when a redirect matches nothing, and its implicit flow puts tokens in the fragment. A link from elsewhere can carry an email address, a newsletter's reader id or an ad click id. `analytics.js` therefore keeps only `utm_*`, the names this site's scripts read (`plan`, `currency`, `still`, `ownflow_internal`) and `src` when its value is a short snake_case id, which the Mac app's upgrade link sets. On `/account` with code sign-up enabled it also keeps exactly `from=pro`, `from=max` or `from=withdraw` so reloading preserves the return choice. It drops a kept value that holds an email address. A fragment stays only when it is shaped like an anchor, such as `#site-analytics`. A script that starts reading a new name has to add it to the list, or the name never reaches it.

This happens first in the script, before the key check, before the visitor's analytics choice is read and before PostHog's script is requested, so PostHog's page view, its storage and the next page's referrer never hold the rest. The referring address loses its query before PostHog reads it, and every address of this site inside an event goes through the same list again, because page speed reports the address as the page was opened. The clean replaces the history entry and adds none.

No page sends the browser on to a URL taken from its query or fragment.

## Tests

With Node 22 and Google Chrome, from the repo root:

```
node --test _tests/addresses.test.mjs
node --test _tests/analytics.test.mjs
node --test _tests/banner.test.mjs
node --test _tests/billing.test.mjs
node --test _tests/buy.test.mjs
node --test _tests/withdraw.test.mjs
node --test _tests/home.test.mjs
node --test _tests/home-voice.test.mjs
node --test _tests/pricing.test.mjs
node --test _tests/max.test.mjs
node --test _tests/sale-pages.test.mjs
node --test _tests/pages.test.mjs
node --test _tests/phone.test.mjs
node --test _tests/sign-up.test.mjs
node --test _tests/account-options.test.mjs
```

The billing, banner, buy, max, phone, sale-pages, sign-up and withdraw tests serve a copy of the site with a fake supabase-js and a pretend billing server (`_tests/pay-harness.mjs`). Nothing leaves the machine.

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
