/*
 * Sign-in and billing on the site: /buy, /withdraw, /account and /billing/done.
 * One plain script; each page says which part runs with data-billing-page on
 * <body>.
 *
 * - Sign-in uses Google or an emailed code, plus Apple and GitHub on
 *   /account when providers_open is on. All use the app's own Supabase
 *   project, so the same sign-in is the same Ownflow account. supabase-js
 *   comes from a pinned jsDelivr build with a subresource integrity hash.
 * - Supabase sends the browser back with ?code=… (PKCE). This script takes the
 *   code out of the address bar before anything else runs, so it never reaches
 *   a page view, then exchanges it.
 * - The billing routes live on the api function, which allows
 *   https://ownflow.ai on /v1/billing only. The site sends the Supabase access
 *   token; no key or secret is in this file. The publishable key below is
 *   public by design: it only starts a sign-in. Withdrawing without sign-in
 *   sends no token at all.
 * - The words a buyer reads come from billing/words.en.json and
 *   words.es.json. A file that doesn't load gives way to the other language's;
 *   with neither, the text in the HTML stays and /buy sells nothing. Every
 *   price comes from the server, except the list price /buy shows a signed-out
 *   visitor, which buy.html holds.
 * - sales_open is the site's switch. While it is false no page starts a
 *   payment. The server has its own switch and refuses a checkout without it.
 *   /pricing loads this script for the switch alone: with it on, "Get Pro"
 *   there leads to /buy.
 * - Max has a switch of its own, max_open, on top of sales_open. While it is
 *   false no page offers or sells Max, and the Pro pages are as they are
 *   without it. /buy?plan=max sells Max or nothing, never Pro. Every
 *   /billing/status says "x-ownflow-plans: max", or the server calls a Max
 *   plan "pro".
 * - code_sign_up_open says whether an emailed code may make a new account.
 *   While it is false the code only signs in an account that exists, and a new
 *   person signs up or buys with an available provider.
 * - /account is drawn as its own screens: "Welcome back", "Create an account"
 *   (at /account#sign-up), the code and "Your account". Before "Your account"
 *   it asks /v1/auth/admit, which takes a place for a new person. Signed out it
 *   offers no Mac file; signed in it gives a computer the download and a phone
 *   the Mac's address.
 * - testflight_open is the iPhone beta's own switch. While it is false, or
 *   testflight_url is empty, no page mentions TestFlight.
 * - Nothing here grants a plan. The webhook does, when Stripe confirms.
 *
 * Events, only after the visitor allowed analytics (analytics.js):
 *   checkout_started  plan_id, currency, trial_days, before going to Stripe
 *   checkout_done     plan_id, currency, status, once Stripe reports the plan
 * No name or email address goes into an event.
 */
(function () {
  "use strict";

  const BILLING_CONFIG = {
    sales_open: true,
    // Max, on top of sales_open. The server has its own switch for it too.
    max_open: true,
    // Apple and GitHub on /account, including returns to checkout and withdrawal.
    providers_open: false,
    // Existing accounts can still sign in by email while registration is closed.
    code_sign_up_open: false,
    // "Try it on this iPhone" on "Your account": the public TestFlight link, and its switch. Open it only while the
    // beta takes new people and the link works.
    testflight_open: false,
    testflight_url: "",
    // Only the Supabase fallback uses fixed digits and expiry.
    code_length: 10,
    code_ttl_ms: 60 * 60 * 1000,
    supabase_url: "https://vppwhrhiegiqijxupxvn.supabase.co",
    supabase_publishable_key: "sb_publishable_vfFjoG0zXtejDeXUX7goxg_Z6NoHKa2",
    api_base: "https://vppwhrhiegiqijxupxvn.supabase.co/functions/v1/api/v1",
    supabase_js_src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js",
    supabase_js_integrity: "sha384-uteMfOloLDGt042uDz+xHGF3ym63/WQ6rFq7murQRG8Ih7QrXGEGNtWd8688sb4O",
    // A payment link is followed to this domain and its subdomains only.
    stripe_domain: "stripe.com",
    // Cloudflare Turnstile for the emailed code. The same key as SITE_KEY in captcha.js; a site key is public by
    // design. While it is empty no widget is loaded and sign-in sends no CAPTCHA answer.
    turnstile_site_key: "",
    turnstile_src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
  };

  const config = BILLING_CONFIG;
  const page = document.body.getAttribute("data-billing-page");

  const maxOpen = () => config.sales_open && config.max_open;
  const BUY_SOURCES = new Set([
    "welcome_hour_used", "cleanup_try", "rewrite_try", "notes_try", "next_steps_try",
    "ask_try", "incall_try", "screen_try", "connectors_try", "mcp_transcript",
    "history_closing", "history_wall", "trial_progress", "trial_ending", "trial_end",
    "win_back", "first_run", "settings", "website",
  ]);

  // An absent src means a plain visit. An explicit but unusable one must
  // never replace an earlier checkout choice with "website".
  function sourceOf(url) {
    const values = url.searchParams.getAll("src");
    if (!values.length) return "website";
    return values.length === 1 && BUY_SOURCES.has(values[0]) ? values[0] : null;
  }

  // Keep the original entry only. Drop unknown text and duplicates before
  // any click. An empty parameter distinguishes a bad link from a plain visit.
  if (page === "pricing" || page === "buy") {
    const url = new URL(location.href);
    if (url.searchParams.has("src")) {
      const src = sourceOf(url);
      const pairs = url.search.slice(1).split("&");
      let seen = false;
      url.search = pairs.map((pair) => {
        if (!new URLSearchParams(pair).has("src")) return pair;
        if (seen) return null;
        seen = true;
        return "src=" + (src || "");
      }).filter((pair) => pair !== null).join("&");
      if (url.href !== location.href) {
        try {
          history.replaceState(history.state, "", url.href);
        } catch (e) {
          // A blocked history update cannot prevent opening the page.
        }
      }
    }
  }

  // On /pricing, "Get Pro" and "Get Max" become plain links to /buy, which sorts out who is signed in; pricing-v2.js,
  // which runs after this, then leaves them alone. With sales open and Max closed, "Get Max" is marked, and
  // pricing-v2.js says so when it is pressed. With sales closed, and for everything else there, nothing happens here.
  if (page === "pricing") {
    if (!config.sales_open) return;
    const link = (plan, href) => {
      const button = document.querySelector('[data-buy="' + plan + '"]');
      if (!button) return;
      button.setAttribute("href", href);
      button.setAttribute("referrerpolicy", "origin");
      button.removeAttribute("data-buy");
    };
    link("pro", "buy");
    if (maxOpen()) link("max", "buy?plan=max");
    else {
      const max = document.querySelector('[data-buy="max"]');
      if (max) max.setAttribute("data-closed", "");
    }
    return;
  }
  const SESSION_KEY = "sb-" + new URL(config.supabase_url).hostname.split(".")[0] + "-auth-token";
  const CURRENCY_KEY = "ownflow_currency";
  const LANG_KEY = "ownflow_lang";
  const DONE_SENT_KEY = "ownflow_checkout_done";
  const BUY_EXPIRED_KEY = "ownflow_buy_expired";
  const BUY_PLAN_KEY = "ownflow_buy_plan";
  const PLANS_HEADERS = { "x-ownflow-plans": "max" };
  const REQUEST_TIMEOUT_MS = 20000;
  const CONFIRM_POLL_MS = 3000;
  const CONFIRM_WAIT_MS = 60000;
  const SUPPORT_EMAIL = "support@ownflow.ai";
  // The iPhone app needs this iOS or later.
  const IOS_NEEDED = 26;
  const MAC_URL = "https://ownflow.ai/download";
  const MAC_ADDRESS = "ownflow.ai/download";
  // Set while a provider sign-in started on "Create an account" is away, so that a failed one comes back to it.
  const SIGN_UP_KEY = "ownflow_sign_up";
  const LANGS = ["en", "es"];
  const CURRENCIES = ["eur", "usd"];
  const PLAN_NAMES = { pro: "plan_pro", max: "plan_max" };
  const PLAN_ALIASES = { business: "pro" };

  // ---- address bar ---------------------------------------------------------

  // Before analytics.js counts the page view: the sign-in code, Supabase's
  // error fields and Stripe's session id leave the address bar.
  const landing = (function cleanAddress() {
    const url = new URL(window.location.href);
    const out = {
      code: url.searchParams.get("code"),
      error: url.searchParams.get("error_description") || url.searchParams.get("error"),
      from: url.searchParams.get("from"),
      plan: url.searchParams.get("plan"),
      currency: url.searchParams.get("currency"),
    };
    let changed = false;
    ["code", "error", "error_code", "error_description", "session_id", "state"].forEach((key) => {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    });
    if (url.hash.indexOf("error") >= 0 || url.hash.indexOf("access_token") >= 0) {
      url.hash = "";
      changed = true;
    }
    if (changed) {
      try {
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      } catch (e) {
        // Old browsers: the page still works.
      }
    }
    return out;
  })();

  // GitHub Pages sends no frame-ancestors, so a page shown inside a frame stops here: it shows nothing, loads nothing
  // and nothing on it can be pressed.
  let framed = true;
  try {
    framed = window.top !== window.self;
  } catch (e) {
    // Not allowed to look: that is a frame.
  }
  if (framed) {
    document.documentElement.style.display = "none";
    return;
  }

  // ---- small helpers -------------------------------------------------------

  function storageGet(store, key) {
    try {
      return store.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(store, key, value) {
    try {
      if (value === null) store.removeItem(key);
      else store.setItem(key, value);
    } catch (e) {
      // Storage blocked: the choice holds for this page only.
    }
  }

  function track(name, properties) {
    const analytics = window.ownflowAnalytics;
    if (!analytics || typeof analytics.capture !== "function") return false;
    try {
      return analytics.capture(name, properties) === true;
    } catch (e) {
      return false;
    }
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach((key) => {
      if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach((child) => {
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  /** The ring of the plan's heading on /account. */
  const RING_MARK = '<svg width="37" height="37" viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 5a27 27 0 1 0 0 54a27 27 0 1 0 0-54M37.5 14.5a15 15 0 1 0 0 30a15 15 0 1 0 0-30"/></svg>';

  /**
   * Google refuses to sign people in inside other apps' browsers. Named apps, Android's web view ("; wv)") and iOS's,
   * which leaves "Safari/" out.
   */
  function inAppBrowser() {
    const ua = navigator.userAgent || "";
    if (/FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|\bLine\/|MicroMessenger|Snapchat|musical_ly|BytedanceWebview|TikTok|Twitter|Pinterest/i.test(ua)) return true;
    if (/Android/.test(ua) && /; wv\)/.test(ua)) return true;
    return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua) && navigator.standalone !== true;
  }

  /** The chevron of a disclosure. */
  const CHEVRON = '<svg width="10" height="5" viewBox="0 0 10 5" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M0 0l5 5 5-5"/></svg>';

  /** A phone or tablet installs nothing from here: it gets the Mac's address. An iPad calls itself a Mac, with a touch screen. */
  function handheld() {
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }

  /** An iPhone that can run the app. Safari on iOS 26 says "OS 18_…" and tells its version in "Version/". */
  function iphoneRunsTheApp() {
    const ua = navigator.userAgent || "";
    if (!/iPhone|iPod/.test(ua)) return false;
    const version = ua.match(/Version\/(\d+)/) || ua.match(/OS (\d+)_/);
    return !!version && Number(version[1]) >= IOS_NEEDED;
  }

  const one = (selector) => document.querySelector(selector);
  const all = (selector) => Array.from(document.querySelectorAll(selector));

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  function setBusy(button, busy) {
    if (!button) return;
    if (busy) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }

  function isBusy(button) {
    return !!button && button.getAttribute("aria-disabled") === "true";
  }

  function focusOn(node) {
    if (!node) return;
    node.setAttribute("tabindex", "-1");
    node.focus();
  }

  function siteRoot() {
    return document.body.getAttribute("data-site-root") || "";
  }

  /** Where Supabase sends the browser back: the page itself, without .html. */
  function returnUrl() {
    const path = window.location.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
    return window.location.origin + path;
  }

  const ctaId = (slot) => page + "-" + slot;

  // ---- the plan /buy was asked for -----------------------------------------

  // A sign-in comes back to /buy without its query (the return address has to stay the one Supabase allows), so a
  // sign-in started for Max notes it, and the way back puts ?plan=max into the address again.
  const maxAsked = page === "buy" && (function () {
    if (landing.plan) return landing.plan.toLowerCase() === "max";
    if ((!landing.code && !landing.error) || storageGet(window.localStorage, BUY_PLAN_KEY) !== "max") return false;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("plan", "max");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch (e) {
      // Old browsers: the page still sells Max.
    }
    return true;
  })();

  function noteBuyPlan() {
    if (page === "buy") storageSet(window.localStorage, BUY_PLAN_KEY, maxAsked ? "max" : null);
  }

  // Called only when the server takes a source. The original link can be this
  // page, this page before a sign-in, or the preceding pricing page. Where it
  // can no longer be known, nothing is sent: "website" is for a plain visit only.
  function buySource() {
    const here = new URL(location.href);
    if (here.searchParams.has("src")) return sourceOf(here);
    // A reload, or Back from another site, may follow a sign-in whose code has already left the address.
    const arrival = performance.getEntriesByType("navigation")[0]?.type;
    if (arrival === "reload" || arrival === "back_forward") return null;
    const signedInHere = !!(landing.code || landing.error);
    // A typed or bookmarked visit is independent of the last tab entry.
    if (!signedInHere && !document.referrer) return "website";
    const nav = window.navigation;
    const entries = nav?.currentEntry ? nav.entries() : [];
    const at = nav?.currentEntry ? nav.currentEntry.index : 0;
    let index = at;
    const previous = (path) => {
      const address = entries[--index]?.url;
      if (!address) return null;
      const url = new URL(address);
      if (url.origin !== here.origin || url.pathname.replace(/\.html$/, "") !== path) return null;
      return url;
    };
    const buy = here.pathname.replace(/\.html$/, "");
    if (signedInHere) {
      // A provider's page is another origin, and going through it drops this site's earlier entries.
      const before = previous(buy);
      if (!before) return null;
      if (before.searchParams.has("src")) return sourceOf(before);
    }
    const pricing = previous(buy.replace(/\/buy$/, "/pricing"));
    if (pricing) return sourceOf(pricing);
    if (signedInHere) return null;
    // Opened from a page of this site with no entry behind it (a new tab, or no Navigation API): that page's link
    // can't be read.
    return document.referrer.startsWith(here.origin + "/") && at === 0 ? null : "website";
  }

  // ---- words and language --------------------------------------------------

  let lang = "en";
  let words = {};
  const renderers = [];

  function pickLanguage() {
    const saved = storageGet(window.localStorage, LANG_KEY);
    if (LANGS.indexOf(saved) >= 0) return saved;
    return /^es\b/i.test(navigator.language || "") ? "es" : "en";
  }

  function t(key, params) {
    const text = typeof words[key] === "string" ? words[key] : "[[words: " + key + "]]";
    return text.replace(/\{(\w+)\}/g, (match, name) => (params && params[name] !== undefined ? String(params[name]) : match));
  }

  const loaded = {};

  async function readWords(which) {
    if (!loaded[which]) {
      try {
        // account.html's number for this script: a browser may hold an older word file, without this script's words.
        const response = await fetch(siteRoot() + "billing/words." + which + ".json?v=4", { credentials: "omit", cache: "no-cache" });
        if (!response.ok) return null;
        loaded[which] = await response.json();
      } catch (e) {
        return null;
      }
    }
    return loaded[which];
  }

  /** The words in `which`, else in the other language. With neither file, none. */
  async function loadWords(which) {
    for (const code of [which].concat(LANGS.filter((other) => other !== which))) {
      const found = await readWords(code);
      if (found) return { lang: code, words: found };
    }
    // The page as written in the HTML, which is English.
    return { lang: "en", words: {} };
  }

  const haveWords = () => Object.keys(words).length > 0;

  /** A word on an element. Without a word file, the HTML's own text stays. */
  function label(node, key) {
    if (haveWords()) node.textContent = t(key);
  }

  /** terms.html has the Spanish below the English. */
  const termsHref = () => siteRoot() + (lang === "es" ? "terms#es" : "terms");

  /** Writes the fixed text of the page and runs what each part drew itself. */
  function redraw() {
    all("[data-word]").forEach((node) => label(node, node.getAttribute("data-word")));
    all("[data-no-words]").forEach((node) => show(node, !haveWords()));
    all("[data-terms-link]").forEach((node) => node.setAttribute("href", termsHref()));
    const title = document.body.getAttribute("data-title-word");
    if (title && haveWords()) document.title = t(title) + " · Ownflow";
    renderers.forEach((render) => render());
  }

  let wanted = "";

  async function setLanguage(which) {
    wanted = which;
    const found = await loadWords(which);
    if (wanted !== which) return;
    lang = found.lang;
    words = found.words;
    document.documentElement.lang = lang;
    // /buy has one button, for the other language: nothing there is "pressed".
    if (page !== "buy") {
      all("[data-lang]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.getAttribute("data-lang") === lang));
      });
    }
    redraw();
  }

  function languageSwitch() {
    const box = one("[data-lang-switch]");
    if (!box) return;
    const names = { en: "English", es: "Español" };
    if (page === "buy") {
      const other = el("button", { type: "button", "data-action": "language", "data-cta-id": ctaId("lang_es") });
      box.appendChild(other);
      renderers.push(() => {
        const code = LANGS.find((which) => which !== lang);
        other.setAttribute("data-lang", code);
        other.setAttribute("lang", code);
        other.setAttribute("data-cta-id", ctaId("lang_" + code));
        other.textContent = names[code];
      });
      return;
    }
    LANGS.forEach((code) => {
      box.appendChild(
        el("button", { type: "button", "data-action": "language", "data-lang": code, lang: code, "data-cta-id": ctaId("lang_" + code), text: names[code] })
      );
    });
  }

  const locale = () => (lang === "es" ? "es-ES" : "en-GB");

  /** A calendar day ("2027-01-14") is shown as that day in every time zone. */
  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "";
    const options = { day: "numeric", month: "short", year: "numeric" };
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) options.timeZone = "UTC";
    return new Intl.DateTimeFormat(locale(), options).format(date);
  }

  /**
   * The server's refund_until while it is still ahead, else "". A calendar day
   * lasts to its end in Madrid; a timestamp, to its moment.
   */
  function openRefundDay(value) {
    if (!value) return "";
    const open = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value >= today() : Date.parse(value) > Date.now();
    return open ? value : "";
  }

  /**
   * The server's { amount, currency } in cents, or "" for anything else. With
   * "narrowSymbol", dollars read "$" and not "US$".
   */
  function formatPrice(price, currencyDisplay) {
    if (!price || !Number.isInteger(price.amount) || price.amount <= 0 || CURRENCIES.indexOf(price.currency) < 0) return "";
    const digits = price.amount % 100 ? 2 : 0;
    return new Intl.NumberFormat(locale(), {
      style: "currency", currency: price.currency.toUpperCase(), currencyDisplay: currencyDisplay || "symbol", minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(price.amount / 100);
  }

  /** The word key of a plan the server names, or "" for one this page doesn't know. */
  function planKey(planId) {
    const id = typeof planId === "string" ? planId.toLowerCase() : "";
    const known = Object.prototype.hasOwnProperty.call(PLAN_ALIASES, id) ? PLAN_ALIASES[id] : id;
    return Object.prototype.hasOwnProperty.call(PLAN_NAMES, known) ? PLAN_NAMES[known] : "";
  }

  function planName(planId) {
    return t(planKey(planId) || "plan_paid");
  }

  // ---- the page's message --------------------------------------------------

  let message = null;

  /** `build` returns strings and nodes, again after a change of language. */
  function say(build, tone) {
    message = build ? { build: build, tone: tone || "info" } : null;
    drawMessage();
  }

  function drawMessage() {
    const box = one("[data-billing-message]");
    if (!box) return;
    box.replaceChildren();
    if (!message) {
      box.hidden = true;
      return;
    }
    box.appendChild(el("p", {}, message.build()));
    box.setAttribute("data-tone", message.tone);
    box.hidden = false;
  }

  renderers.push(drawMessage);

  const MESSAGE_KEYS = {
    network: "err_network",
    unauthorized: "err_unauthorized",
    account_disabled: "err_account_disabled",
    subscription_exists: "err_subscription_exists",
    subscription_missing: "err_subscription_missing",
    billing_not_configured: "payments_closed",
    unavailable: "err_unavailable",
    sign_in_failed: "err_sign_in_failed",
    sign_in_unavailable: "err_sign_in_unavailable",
  };

  function sayKey(key, tone) {
    say(() => [t(key)], tone);
  }

  function sayError(error) {
    const code = error && error.code ? error.code : "";
    say(() => {
      const parts = [t(MESSAGE_KEYS[code] || "err_fallback")];
      if (code === "account_disabled") {
        // "Write to support" carries the address, as a link.
        const found = parts[0].match(/write to support|escribe a soporte/i);
        if (found) {
          const link = el("a", { href: "mailto:" + SUPPORT_EMAIL, "data-cta-id": ctaId("support_email"), text: found[0] });
          parts.splice(0, 1, parts[0].slice(0, found.index), link, parts[0].slice(found.index + found[0].length));
        }
      }
      if (code === "subscription_exists") {
        parts.push(" ", el("a", { href: accountHref(), "data-cta-id": ctaId("go_to_account"), text: t("go_to_account") }));
      } else if (code === "subscription_missing") {
        parts.push(" ", el("a", { href: pricingHref(), "data-cta-id": ctaId("error_see_plans"), text: t("see_plans") }));
      }
      return parts;
    }, "error");
  }

  function accountHref() {
    return siteRoot() + "account";
  }

  function pricingHref() {
    return siteRoot() + "pricing";
  }

  // ---- Supabase sign-in ----------------------------------------------------

  let clientPromise = null;

  function supabaseFetch(url, init) {
    // Abort the exchange itself, including the response body. A late reply
    // must not reach verifyOtp and save a session after the form unlocks.
    if (typeof url === "string" && new URL(url).pathname === "/auth/v1/verify") {
      return fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    }
    return fetch(url, init);
  }

  function loadClient() {
    if (clientPromise) return clientPromise;
    clientPromise = new Promise((resolve, reject) => {
      if (window.supabase && typeof window.supabase.createClient === "function") {
        resolve(window.supabase);
        return;
      }
      const script = document.createElement("script");
      script.src = config.supabase_js_src;
      script.integrity = config.supabase_js_integrity;
      script.crossOrigin = "anonymous";
      script.referrerPolicy = "no-referrer";
      script.onload = () => {
        if (window.supabase && typeof window.supabase.createClient === "function") resolve(window.supabase);
        else reject(new BillingError("sign_in_unavailable"));
      };
      script.onerror = () => reject(new BillingError("sign_in_unavailable"));
      document.head.appendChild(script);
    }).then((lib) =>
      lib.createClient(config.supabase_url, config.supabase_publishable_key, {
        global: { fetch: supabaseFetch },
        auth: {
          flowType: "pkce",
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    );
    clientPromise.catch(() => {
      clientPromise = null;
    });
    return clientPromise;
  }

  /** Finishes a sign-in that came back with ?code=…. Returns false when it failed. */
  async function finishSignIn() {
    if (!landing.code && !landing.error) return true;
    if (landing.error || !landing.code) return false;
    try {
      const client = await loadClient();
      const result = await client.auth.exchangeCodeForSession(landing.code);
      return !result.error;
    } catch (e) {
      return false;
    }
  }

  /** The signed-in session, or null. Loads supabase-js. */
  async function currentSession() {
    const client = await loadClient();
    const result = await client.auth.getSession();
    const session = result && result.data ? result.data.session : null;
    if (!session || !session.access_token) return null;
    return session;
  }

  function emailOf(session) {
    return (session && session.user && session.user.email) || "";
  }

  async function dropSession() {
    try {
      const client = await loadClient();
      await client.auth.signOut({ scope: "local" });
    } catch (e) {
      // The stored session goes below either way.
    }
    storageSet(window.localStorage, SESSION_KEY, null);
  }

  // ---- CAPTCHA -------------------------------------------------------------

  let turnstilePromise = null;

  function loadTurnstile() {
    if (turnstilePromise) return turnstilePromise;
    turnstilePromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = config.turnstile_src;
      script.referrerPolicy = "strict-origin";
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new BillingError("sign_in_unavailable")));
      script.onerror = () => reject(new BillingError("sign_in_unavailable"));
      document.head.appendChild(script);
    });
    turnstilePromise.catch(() => {
      turnstilePromise = null;
    });
    return turnstilePromise;
  }

  /**
   * One widget in `node`. `token()` resolves with the newest answer, or rejects
   * when none comes. An answer is good for one request and for a few minutes;
   * the widget renews it, so the newest one is kept.
   */
  function captchaIn(node) {
    let widget = null;
    let gone = false;
    let newest = "";
    let failed = null;
    let waiting = [];
    const settle = (answer) => {
      newest = answer;
      failed = null;
      waiting.splice(0).forEach((next) => next.resolve(answer));
    };
    const refuse = (error) => {
      failed = error;
      waiting.splice(0).forEach((next) => next.reject(error));
    };
    loadTurnstile().then((turnstile) => {
      if (gone) return;
      widget = turnstile.render(node, {
        sitekey: config.turnstile_site_key,
        action: "site_email",
        appearance: "interaction-only",
        language: lang,
        "response-field": false,
        callback: settle,
        "expired-callback": () => {
          newest = "";
        },
        "error-callback": () => {
          refuse(new BillingError("sign_in_unavailable"));
          return true;
        },
      });
    }).catch(refuse);
    return {
      token() {
        if (newest) return Promise.resolve(newest);
        if (failed) return Promise.reject(failed);
        const next = new Promise((resolve, reject) => waiting.push({ resolve: resolve, reject: reject }));
        return Promise.race([next, wait(REQUEST_TIMEOUT_MS).then(() => Promise.reject(new BillingError("sign_in_unavailable")))]);
      },
      remove() {
        gone = true;
        if (widget !== null) window.turnstile.remove(widget);
        widget = null;
      },
    };
  }

  /**
   * Every form supports Google. With providers_open enabled, /account also
   * offers Apple and GitHub. Entering an emailed code calls `onSession` after
   * verification. Providers and the email link return through ?code=.
   *
   * /account passes `drawn`, and then the block draws its own screens, title
   * and all: active() says whether it shows, creating() whether it is "Create
   * an account", and leaving() follows a press on a provider button.
   */
  function signInPanel(box, onSession, drawn) {
    const state = { step: "start", email: "", error: "", code: "", sentAt: 0, help: false };
    let captcha = null;
    // Where the check goes in the form now on screen; null when that form asks for no email.
    let captchaBox = null;
    let expiry = null;
    let pending = null;
    let verifier = null;
    let sent = null;

    const exchanging = () => !!pending?.exchanging;

    function lockCodeForm() {
      box.querySelectorAll("input, button").forEach((control) => { control.disabled = true; });
    }

    function clearAttempt() {
      clearTimeout(expiry);
      pending = null;
      verifier = null;
      sent = null;
      state.code = "";
    }

    // Only the digest leaves this page before verification. Resends use the same bytes.
    function hex(bytes) {
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    async function requestCode(client, email, options, attempt) {
      if (!verifier) verifier = crypto.getRandomValues(new Uint8Array(32));
      const challenge = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", verifier)));
      if (pending !== attempt) return;
      let reply;
      try {
        reply = await api("POST", "/sign-in-codes", {
          email, purpose: "sign_in", create_account: options.shouldCreateUser, challenge, captcha_token: options.captchaToken,
        }, true);
      } catch (error) {
        if (error.status !== 404 || error.code !== "sign_in_codes_off") throw error;
        if (pending !== attempt) return;
        const result = await client.auth.signInWithOtp({ email, options });
        if (result.error) throw result.error;
        return { length: config.code_length, ttl: config.code_ttl_ms };
      }
      if (typeof reply.code_id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(reply.code_id) ||
          ![6, 10].includes(reply.code_length) || !Number.isSafeInteger(reply.expires_in) ||
          reply.expires_in <= 0 || reply.expires_in * 1000 >= 2 ** 31) throw new BillingError("network");
      return { id: reply.code_id, length: reply.code_length, ttl: reply.expires_in * 1000 };
    }

    // The check starts with the first use of the email field, as in the apps, so a visitor who picks a provider first
    // is not checked. Not before the box is shown: a widget in a hidden box would wait for nobody.
    function startCheck() {
      if (captchaBox && !captcha) captcha = captchaIn(captchaBox);
    }

    const expired = () => state.step === "code" && Date.now() - state.sentAt >= sent.ttl;

    /** A lost connection or a broken server is no wrong address and no wrong code. */
    function errorKey(error, fallback) {
      if (error.code === "sign_in_unavailable") return "err_sign_in_unavailable";
      if (error.code === "captcha_failed") return "err_security_check";
      if (error.code === "otp_disabled" || error.code === "no_account") {
        return config.providers_open ? "err_no_account_providers" : "err_no_account";
      }
      if (error.code === "bad_request") return "err_email_invalid";
      if (error.code === "code_mail_paused") return "err_code_mail_paused";
      if (error.status === 429) return config.providers_open ? "err_too_many_emails_providers" : "err_too_many_emails";
      if (error.name === "AuthRetryableFetchError" || !error.status || error.status >= 500) return "err_network";
      return fallback;
    }

    async function oauth(button, provider) {
      if (isBusy(button)) return;
      setBusy(button, true);
      noteBuyPlan();
      if (drawn) drawn.leaving(provider);
      try {
        const client = await loadClient();
        const options = { redirectTo: returnUrl() };
        if (provider === "google") {
          options.scopes = "openid email profile";
          options.queryParams = { prompt: "select_account" };
        }
        const result = await client.auth.signInWithOAuth({ provider, options });
        if (result.error) throw new BillingError("sign_in_failed");
        // supabase-js navigates to the provider; nothing else runs on this page.
      } catch (e) {
        setBusy(button, false);
        sayError(e instanceof BillingError ? e : new BillingError("sign_in_failed"));
      }
    }

    /** The code on screen ran out: what was said about it before no longer counts. */
    function expireCode() {
      if (state.step !== "code" || exchanging()) return;
      state.error = "";
      draw();
    }

    function fail(key) {
      state.error = key;
      draw();
      const input = box.querySelector("input");
      if (input) input.focus();
    }

    async function sendCode(email, button) {
      if (pending || isBusy(button)) return;
      const again = state.step === "code";
      state.email = email;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        fail("err_email_invalid");
        return;
      }
      setBusy(button, true);
      button.textContent = t("sign_in_sending");
      noteBuyPlan();
      // "We sent a code to…" from the time before is not said over this try.
      if (again) say(null);
      const attempt = {};
      pending = attempt;
      try {
        const client = await loadClient();
        const options = { emailRedirectTo: returnUrl(), shouldCreateUser: page === "account" && config.code_sign_up_open };
        // Here too, after the wait: for a field never focused, and for a form drawn again while the library loaded.
        startCheck();
        if (pending !== attempt) return;
        if (captcha) {
          try {
            options.captchaToken = await captcha.token();
          } catch {
            throw new BillingError("captcha_failed");
          }
        }
        if (pending !== attempt) return;
        const delivery = await requestCode(client, email, options, attempt);
        if (pending !== attempt) return;
        sent = delivery;
        // The address it went to, whatever was typed into the field while the request was away.
        state.email = email;
        state.step = "code";
        state.error = "";
        state.code = "";
        state.sentAt = Date.now();
        if (drawn && config.providers_open) drawn.codeSent(state.sentAt, !sent.id);
        clearTimeout(expiry);
        // The page says so by itself when the code runs out while it is open.
        if (drawn || sent.id) expiry = setTimeout(expireCode, sent.ttl);
        draw();
        if (!drawn) box.querySelector("input").focus();
        // Not the field: that would open the keyboard over the screen the person has not read yet.
        else if (again) say(() => [t("sign_in_code_sent", { email: state.email })]);
        else focusOn(box.querySelector("h1"));
      } catch (e) {
        if (pending === attempt) fail(errorKey(e, "err_sign_in_failed"));
      } finally {
        if (pending === attempt) pending = null;
      }
    }

    // Match maximal groups first, so a longer number never supplies a prefix or suffix.
    function readCode(text, length) {
      // Convert Arabic-Indic, Eastern Arabic-Indic and full-width digits before counting.
      text = text.replace(/[٠-٩۰-۹０-９]/g, (digit) => String(digit.charCodeAt(0) % 16));
      // Strip a timestamp before grouping. Never strip a prefix of a longer number.
      text = text.replace(/\b(?:[0-3]\d\.[01]\d\.\d{4}|(?:[01]\d|2[0-3]):[0-5]\d)\b/g, "|");
      text = text.replace(/\b(?:order|pedido)\b[^\S\r\n]*[:#]?(?:[^\S\r\n]|[\d-])+(?=\r|\n|$)/gi, "|");
      const compact = text.replace(/[^\S\r\n]/g, "").replace(/-?[\r\n]+-?/g, "\n");
      let candidate = "";
      for (const [group] of compact.matchAll(/\d(?:[.:\n-]?\d)*/g)) {
        // A complete line stands alone. Join consecutive short lines only as a whole.
        let wrapped = "";
        for (const line of [...group.split("\n"), ""]) {
          // A dotted number or a phone prefix disqualifies its whole run.
          if (/[.:]/.test(line)) {
            wrapped = "";
            continue;
          }
          const digits = line.replace(/\D/g, "");
          if (digits && digits.length < length) {
            wrapped += digits;
            continue;
          }
          for (const code of [wrapped, digits]) {
            if (code.length !== length) continue;
            if (candidate) return "";
            candidate = code;
          }
          wrapped = "";
        }
      }
      return candidate;
    }

    // Keep one real input for selection, paste, AutoFill and screen readers.
    function codeField(input) {
      if (sent.length !== 6) return input;
      const row = el("div", { "data-code-boxes": "" });
      Object.assign(row.style, {
        position: "relative", width: "100%", maxWidth: "336px", containerType: "inline-size", overflow: "clip", borderRadius: "12px",
        display: "grid", gridTemplateColumns: "repeat(6, 1fr)", height: "54px",
      });
      for (let i = 0; i < 6; i++) {
        const cell = el("span", { "aria-hidden": "true" });
        Object.assign(cell.style, {
          margin: "0 3px", border: "1px solid currentColor", borderRadius: "12px",
          opacity: state.error ? "1" : "0.65", pointerEvents: "none",
        });
        row.appendChild(cell);
      }
      // Browsers include the last letter-spacing in the scroll width. Leave
      // room for it so typing the sixth digit never scrolls the first away.
      const offset = "calc((100cqw / 6 - 1ch) / 2)";
      Object.assign(input.style, {
        position: "absolute", inset: "0", width: "calc(100% + " + offset + " + 2px)", maxWidth: "none", height: "100%", margin: "0", border: "0",
        borderRadius: "10px", background: "transparent", font: "600 min(24px, 8cqw) monospace",
        textAlign: "left", padding: "0 0 0 " + offset, letterSpacing: "calc(100cqw / 6 - 1ch)",
      });
      input.style.outline = "none";
      input.addEventListener("focus", () => { row.style.outline = "2px solid currentColor"; });
      input.addEventListener("blur", () => { row.style.outline = ""; });
      row.appendChild(input);
      return row;
    }

    function bindCode(input, send) {
      let previousLength = input.value.length;
      function fill(code) {
        if (code) input.value = code;
        state.code = input.value;
        previousLength = input.value.length;
        if (code) send();
      }
      input.addEventListener("paste", (event) => {
        if (!event.clipboardData) return;
        const code = readCode(event.clipboardData.getData("text/plain"), sent.length);
        // An invalid or ambiguous paste must not replace the typed digits.
        event.preventDefault();
        if (code) fill(code);
      });
      input.addEventListener("input", (event) => {
        if (event.inputType === "insertFromPaste") {
          const code = readCode(event.data ?? "", sent.length);
          input.value = state.code;
          fill(code);
          return;
        }
        // A keyboard suggestion may replace even a nearly complete code.
        const replacement = event.inputType === "insertReplacementText";
        // Account also accepts a value-only fill. Billing cards wait for browser input
        // before submitting a programmatically populated field.
        const bulk = (event.data || "").length > 1 || input.value.length > previousLength + 1;
        if (replacement || (bulk && (drawn || event.inputType || event.isTrusted))) {
          const code = readCode(event.data || "", sent.length);
          fill(code || readCode(input.value, sent.length));
        } else {
          fill("");
        }
      });
    }

    async function verify(code, button) {
      if (pending || !sent || isBusy(button)) return;
      if (expired() && (drawn || sent.id)) return expireCode();
      const token = readCode(code, sent.length);
      if (!token) return fail("err_code_wrong");
      setBusy(button, true);
      const attempt = {};
      pending = attempt;
      try {
        const client = await loadClient();
        if (pending !== attempt) return;
        let credentials;
        if (sent.id) {
          const reply = await api("POST", "/sign-in-codes/verify", {
            email: state.email, code_id: sent.id, code: token, verifier: hex(verifier),
          }, true);
          if (pending !== attempt) return;
          if (typeof reply.token_hash !== "string" || !reply.token_hash) throw new BillingError("network");
          credentials = { token_hash: reply.token_hash, type: "email" };
        } else {
          credentials = { email: state.email, token, type: "email" };
        }
        // Supabase saves the session before verifyOtp returns. From here through
        // the session read, abandoning the attempt would hide a successful sign-in.
        attempt.exchanging = true;
        lockCodeForm();
        const result = await client.auth.verifyOtp(credentials);
        if (result.error) throw result.error;
        const session = await currentSession();
        if (!session) throw new BillingError("network");
        clearAttempt();
        state.step = "start";
        state.error = "";
        draw();
        say(null);
        onSession(session);
      } catch (e) {
        if (pending === attempt) {
          pending = null;
          fail(errorKey(e, "err_code_wrong"));
        }
      }
    }

    /** From the code back to the address, which stays filled in. */
    function back() {
      if (exchanging()) return;
      clearAttempt();
      state.step = "start";
      state.error = "";
      say(null);
      draw();
    }

    function googleButton(cls, key) {
      const button = el("button", { type: "button", class: cls, "data-action": "sign_in_google", "data-cta-id": ctaId("sign_in"), text: t(key) });
      button.prepend(el("img", { src: siteRoot() + "assets/pages/google-g.png", alt: "", width: "20", height: "20" }));
      button.addEventListener("click", () => oauth(button, "google"));
      return button;
    }

    function field(id, labelKey, attrs) {
      const input = el("input", Object.assign({ id: id, name: id }, attrs));
      if (state.error) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "signin-error");
      }
      return [el("label", { for: id, text: t(labelKey) }), input];
    }

    const errorLine = (key) => (key ? [el("p", { class: "field-error", id: "signin-error", role: "alert", text: t(key) })] : []);
    const checkBox = () => (config.turnstile_site_key ? el("div", { "data-captcha": "" }) : null);

    /** The address and the button that asks for its code. */
    function emailForm(labelKey, sendKey, sendClass, attrs) {
      const form = el("form", { class: "pay-form", novalidate: "" });
      const [label, input] = field("signin-email", labelKey, Object.assign({ type: "email", autocomplete: "email", value: state.email }, attrs));
      const send = el("button", { type: "submit", class: sendClass, "data-cta-id": ctaId("send_code"), text: t(sendKey) });
      const check = checkBox();
      [label, input].concat(errorLine(state.error), check || [], [el("p", {}, [send])]).forEach((node) => form.appendChild(node));
      captchaBox = check;
      input.addEventListener("focus", startCheck);
      input.addEventListener("input", () => { state.email = input.value; });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        sendCode(input.value.trim(), send);
      });
      return form;
    }

    // ---- /buy and /withdraw: inside their card ----------------------------

    function drawCard() {
      if (state.step === "start") {
        box.appendChild(el("p", {}, [googleButton("btn", "sign_in_google")]));
        box.appendChild(emailForm("sign_in_email_label", "sign_in_send_code", "btn btn-secondary"));
        return;
      }
      const form = el("form", { class: "pay-form", novalidate: "" });
      form.appendChild(el("p", { role: "status", text: t("sign_in_code_sent", { email: state.email }) }));
      const [label, input] = field("signin-code", "sign_in_code_label", { type: "text", inputmode: "numeric", autocomplete: "one-time-code" });
      const submit = el("button", { type: "submit", class: "btn", "data-cta-id": ctaId("verify_code"), text: t("sign_in_code_submit") });
      const other = el("button", { type: "button", class: "link-button", "data-cta-id": ctaId("other_email"), text: t("sign_in_other_email") });
      other.addEventListener("click", () => {
        back();
        box.querySelector("#signin-email")?.focus();
      });
      state.code = input.value;
      if (sent.id && expired()) {
        state.error = state.error || "code_expired";
        input.disabled = true;
        submit.hidden = true;
      } else bindCode(input, () => verify(input.value, submit));
      [label, codeField(input)].concat(errorLine(state.error), [el("p", { class: "pay-actions" }, [submit, other])]).forEach((node) => form.appendChild(node));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        verify(input.value, submit);
      });
      box.appendChild(form);
    }

    // ---- /account: its own screens ----------------------------------------

    function providers() {
      const full = config.providers_open;
      if (inAppBrowser()) return el("p", { class: "in-app", text: t(full ? "open_browser" : "in_app_browser") });
      const google = googleButton("provider", "continue_google");
      const row = el("div", { class: "providers" }, [google]);
      if (!full) return row;

      const apple = el("button", { type: "button", class: "provider apple", "data-action": "sign_in_apple", "data-cta-id": ctaId("sign_in") }, [
        el("img", { src: siteRoot() + "assets/pages/apple-continue-" + lang + ".svg", alt: t("continue_apple") }),
      ]);
      apple.addEventListener("click", () => oauth(apple, "apple"));
      if (/iPhone/i.test(navigator.userAgent)) row.prepend(apple);
      else row.appendChild(apple);
      const github = el("button", { type: "button", class: "provider github", "data-action": "sign_in_github", "data-cta-id": ctaId("sign_in") }, [
        el("img", { src: siteRoot() + "assets/pages/github.svg", alt: "", width: "20", height: "20" }),
        t("continue_github"),
      ]);
      github.addEventListener("click", () => oauth(github, "github"));
      row.appendChild(github);
      return row;
    }

    function drawStart() {
      const creating = drawn.creating();
      box.append(
        el("h1", { text: t(creating ? "sign_up_title" : "welcome_title") }),
        el("p", { class: "lead", text: t(creating ? "sign_up_lead" : "welcome_lead") })
      );
      box.appendChild(providers());
      if (!creating && config.providers_open) box.appendChild(el("p", { class: "relay", text: t("apple_relay") }));
      if (creating && !config.code_sign_up_open) {
        if (!config.providers_open) box.appendChild(noGoogle());
      } else {
        box.appendChild(el("p", { class: "or", text: t("or_divider") }));
        box.appendChild(emailForm("email_label", "send_code", "btn", { placeholder: t("email_placeholder") }));
      }
      box.appendChild(otherWay(creating));
    }

    /** For somebody with no Google account, who can't sign up here yet: the Mac needs no account. */
    function noGoogle() {
      const summary = el("summary", { "data-cta-id": ctaId("no_google") }, [el("span", { text: t("no_google") })]);
      summary.insertAdjacentHTML("beforeend", CHEVRON);
      const help = el("details", { class: "help" }, [
        summary,
        el("p", { text: t("no_google_help") }),
        el("a", { href: "download", "data-cta-id": ctaId("no_google_download"), text: MAC_ADDRESS }),
      ]);
      // Open or closed, it stays so through a redraw in the other language.
      help.open = state.help;
      help.addEventListener("toggle", () => { state.help = help.open; });
      return help;
    }

    /** One line under the form, to the other screen. */
    function otherWay(creating) {
      const link = el("a", {
        href: creating ? drawn.loginHref : "#sign-up",
        "data-way": creating ? "log_in" : "sign_up",
        "data-cta-id": ctaId(creating ? "form_log_in" : "form_sign_up"),
        text: t(creating ? "log_in_action" : "sign_up_action"),
      });
      return el("p", { class: "switch" }, [t(creating ? "have_account" : "new_here") + " ", link]);
    }

    function drawCode() {
      const over = expired();
      // What the last press ran into comes first: a new code that could not be sent says so.
      const problem = state.error || (over ? "code_expired" : "");
      const form = el("form", { class: "code-form", novalidate: "" });
      const input = el("input", {
        id: "signin-code", name: "signin-code", class: "code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", spellcheck: "false",
      });
      input.value = state.code;
      if (problem) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "signin-error");
      }
      const resend = el("button", { type: "button", class: over ? "btn" : "plain", "data-cta-id": ctaId("resend_code"), text: t("resend_code") });
      resend.addEventListener("click", () => {
        // The check for a resend starts with the press.
        startCheck();
        sendCode(state.email, resend);
      });
      const submit = el("button", { type: "submit", class: "btn", "data-cta-id": ctaId("verify_code"), text: t("code_continue") });
      const change = el("button", { type: "button", class: "plain soft", "data-cta-id": ctaId("other_email"), text: t("change_email") });
      change.addEventListener("click", () => {
        back();
        focusOn(box.querySelector("h1"));
      });
      const check = checkBox();
      captchaBox = check;
      const send = () => {
        // The clock can run out while the person is in their mail.
        if (expired()) expireCode();
        else verify(input.value, submit);
      };
      if (!over) bindCode(input, send);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (over) resend.click();
        else send();
      });
      [el("label", { for: "signin-code", class: "sr-only", text: t("sign_in_code_label") }), codeField(input)]
        .concat(errorLine(problem), check || [], over ? [resend] : [submit, resend], [change])
        .forEach((node) => form.appendChild(node));
      // The address has its own line, with the full stop of its sentence.
      const [before, after] = t("code_sentence").split("{address}");
      box.append(
        el("h1", { text: t("code_title") }),
        el("p", { class: "lead" }, [before, el("strong", { text: state.email + (after || "") })]),
        form
      );
    }

    function draw() {
      // /buy and /withdraw keep what was typed by reading the field; /account's fields report it as it is typed.
      const typed = drawn ? null : box.querySelector("input");
      if (typed && typed.id === "signin-email" && state.step === "start") state.email = typed.value;
      if (captcha) captcha.remove();
      captcha = null;
      captchaBox = null;
      box.replaceChildren();
      if (!drawn) drawCard();
      else if (drawn.active()) {
        if (state.step === "start") drawStart();
        else drawCode();
      }
      if (exchanging()) lockCodeForm();
    }

    // /account draws it as part of its own redraw.
    if (!drawn) renderers.push(draw);
    return {
      draw: draw,
      back: back,
      exchanging: exchanging,
      reset() {
        if (exchanging()) return;
        clearAttempt();
        state.step = "start";
        state.error = "";
        state.email = "";
        box.replaceChildren();
        draw();
      },
    };
  }

  // ---- the Mac link ---------------------------------------------------------

  /** Copies the Mac's address. Without a clipboard the address on the screen is marked, to copy by hand. */
  async function copyMacLink(address) {
    try {
      await navigator.clipboard.writeText(MAC_URL);
      return true;
    } catch (e) {
      const range = document.createRange();
      range.selectNodeContents(address);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      return false;
    }
  }

  // ---- billing routes ------------------------------------------------------

  function BillingError(code, status, message) {
    this.code = code;
    this.status = status || 0;
    this.message = message || code;
  }

  /** `anonymous`: no token and no sign-in library, for the open withdrawal form. */
  async function api(method, path, body, anonymous, extra, leaving) {
    const headers = Object.assign({}, extra);
    if (!anonymous) {
      const session = await currentSession();
      if (!session) throw new BillingError("unauthorized", 401);
      headers.authorization = "Bearer " + session.access_token;
    }
    if (body) headers["content-type"] = "application/json";
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
    let response;
    let data = null;
    try {
      if (leaving) leaving();
      response = await fetch(config.api_base + path, {
        method: method,
        headers: headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      });
      try {
        data = await response.json();
      } catch (e) {
        data = null;
      }
    } catch (e) {
      throw new BillingError("network");
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!response.ok) {
      const error = data && data.error ? data.error : {};
      const code = typeof error.code === "string" ? error.code : "http_" + response.status;
      throw new BillingError(code, response.status, typeof error.message === "string" ? error.message : "");
    }
    if (!data) throw new BillingError("fallback", response.status);
    return data;
  }

  /** A payment link from our API, if it leads to Stripe over https; else "". */
  function stripeUrl(value) {
    if (typeof value !== "string") return "";
    let url;
    try {
      url = new URL(value);
    } catch (e) {
      return "";
    }
    const domain = config.stripe_domain;
    const theirs = url.hostname === domain || url.hostname.endsWith("." + domain);
    return url.protocol === "https:" && theirs && !url.username && !url.password ? url.href : "";
  }

  function redirectUrl(out) {
    const url = stripeUrl(out && out.url);
    if (!url) throw new BillingError("fallback");
    return url;
  }

  /** A 401 means the stored session is no good: drop it so the page offers sign-in. */
  async function handleAuthError(error) {
    if (error && error.code === "unauthorized") {
      await dropSession();
      return true;
    }
    return false;
  }

  // ---- signed-in line ------------------------------------------------------

  function drawWho(session, signOut) {
    const box = one("[data-billing-who]");
    if (!box) return;
    box.replaceChildren();
    show(box, !!session);
    if (!session) return;
    const out = el("button", { type: "button", class: "link-button", "data-action": "sign_out", "data-cta-id": ctaId("sign_out"), text: t("sign_out") });
    out.addEventListener("click", signOut);
    // The links stand on their own line, with no dots that could end one.
    const links = el("span", { class: "who-links" });
    if (page !== "account") {
      links.appendChild(el("a", { href: accountHref(), "data-cta-id": ctaId("your_account"), text: t("your_account") }));
    }
    links.appendChild(out);
    box.appendChild(el("p", {}, [t("signed_in_as") + " ", el("strong", { text: emailOf(session) }), links]));
  }

  async function signOutAndReload() {
    await dropSession();
    window.location.reload();
  }

  /**
   * The session this page starts with: finishes a sign-in that came back, then
   * reads the stored one. Says why when it can't.
   */
  async function startingSession() {
    // A visitor with no stored sign-in and none coming back loads nothing.
    if (!landing.code && !landing.error && storageGet(window.localStorage, SESSION_KEY) === null) return null;
    if (!(await finishSignIn())) {
      sayKey("err_sign_in_failed", "error");
      return null;
    }
    try {
      return await currentSession();
    } catch (e) {
      sayError(e instanceof BillingError ? e : new BillingError("sign_in_unavailable"));
      return null;
    }
  }

  // ---- /account ------------------------------------------------------------

  // Signed out: "Welcome back", or "Create an account" at /account#sign-up, and the code. Signed in: the account
  // drawn for Free, and for Pro, Max and given plans what billing has: Manage billing (Stripe's portal: card,
  // invoices, cancel), a cancel that is coming, and withdrawing.
  //
  // admission is /auth/admit's answer, null while it is on its way:
  //   active    a member
  //   lost      no answer that a browser can read
  //   error     the server said it could not tell
  //   full, paused, disabled, refused   turned away
  // Only an admitted account is shown what Free includes, how to sign in on the Mac and what to buy. Billing and a
  // plan that was bought or given stay for everybody.
  const ADMISSION = {
    beta_full: "full",
    admission_paused: "paused",
    account_disabled: "disabled",
    beta_not_invited: "refused",
    email_not_confirmed: "refused",
    conflict: "refused",
  };
  const CLOSED_TITLES = { full: "signups_full", paused: "signups_paused" };

  function accountPage() {
    // The primary linked identity can differ from the method just used.
    const pendingKey = "ownflow_pending_provider";
    // Providers return in the same tab. The email button can open a different one.
    // Only the fixed paths below may be used, even if storage has been edited.
    const returnKey = "ownflow_billing_return";
    const emailKey = "ownflow_email_return";
    // An empty src tells buySource the original link is unknown. Replacing this
    // entry can otherwise make an unrelated pricing page look like the source.
    const destinations = new Map([["pro", "buy?src="], ["max", "buy?plan=max&src="], ["withdraw", "withdraw"]]);
    let choice = null;
    let emailRecord = null;
    let buyExpired = false;
    if (config.providers_open) {
      document.body.setAttribute("data-billing-return", "");
      buyExpired = storageGet(window.sessionStorage, BUY_EXPIRED_KEY) === landing.from && !!landing.from;
      storageSet(window.sessionStorage, BUY_EXPIRED_KEY, null);
      const provider = storageGet(window.sessionStorage, pendingKey);
      let from = landing.code || landing.error ? storageGet(window.sessionStorage, returnKey) : landing.from;
      storageSet(window.sessionStorage, returnKey, null);
      if ((landing.code || landing.error) && !from && !provider) {
        const record = storageGet(window.localStorage, emailKey);
        storageSet(window.localStorage, emailKey, null);
        const match = /^(\d+)\|([a-z]+)$/.exec(record || "");
        if (match) {
          const age = Date.now() - Number(match[1]);
          if (age >= 0 && age < config.code_ttl_ms) from = match[2];
        }
      }
      if (destinations.has(from)) choice = from;
    }
    const fromBuy = choice === "pro" || choice === "max";
    const methodKey = "ownflow_account_method";
    let method = "";
    function rememberMethod(session, provider) {
      if (!config.providers_open || !session) return;
      const user = session.user || {};
      const stamp = user.last_sign_in_at;
      if (provider && ["google", "apple", "github", "email"].includes(provider)) {
        method = provider;
        if (stamp) storageSet(window.sessionStorage, methodKey, stamp + "|" + method);
      } else {
        const saved = (storageGet(window.sessionStorage, methodKey) || "").split("|");
        if (stamp && saved[0] === stamp) method = saved[1];
      }
    }

    // session: null until it is known, false when signed out. failed: the code of a status that didn't come.
    // copied: "Download link copied." stands under the button.
    const state = { session: null, admission: null, status: null, failed: "", copied: false };
    const signedOutBox = one("[data-account-signed-out]");
    const signedInBox = one("[data-account-signed-in]");
    const planBox = one("[data-plan-box]");
    const withdrawalBox = one("[data-withdrawal-row]");
    // Not in a copy of the page from before this script, which a browser may still hold: hence the guards.
    const nextStep = one("[data-analytics-after]");
    const testflightBox = one("[data-testflight]");
    const copyButton = one("[data-copy-mac]");
    const copyNote = one("[data-mac-status]");
    const fill = (selector, text) => all(selector).forEach((node) => { node.textContent = text; });
    // "Create an account" at #sign-up, "Welcome back" at the bare address. Any other anchor, "Skip to content" among
    // them, leaves the screen as it is.
    let signingUp = window.location.hash === "#sign-up";
    const creating = () => signingUp;

    // The server has said so. A lost or failed answer is not a yes: the person may be one it would turn away.
    const member = () => state.admission === "active";
    const closed = () => state.admission === "full" || state.admission === "paused";
    const hasPlan = (status) => !!(status && (status.subscription || status.granted_plan_id || status.withdrawal));

    function line(text, cls) {
      return el("p", cls ? { class: cls, text: text } : { text: text });
    }

    function planTitle(name) {
      const title = el("p", { class: "plan-name", text: name });
      title.insertAdjacentHTML("afterbegin", RING_MARK);
      return title;
    }

    /** What Free includes, where a balance would be. */
    function included() {
      const rows = [["inc_dictation", "inc_unlimited"], ["inc_calls", "inc_unlimited"], ["inc_notes", "inc_notes_value"], ["inc_rewrites", "inc_rewrites_value"]];
      return el("dl", { class: "included" }, rows.map(([name, value]) => el("div", {}, [el("dt", { text: t(name) }), el("dd", { text: t(value) })])));
    }

    function manageButton(secondary) {
      const button = el("button", {
        type: "button",
        class: secondary ? "btn o" : "btn",
        "data-action": "portal",
        "data-cta-id": "account-manage_billing",
        text: t("manage_billing"),
      });
      button.addEventListener("click", () => openPortal(button));
      return button;
    }

    function drawPlan() {
      planBox.replaceChildren();
      if (state.failed) {
        planBox.appendChild(line(t("account_load_failed"), "plan-alert"));
        return;
      }
      const status = state.status;
      if (!status) {
        planBox.appendChild(line(t("account_loading"), "fine"));
        return;
      }
      const sub = status.subscription;
      const actions = el("div", { class: "plan-actions" });

      // Max is offered to this account: the switch is on, and the server answered about Max.
      const maxHere = maxOpen() && Array.isArray(status.max_prices);

      const given = sub ? "" : status.granted_plan_id;
      // A given plan is named as it is, with nothing to buy, whether or not Max is offered.
      if (given) {
        planBox.appendChild(planTitle(planName(given)));
        if (planKey(given) === "plan_pro") planBox.appendChild(line(t("account_given_pro")));
        planBox.appendChild(el("p", {}, [el("a", { href: "pricing", "data-cta-id": ctaId("see_plans"), text: t("see_what_plans_have") })]));
        return;
      }

      if (!sub) {
        // Without admission there is no Free to show and nothing to buy, only billing.
        if (member()) {
          planBox.appendChild(planTitle(t("plan_free")));
          planBox.appendChild(included());
          if (config.sales_open) {
            actions.appendChild(el("a", { class: "btn o", href: fromBuy ? destinations.get("pro") : "buy", "data-cta-id": ctaId("get_pro"), text: t("get_pro") }));
            if (maxHere && status.max_prices.some((p) => formatPrice(p))) {
              actions.appendChild(el("a", { class: "btn o", href: fromBuy ? destinations.get("max") : "buy?plan=max", "data-cta-id": ctaId("get_max"), text: t("get_max") }));
            }
          } else {
            planBox.appendChild(line(t("payments_closed"), "plan-closed"));
          }
        }
        actions.appendChild(manageButton(true));
        planBox.appendChild(actions);
        if (member()) {
          planBox.appendChild(
            el("p", { class: "fine" }, [
              t("pro_includes") + " ",
              el("a", { href: "pricing", "data-cta-id": ctaId("see_plans"), text: t("see_plans") }),
            ])
          );
        }
        planBox.appendChild(line(t("account_past_invoices"), "fine"));
        if (status.stale) planBox.appendChild(line(t("account_stale"), "fine"));
        return;
      }

      const name = planName(sub.plan_id);
      const price = formatPrice(status.price);
      const priceText = price ? t("price_month", { price: price }) + ". " : "";
      const periodEnd = formatDate(sub.current_period_end);
      const trialEnd = formatDate(sub.trial_end);
      planBox.appendChild(planTitle(name));

      if (sub.status === "trialing") {
        planBox.appendChild(
          line(
            sub.cancel_at_period_end
              ? t("account_trial_cancelled", { plan: name, date: trialEnd })
              : priceText + t("account_first_payment", { date: trialEnd })
          )
        );
      } else if (sub.status === "active") {
        planBox.appendChild(
          line(
            sub.cancel_at_period_end
              ? t("account_cancelled", { plan: name, date: periodEnd })
              : priceText + t("account_renews", { date: periodEnd })
          )
        );
      } else if (sub.status === "past_due" || sub.status === "unpaid") {
        planBox.appendChild(line(t("account_payment_failed"), "plan-alert"));
      } else if (sub.status === "incomplete") {
        planBox.appendChild(line(t("account_confirm_needed"), "plan-alert"));
        planBox.appendChild(line(t("still_checking")));
      } else if (sub.status === "paused") {
        planBox.appendChild(line(t("account_paused")));
      }

      if (maxHere && planKey(sub.plan_id) === "plan_pro" && (sub.status === "active" || sub.status === "trialing")) {
        const move = line(t("account_move_to_max"));
        const [before, after] = move.textContent.split(SUPPORT_EMAIL);
        if (after !== undefined) {
          move.replaceChildren(before, el("a", { href: "mailto:" + SUPPORT_EMAIL, "data-cta-id": ctaId("move_to_max"), text: SUPPORT_EMAIL }), after);
        }
        planBox.appendChild(move);
      }

      // With sales closed, no page leads to a payment, an open invoice included.
      const invoice = config.sales_open ? stripeUrl(sub.pending_payment_url) : "";
      if (invoice) {
        planBox.appendChild(line(t("account_open_invoice")));
        actions.appendChild(
          el("a", { class: "btn o", href: invoice, rel: "noopener", "data-cta-id": ctaId("pay_invoice"), "data-cta-private": "", text: t("account_pay_invoice") })
        );
      }

      actions.appendChild(manageButton(false));
      planBox.appendChild(actions);
      planBox.appendChild(line(t("account_link_line"), "fine"));
      if (!config.sales_open) planBox.appendChild(line(t("payments_closed"), "plan-closed"));
      if (status.stale) planBox.appendChild(line(t("account_stale"), "fine"));
    }

    // Three states from the server: possible until a date, asked for, sent
    // back. Without them the row keeps its button, so that withdrawing is
    // never hidden; the server decides whether it is in time.
    function drawWithdrawal() {
      withdrawalBox.replaceChildren();
      const status = state.status || {};
      const withdrawal = status.withdrawal || null;
      const until = status.subscription ? formatDate(openRefundDay(status.refund_until)) : "";
      const link = el("a", { class: "btn o", href: "withdraw", "data-cta-id": ctaId("withdraw"), text: t("withdraw_here") });
      // Asked for or sent back comes first: the server may still send the date.
      if (withdrawal && withdrawal.state === "requested") {
        withdrawalBox.appendChild(line(t("account_withdrawal_requested", { date: formatDate(withdrawal.received_at) })));
        if (withdrawal.refund_by) {
          const date = formatDate(withdrawal.refund_by);
          // A day that has passed is no promise: the money is still owed. A newer
          // server says the sum; an older one leaves a passed day out.
          withdrawalBox.appendChild(
            line(openRefundDay(withdrawal.refund_by)
              ? t("account_withdrawal_refund_by", { date: date })
              : t("withdraw_stuck_refund", { amount: formatPrice(withdrawal.amount) || t("first_payment"), date: date }))
          );
        }
        return;
      }
      if (withdrawal && withdrawal.state === "returned") {
        withdrawalBox.appendChild(line(t("account_withdrawal_returned")));
        return;
      }
      if (until) withdrawalBox.appendChild(line(t("account_withdrawal_until", { date: until })));
      withdrawalBox.appendChild(el("p", {}, [link]));
    }

    /** The Mac to install on, and how to sign in there. */
    function drawMac(declined) {
      // Nobody is sent to a Mac with a sign-in the server turned down.
      const offered = state.admission !== "disabled" && state.admission !== "refused" && state.failed !== "account_disabled";
      show(one("[data-mac]"), offered);
      show(nextStep, offered);
      const user = state.session.user || {};
      const meta = user.app_metadata || {};
      const linked = [meta.provider].concat(meta.providers || []);
      const named = { email: emailOf(state.session) };
      let provider = config.providers_open ? method || meta.provider : linked.includes("google") ? "google" : "email";
      // A person who used a code on the site may still need a provider on the Mac.
      if (config.providers_open && !config.code_sign_up_open && provider === "email") {
        provider = linked.find((name) => ["google", "apple", "github"].includes(name)) || "email";
      }
      const [how, inApp] = provider === "apple" ? [t("mac_sign_in_apple"), t("mac_in_app_apple")]
        : provider === "github" ? [t("mac_sign_in_github"), t("mac_in_app_github")]
        : provider === "google" ? [t("mac_sign_in_google"), t("mac_in_app_google")]
        : [t("mac_sign_in_email", named), t("mac_in_app_email", named)];
      fill("[data-mac-how]", how);
      fill("[data-mac-in-app]", inApp);
      all("[data-mac-how], [data-mac-in-app]").forEach((node) => show(node, !declined && member()));
      drawTestflight();
      if (copyNote) copyNote.textContent = state.copied ? t("link_copied") : "";
    }

    /** The iPhone app first, for a member on an iPhone that can run it, while its switch is on. */
    function drawTestflight() {
      const open = config.testflight_open && !!config.testflight_url && member() && iphoneRunsTheApp();
      // It is then the page's one white button.
      if (copyButton) copyButton.classList.toggle("o", open);
      if (!testflightBox) return;
      testflightBox.replaceChildren();
      show(testflightBox, open);
      if (!open) return;
      testflightBox.append(
        el("a", { class: "btn", href: config.testflight_url, rel: "noopener", "data-cta-id": ctaId("testflight"), text: t("testflight_try") }),
        el("p", { class: "under", text: t("testflight_where") })
      );
    }

    function drawHeader() {
      show(one('[data-way="log_out"]'), !!state.session);
    }

    function draw() {
      // A signed-in person waits until there is an account to show, or the word that there is none.
      const waiting = !!state.session && (state.admission === null || (closed() && !state.status && !state.failed));
      show(signedOutBox, state.session === false);
      show(signedInBox, !!state.session);
      // While there is nothing to show, main is busy, and billing/account.css turns the loading ring in it.
      if (state.session === null || waiting) one("main").setAttribute("aria-busy", "true");
      else one("main").removeAttribute("aria-busy");
      // The same wait in words, for a screen reader. They stand outside main.
      show(one("[data-account-loading]"), waiting);
      // The sign-in stands in the middle of the free height, "Your account" starts at its top.
      one("main").classList.toggle("long", !!state.session && !waiting);
      panel.draw();
      drawHeader();
      if (!state.session) {
        // Nothing of an account stays in the page, hidden or not.
        fill("[data-account-lead], [data-mac-how], [data-mac-in-app], [data-mac-status]", "");
        if (testflightBox) testflightBox.replaceChildren();
        planBox.replaceChildren();
        withdrawalBox.replaceChildren();
        return;
      }
      show(one("[data-account-body]"), !waiting);
      if (waiting) return;
      // Sign-ups closed to an account with nothing bought, or with no word on what it bought: the sentence, and the
      // Mac, which needs no account.
      const declined = closed() && (state.status ? !hasPlan(state.status) : !!state.failed);
      one("[data-account-heading]").textContent = t(declined ? CLOSED_TITLES[state.admission] : "account_title");
      one("[data-account-lead]").textContent = declined ? t("mac_without_account") : emailOf(state.session);
      drawMac(declined);
      drawPlan();
      // "Manage billing opens Stripe…" is about the button, so it comes and goes with it.
      show(one("[data-portal-line]"), !!planBox.querySelector('[data-action="portal"]'));
      drawWithdrawal();
    }

    function signedOut() {
      state.session = false;
      state.admission = null;
      state.status = null;
      state.failed = "";
      state.copied = false;
      draw();
    }

    async function admit() {
      try {
        await api("POST", "/auth/admit", {});
        return "active";
      } catch (e) {
        if (e.code === "unauthorized") return "expired";
        if (Object.prototype.hasOwnProperty.call(ADMISSION, e.code)) return ADMISSION[e.code];
        return e.code === "network" ? "lost" : "error";
      }
    }

    /** What the page has to say about an admission that didn't go through. */
    function sayAdmission() {
      if (state.admission === "disabled") sayError(new BillingError("account_disabled"));
      else if (state.admission === "lost") sayKey("err_network", "error");
      else if (state.admission === "error") sayKey("err_fallback", "error");
      else if (state.admission === "refused") {
        say(() => [t("err_fallback") + " ", el("a", { href: "mailto:" + SUPPORT_EMAIL, "data-cta-id": ctaId("support_email"), text: SUPPORT_EMAIL })], "error");
      } else if (closed() && hasPlan(state.status)) {
        const key = CLOSED_TITLES[state.admission];
        say(() => [t(key) + " " + t("mac_without_account")]);
      }
    }

    async function expire() {
      await dropSession();
      signedOut();
      sayKey("err_unauthorized", "error");
    }

    async function refresh() {
      state.failed = "";
      try {
        state.status = await api("GET", "/billing/status", null, false, PLANS_HEADERS);
        sayAdmission();
      } catch (e) {
        if (await handleAuthError(e)) {
          signedOut();
          sayKey("err_unauthorized", "error");
          return;
        }
        state.failed = e.code || "fallback";
        sayError(e);
        // A refusal is not lost behind "we couldn't reach Ownflow".
        if (state.admission === "refused" || state.admission === "disabled") sayAdmission();
      }
      draw();
    }

    async function openPortal(button) {
      if (isBusy(button)) return;
      setBusy(button, true);
      sayKey("opening_billing");
      try {
        window.location.assign(redirectUrl(await api("POST", "/billing/portal")));
      } catch (e) {
        setBusy(button, false);
        if (await handleAuthError(e)) {
          signedOut();
          sayKey("err_unauthorized", "error");
          return;
        }
        sayError(e);
      }
    }

    async function signedIn(session, fresh) {
      // Back to an old sign-in screen with a stored session must not restart checkout.
      if (session && fresh && choice) {
        window.location.replace(destinations.get(choice));
        return;
      }
      state.session = session;
      state.admission = null;
      state.status = null;
      draw();
      const admission = await admit();
      if (admission === "expired") {
        await expire();
        return;
      }
      state.admission = admission;
      sayAdmission();
      draw();
      await refresh();
    }

    // A typed code signs in without a new page, so the heading takes the focus, as after a load.
    async function signedInByCode(session) {
      if (emailRecord && storageGet(window.localStorage, emailKey) === emailRecord) {
        storageSet(window.localStorage, emailKey, null);
      }
      rememberMethod(session, "email");
      await signedIn(session, true);
      focusOn(one("[data-account-heading]"));
    }

    const panel = signInPanel(one("[data-signin]"), signedInByCode, {
      active: () => state.session === false,
      creating: creating,
      loginHref: choice ? "#" : "account",
      codeSent: (sentAt, hasLink) => {
        storageSet(window.sessionStorage, pendingKey, null);
        storageSet(window.sessionStorage, returnKey, null);
        emailRecord = hasLink ? sentAt + "|" + (choice || "none") : null;
        storageSet(window.localStorage, emailKey, emailRecord);
      },
      leaving: (provider) => {
        storageSet(window.sessionStorage, SIGN_UP_KEY, creating() ? "1" : null);
        if (config.providers_open) {
          storageSet(window.sessionStorage, pendingKey, provider);
          storageSet(window.sessionStorage, returnKey, choice);
        }
      },
    });
    renderers.push(draw);

    one('[data-way="log_out"]').addEventListener("click", signOutAndReload);
    if (copyButton) {
      copyButton.addEventListener("click", async () => {
        // Emptied first, so that a second press is announced again.
        state.copied = false;
        if (copyNote) copyNote.textContent = "";
        state.copied = await copyMacLink(one("[data-mac-address]"));
        if (state.copied && copyNote) copyNote.textContent = t("link_copied");
      });
    }
    // "Sign up" and back again, without loading the page anew.
    window.addEventListener("hashchange", () => {
      const hash = window.location.hash;
      const next = hash === "#sign-up" || (hash !== "" && signingUp);
      if (next === signingUp) return;
      if (panel.exchanging()) {
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + (signingUp ? "#sign-up" : ""));
        return;
      }
      signingUp = next;
      if (state.session !== false) return;
      say(null);
      panel.back();
      drawHeader();
      focusOn(one("[data-signin] h1"));
    });
    // The footer's language menu names the language in use.
    renderers.push(() => {
      one("[data-lang-current]").textContent = lang.toUpperCase();
    });

    return async function boot() {
      // billing/account.css then gives the Mac's address in place of the download, whatever the window's width.
      if (handheld()) document.body.setAttribute("data-handheld", "");
      const back = landing.code || landing.error;
      const session = await startingSession();
      if (!session) {
        if (back && choice) {
          window.history.replaceState(window.history.state, "", window.location.pathname + "?from=" + choice + window.location.hash);
        }
        if (back && storageGet(window.sessionStorage, SIGN_UP_KEY)) {
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + "#sign-up");
          signingUp = true;
        }
        signedOut();
        if (buyExpired && !back) sayKey("err_unauthorized", "error");
      }
      storageSet(window.sessionStorage, SIGN_UP_KEY, null);
      if (config.providers_open) {
        rememberMethod(session, landing.code && storageGet(window.sessionStorage, pendingKey));
        storageSet(window.sessionStorage, pendingKey, null);
      }
      // Back with an existing session ends the return trip, including across log-out.
      if (session && !back && choice) {
        choice = null;
        const url = new URL(window.location.href);
        url.searchParams.delete("from");
        window.history.replaceState(window.history.state, "", url.href);
      }
      if (session) await signedIn(session, !!landing.code);
    };
  }

  // ---- /billing/done -------------------------------------------------------

  function donePage() {
    const state = { view: "waiting", sub: null, price: null };
    let session = null;

    function draw() {
      const title = one("[data-done-title]");
      const detail = one("[data-done-detail]");
      const sub = state.sub;
      let heading = t("done_confirming");
      let parts = [t("done_waiting")];
      if (state.view === "on") {
        const price = formatPrice(state.price);
        heading = t("done_on", { plan: planName(sub.plan_id) });
        // An active plan gets no line: done_received says the contract was
        // emailed, and /billing/status says neither that nor that the first
        // invoice is paid.
        parts = sub.status === "trialing"
          ? [(price ? t("price_month", { price: price }) + ". " : "") + t("done_first_payment", { date: formatDate(sub.trial_end) })]
          : [];
      } else if (state.view === "confirm") {
        heading = t("done_confirm_title");
        parts = [
          t("done_confirm_text") + " ",
          el("a", { href: stripeUrl(sub.pending_payment_url), rel: "noopener", "data-cta-id": ctaId("confirm_payment"), "data-cta-private": "", text: t("done_confirm_link") }),
          ". " + t("still_checking"),
        ];
      } else if (state.view === "still") {
        heading = t("done_still_title");
        parts = [t("still_checking")];
      } else if (state.view === "sign_in") {
        heading = t("done_thanks");
        parts = [
          t("done_sign_in") + " ",
          el("a", { href: "../account", "data-cta-id": ctaId("sign_in"), text: t("your_account") }),
        ];
      } else if (state.view === "stopped") {
        parts = [];
      } else if (state.view === "off") {
        heading = t("done_off_title");
        parts = [];
      }
      title.textContent = heading;
      detail.replaceChildren(...parts.map((p) => (typeof p === "string" ? document.createTextNode(p) : p)));
      drawWho(session, signOutAndReload);
      const email = emailOf(session);
      one("[data-done-email]").textContent = email;
      show(one("[data-done-email-line]"), !!email);
    }

    function set(view, sub, price) {
      state.view = view;
      state.sub = sub || null;
      state.price = price || null;
      draw();
    }

    function confirmed(status) {
      const sub = status.subscription;
      set("on", sub, status.price);
      const key = [sub.plan_id, sub.currency, sub.status].join("-");
      if (storageGet(window.sessionStorage, DONE_SENT_KEY) !== key) {
        if (track("checkout_done", { plan_id: sub.plan_id, currency: sub.currency, status: sub.status })) {
          storageSet(window.sessionStorage, DONE_SENT_KEY, key);
        }
      }
    }

    const releaseOpenApp = () => document.documentElement.removeAttribute("data-app-held");

    async function poll() {
      const start = Date.now();
      for (;;) {
        let status = null;
        try {
          // The first time, billing/hold.js starts counting its few seconds here.
          status = await api("GET", "/billing/status", null, false, PLANS_HEADERS, window.ownflowStatusAsked);
        } catch (e) {
          if (await handleAuthError(e)) {
            releaseOpenApp();
            session = null;
            set("sign_in");
            return;
          }
          if (e.code !== "network" && e.code !== "unavailable") {
            set(e.code === "account_disabled" ? "off" : "stopped");
            releaseOpenApp();
            sayError(e);
            return;
          }
        }
        // Any answer, or none that can come: "Open Ownflow" is there from here on (billing/hold.js).
        releaseOpenApp();
        const sub = status && status.subscription;
        if (sub && (sub.status === "trialing" || sub.status === "active")) {
          confirmed(status);
          return;
        }
        if (sub && sub.status === "incomplete" && sub.pending_payment_url) {
          set(config.sales_open && stripeUrl(sub.pending_payment_url) ? "confirm" : "still", sub);
          return;
        }
        if (Date.now() - start >= CONFIRM_WAIT_MS) {
          set("still");
          return;
        }
        await wait(CONFIRM_POLL_MS);
      }
    }

    renderers.push(draw);

    return async function boot() {
      show(one("[data-done-closed]"), !config.sales_open);
      session = await startingSession();
      if (!session) {
        releaseOpenApp();
        set("sign_in");
        return;
      }
      draw();
      await poll();
    };
  }

  // ---- /buy ----------------------------------------------------------------

  function guessCurrency() {
    const asked = (landing.currency || "").toLowerCase();
    if (CURRENCIES.indexOf(asked) >= 0) return asked;
    const saved = storageGet(window.localStorage, CURRENCY_KEY);
    if (CURRENCIES.indexOf(saved) >= 0) return saved;
    // No location lookup: the browser's time zone says US or not. Stripe
    // charges tax by the billing address whichever currency is picked.
    let zone = "";
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {
      zone = "";
    }
    const us =
      /^America\/(New_York|Detroit|Chicago|Denver|Phoenix|Boise|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$/.test(
        zone
      ) || zone === "Pacific/Honolulu";
    return us ? "usd" : "eur";
  }

  /**
   * What the page may sell: the price in the visitor's currency, from the
   * status answer, and the version of the terms in force, from /billing/terms.
   * Null when either is missing, and then nothing is sold.
   */
  function offerOf(status, accepted) {
    // Max has a list of its own, in euros only, and none while the server doesn't sell it to this account.
    const list = maxAsked ? status.max_prices : status.prices;
    const prices = Array.isArray(list) ? list.filter((p) => formatPrice(p) && (!maxAsked || p.currency === "eur")) : [];
    const currency = guessCurrency();
    const price = prices.find((p) => p.currency === currency) || prices[0] || null;
    const terms = typeof accepted.terms_version === "string" ? accepted.terms_version : "";
    return price && terms ? { price: price, terms_version: terms } : null;
  }

  function buyPage() {
    // view: loading, closed, signed_out, ready, held, checking, failed
    // held: the sentence for an account that has a plan already.
    const state = { view: "loading", session: null, offer: null, held: "buy_already_pro" };
    const plan = maxAsked ? "max" : "pro";
    const boxKey = maxAsked ? "buy_box_max" : "buy_box";
    if (maxAsked) {
      // The same page for Max: its title, its mark and its sentences.
      const relabel = (from, to) => all('[data-word="' + from + '"]').forEach((node) => node.setAttribute("data-word", to));
      relabel("buy_title", "buy_title_max");
      relabel("buy_get", "buy_get_max");
      relabel("buy_signed_out_lead", "buy_signed_out_lead_max");
      relabel("buy_closed", "buy_max_closed");
      one(".mark").classList.toggle("full", true);
      one("h1").textContent = document.title = "Ownflow Max";
    }
    const box = one("[data-buy-box]");
    const boxError = one("[data-buy-box-error]");
    const go = one("[data-buy-continue]");
    const form = one("[data-buy-form]");
    let panel = null;
    // One checkout at a time: a second press while the first runs does nothing.
    let opening = false;

    /** A sentence of the word files with one link where it says {link}. */
    function sentence(node, key, linkText, slot, attrs) {
      const parts = t(key).split("{link}");
      node.replaceChildren(parts[0], el("a", Object.assign({ "data-cta-id": ctaId(slot), text: linkText }, attrs)), parts.slice(1).join(""));
    }

    // The sentence with the link starts its own line: the link's taller touch area then covers no words that tick the box.
    function ownLine(node) {
      const before = node.firstChild;
      const at = before.data.lastIndexOf(". ");
      if (at < 0) return;
      const end = el("span", { class: "agree-end" });
      end.append(before.splitText(at + 2), ...[...node.childNodes].slice(2));
      node.append(end);
    }

    // Without the conditions, the box's text and its link's, nothing is sold.
    const hasConditions = () => ["buy_conditions", boxKey, "buy_box_terms"].every((key) => typeof words[key] === "string");

    function draw() {
      const shown = hasConditions() ? state.view : "closed";
      ["loading", "closed", "signed_out", "ready", "held", "checking", "failed"].forEach((view) => {
        all('[data-buy-view="' + view + '"]').forEach((node) => show(node, shown === view));
      });
      if (shown === "held") one('[data-buy-view="held"]').textContent = t(state.held);
      one("[data-buy-account]").textContent = t("buy_for_account", { email: emailOf(state.session) });
      one("[data-buy-price]").textContent = state.offer ? formatPrice(state.offer.price, "narrowSymbol") : "";
      // Signed out there is no status to read a price from, so the page holds the pricing page's, in cents.
      const list = one("[data-buy-list-price]");
      list.textContent = formatPrice({ amount: Number(list.getAttribute("data-" + plan)), currency: "eur" });
      one("[data-buy-tax]").textContent = state.offer ? t(state.offer.price.currency === "usd" ? "tax_usd" : "tax_eur") : "";
      all("[data-buy-conditions]").forEach((node) => {
        sentence(node, "buy_conditions", t("buy_withdraw_link"), "withdraw", { href: "withdraw" });
      });
      sentence(one("[data-buy-agree]"), boxKey, t("buy_box_terms"), "terms", { href: termsHref(), target: "_blank", rel: "noopener" });
      ownLine(one("[data-buy-agree]"));
      syncBox();
    }

    function boxMissing(missing) {
      show(boxError, missing);
      if (missing) {
        box.setAttribute("aria-invalid", "true");
        box.setAttribute("aria-describedby", boxError.id);
      } else {
        box.removeAttribute("aria-invalid");
        box.removeAttribute("aria-describedby");
      }
    }

    // The button is always active: without the tick it says so (checkout).
    function syncBox() {
      if (!opening) setBusy(go, false);
      if (box.checked) boxMissing(false);
    }

    function view(name, expired = false) {
      if (name === "signed_out" && config.providers_open) {
        const plan = maxAsked ? "max" : "pro";
        storageSet(window.sessionStorage, BUY_EXPIRED_KEY, expired ? plan : null);
        window.location.replace("account?from=" + plan);
        return;
      }
      state.view = name;
      draw();
    }

    async function loadOffer() {
      view("loading");
      let status;
      let terms = {};
      try {
        status = await api("GET", "/billing/status", null, false, PLANS_HEADERS);
        if (!status.subscription && !status.granted_plan_id) terms = await api("GET", "/billing/terms");
      } catch (e) {
        if (await handleAuthError(e)) {
          state.session = null;
          view("signed_out", true);
          sayKey("err_unauthorized", "error");
          return;
        }
        view("failed");
        sayError(e);
        return;
      }
      const sub = status.subscription;
      if (sub) {
        const onMax = planKey(sub.plan_id) === "plan_max";
        // A Pro account asking for Max is told how to move, also while its payment has failed.
        const move = maxAsked && !onMax && sub.status === "past_due";
        // /account explains a failed payment and a pause, and has the way on.
        if (!move && ["past_due", "unpaid", "paused"].indexOf(sub.status) >= 0) {
          window.location.replace("account");
          return;
        }
        state.held = onMax ? "buy_already_max" : maxAsked ? "buy_move_to_max" : "buy_already_pro";
        view(sub.status === "incomplete" ? "checking" : "held");
        return;
      }
      // Pro given rather than bought (the owner's or a beta grant): a purchase would buy nothing, whatever
      // prices came with the answer.
      if (status.granted_plan_id) {
        state.held = planKey(status.granted_plan_id) === "plan_max" ? "buy_already_max" : maxAsked ? "account_given_pro" : "buy_already_pro";
        view("held");
        return;
      }
      state.offer = offerOf(status, terms);
      // Sent only to a server that says it takes it.
      state.takesSource = status.takes_purchase_source === true;
      view(state.offer ? "ready" : "closed");
    }

    async function signedIn(session) {
      state.session = session;
      if (!session) {
        view("signed_out");
        return;
      }
      await loadOffer();
    }

    async function otherAccount() {
      await dropSession();
      state.session = null;
      state.offer = null;
      box.checked = false;
      boxMissing(false);
      say(null);
      if (panel) panel.reset();
      view("signed_out");
      focusOn(one("[data-buy-signed-out-lead]"));
    }

    async function checkout() {
      if (opening || !state.offer || state.view !== "ready" || !hasConditions()) return;
      if (!box.checked) {
        boxMissing(true);
        box.focus();
        return;
      }
      opening = true;
      setBusy(go, true);
      sayKey("buy_opening");
      const currency = state.offer.price.currency;
      try {
        let source = null;
        try {
          if (state.takesSource) source = buySource();
        } catch (e) {
          // A source never stops a purchase.
        }
        const out = await api("POST", "/billing/checkout", {
          plan_id: plan,
          currency: currency,
          consent: { terms_version: state.offer.terms_version, starts_now: true, language: lang },
          ...(source ? { purchase_source: source } : {}),
        });
        const url = redirectUrl(out);
        if (track("checkout_started", { plan_id: plan, currency: currency, trial_days: out.trial_days })) await wait(250);
        window.location.assign(url);
      } catch (e) {
        opening = false;
        syncBox();
        if (await handleAuthError(e)) {
          state.session = null;
          view("signed_out", true);
          sayKey("err_unauthorized", "error");
        } else if (e.code === "subscription_exists" && maxAsked) {
          // Which plan the account has decides the sentence, so it is read again.
          say(null);
          await loadOffer();
          if (state.view === "ready") sayError(e);
        } else if (e.code === "subscription_exists") {
          say(null);
          view("held");
        } else if (e.code === "billing_not_configured" || e.code === "terms_unavailable" || (maxAsked && (e.code === "bad_request" || e.code === "conflict"))) {
          say(null);
          view("closed");
        } else if (e.code === "terms_outdated" || e.code === "consent_required") {
          box.checked = false;
          boxMissing(false);
          await loadOffer();
          sayKey("buy_terms_changed", "error");
        } else {
          sayError(e);
        }
      }
    }

    box.addEventListener("change", syncBox);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      checkout();
    });
    one("[data-buy-other]").addEventListener("click", otherAccount);
    one("[data-buy-retry]").addEventListener("click", () => {
      say(null);
      loadOffer();
    });
    // Back from the payment page, the browser may show this page as it was left.
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      opening = false;
      say(null);
      syncBox();
    });
    renderers.push(draw);
    if (!config.providers_open) panel = signInPanel(one("[data-signin]"), signedIn);

    return async function boot() {
      if (!config.sales_open || (maxAsked && !config.max_open) || !hasConditions()) {
        view("closed");
        return;
      }
      await signedIn(await startingSession());
    };
  }

  // ---- /withdraw -----------------------------------------------------------

  // The drawn states: one card and one button at each step, and the page's
  // title says which. No reason is asked and nothing is offered to stay. Each
  // sentence has its own key in the word files; dates, amounts and addresses go
  // in as parameters.
  const LEGAL_ZONE = "Europe/Madrid";

  function longDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "";
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
    return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long", year: "numeric", timeZone: day ? "UTC" : LEGAL_ZONE }).format(date);
  }

  function clockTime(value) {
    const date = new Date(value);
    if (isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit", timeZone: LEGAL_ZONE }).format(date);
  }

  /** Today in the legal time zone, as "2027-01-14". */
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: LEGAL_ZONE }).format(new Date());

  function withdrawPage() {
    const state = { session: null, status: null, step: "first", done: null, error: "", field: "", signInOpen: false };
    const form = one("[data-withdraw-form]");
    const title = one("[data-withdraw-title]");
    const inputs = {
      name: one("#withdraw-name"),
      account_email: one("#withdraw-account-email"),
      email: one("#withdraw-email"),
    };
    const confirm = one("[data-withdraw-confirm]");
    const signInBox = one("[data-signin]");
    const signInToggle = one("[data-withdraw-sign-in-open]");
    let sending = false;
    let panel = null;

    /** The plan of a signed-in person, "Pro" or "Max". "" when the server hasn't said, and then both are named. */
    function ownPlan() {
      const sub = state.session && state.status && state.status.subscription;
      const key = sub ? planKey(sub.plan_id) : "";
      return key ? t(key) : "";
    }

    function prefill() {
      const user = (state.session && state.session.user) || {};
      const meta = user.user_metadata || {};
      if (!inputs.name.value) inputs.name.value = meta.full_name || meta.name || "";
      if (!inputs.email.value) inputs.email.value = emailOf(state.session);
    }

    /** One sentence of one state. */
    const add = (key, params) => el("span", { "data-line": key, text: t(key, params) });
    const paragraph = (sentences) => el("p", {}, sentences.reduce((out, s) => out.concat(out.length ? [" ", s] : [s]), []));

    /** A sentence whose {link} or support address is a link. */
    function linked(node, marker, link) {
      const text = node.textContent;
      const at = text.indexOf(marker);
      if (at >= 0) node.replaceChildren(text.slice(0, at), link, text.slice(at + marker.length));
      return node;
    }

    const supportLink = () => el("a", { href: "mailto:" + SUPPORT_EMAIL, "data-cta-id": ctaId("support"), text: SUPPORT_EMAIL });

    // No page here says an email was sent: the server's answer doesn't say one
    // goes out, and none does while the sale switch, a seller setting or the
    // Resend key is missing.

    // Step 1. Signed in, the status fills the date and the amount where the
    // server sends them; without them the sentences stand without.
    function drawFirst() {
      const box = one("[data-withdraw-first]");
      if (!state.session) {
        box.replaceChildren(
          paragraph([add("withdraw_form_when"), add("withdraw_form_money"), add("withdraw_form_review"), add("withdraw_form_time")])
        );
        return;
      }
      const status = state.status || {};
      const sub = status.subscription;
      const until = sub ? longDate(openRefundDay(status.refund_until)) : "";
      // Only a price with the tax in it is what was paid, and it comes back only
      // while the last day (refund_until) is still ahead and no withdrawal has
      // been asked for or sent back.
      const asked = !!status.withdrawal && ["requested", "returned"].indexOf(status.withdrawal.state) >= 0;
      const amount = until && !asked && status.price && status.price.currency === "eur" ? formatPrice(status.price) : "";
      const periodEnd = sub ? longDate(sub.current_period_end) : "";
      const plan = ownPlan();
      // A sentence that names one plan is left out while the plan isn't known.
      const lines = [
        paragraph([until ? add("withdraw_step1_until", { date: until }) : plan ? add("withdraw_step1_lead_plan", { plan: plan }) : add("withdraw_step1_lead")]),
        paragraph(
          [amount ? add("withdraw_step1_money_amount", { amount: amount }) : add("withdraw_step1_money")]
            .concat(plan ? [add("withdraw_step1_plan", { plan: plan })] : [], add("withdraw_step1_notes"))
        ),
      ];
      if (plan) {
        lines.push(
          paragraph([periodEnd ? add("withdraw_step1_cancel_until", { date: periodEnd, plan: plan }) : add("withdraw_step1_cancel", { plan: plan })])
        );
      }
      box.replaceChildren(...lines);
    }

    /** Which drawn page the answer is. */
    function doneView() {
      const done = state.done;
      if (done.form) return "form";
      if (done.state === "late" || done.state === "no_payment") return done.state;
      if (done.state !== "already") return "withdrawn";
      // A repeat with no refund to speak of was never a withdrawal in time: say
      // again what the first answer said.
      if (!done.refund_by && !done.money_returned) return done.last_day ? "late" : "no_payment";
      return !done.money_returned && done.refund_by < today() ? "stuck" : "already";
    }

    function titleText() {
      const plan = ownPlan();
      const title = plan ? t("withdraw_title_plan", { plan: plan }) : t("withdraw_title");
      if (state.step === "second") return t("withdraw_step2_heading");
      if (state.step === "first") return title;
      const view = doneView();
      if (view === "withdrawn") return t("withdraw_done_title");
      if (view === "form" || view === "stuck") return t("withdraw_received_title");
      return title;
    }

    function drawDone() {
      const done = state.done;
      const box = one("[data-done-lines]");
      box.replaceChildren();
      const view = done ? doneView() : "";
      show(one("[data-done-cancel]"), view === "late" && haveWords());
      drawWho(view === "no_payment" ? state.session : null, signOutAndReload);
      if (!done) return;
      const received = { date: longDate(done.received_at), time: clockTime(done.received_at) };
      const amount = formatPrice(done.amount);
      const refund = { amount: amount, date: longDate(done.refund_by) };
      // The server may name the refund day and no amount: never a sentence with a hole.
      const refundBy = () => add(amount ? "withdraw_done_refund_by" : "account_withdrawal_refund_by", refund);
      let lines;
      if (view === "form") {
        // The same for every address: it repeats what was typed and nothing that was found.
        lines = [
          [add("withdraw_form_received", received)],
          [add("withdraw_form_check"), add("withdraw_form_refund", { account_email: done.account_email }), add("withdraw_form_plan"), add("withdraw_form_contact")],
        ];
      } else if (view === "late") {
        const sub = state.status && state.status.subscription;
        const periodEnd = sub ? longDate(sub.current_period_end) : "";
        const plan = ownPlan();
        lines = [[add("withdraw_late_text", { date: longDate(done.last_day) })]];
        if (plan) {
          lines.push([
            periodEnd ? add("withdraw_late_cancel_until", { date: periodEnd, plan: plan }) : add("withdraw_late_cancel", { plan: plan }),
            linked(add("withdraw_late_help", { plan: plan }), SUPPORT_EMAIL, supportLink()),
          ]);
        }
      } else if (view === "no_payment") {
        lines = [[add("withdraw_no_payment_text")], [add("withdraw_no_payment_other")]];
      } else if (view === "stuck") {
        lines = [
          [add("withdraw_stuck_received", received)],
          [add("withdraw_stuck_open"), amount ? add("withdraw_stuck_refund", refund) : add("withdraw_already_nothing")],
        ];
      } else if (view === "already") {
        const money = done.money_returned ? [add("withdraw_already_returned")] : [refundBy()];
        lines = [[add("withdraw_already_recorded", received)], money.concat(add("withdraw_already_nothing"))];
      } else {
        const named = ownPlan();
        const plan = !named ? [] : done.plan_ended ? [add("withdraw_done_plan_ended", { plan: named })] : done.refund_by ? [add("withdraw_done_plan_ending", { plan: named })] : [];
        lines = [
          [add("withdraw_done_recorded", received)],
          plan.concat(done.refund_by ? [refundBy()] : []),
        ];
      }
      lines.filter((l) => l.length).forEach((l) => box.appendChild(paragraph(l)));
    }

    function drawKeep() {
      const link = el("a", { href: "privacy", "data-cta-id": ctaId("keep_privacy"), text: t("withdraw_keep_link") });
      one("[data-withdraw-keep]").replaceChildren(add("withdraw_keep"), " ", linked(add("withdraw_keep_more"), "{link}", link));
    }

    function draw() {
      ["first", "second", "done"].forEach((step) => {
        all('[data-withdraw-step="' + step + '"]').forEach((node) => show(node, state.step === step));
      });
      const signedIn = !!state.session;
      all("[data-signed-out-only]").forEach((node) => show(node, !signedIn));
      all("[data-signed-in-only]").forEach((node) => show(node, signedIn && haveWords()));
      // The sign-in has no text of its own in the HTML; the form needs none of it.
      show(one("[data-withdraw-sign-in]"), !signedIn && haveWords());
      show(signInBox, state.signInOpen);
      if (!config.providers_open) signInToggle.setAttribute("aria-expanded", String(state.signInOpen));
      inputs.account_email.required = !signedIn;
      if (haveWords()) {
        one("[data-withdraw-contract]").textContent = signedIn
          && ownPlan()
          ? t("withdraw_contract_value", { email: emailOf(state.session), plan: ownPlan() })
          : t("withdraw_contract_name");
        title.textContent = titleText();
        drawFirst();
        drawKeep();
      }
      drawDone();
      drawError();
    }

    // An error about a field stands under it; the others above the form.
    function drawError() {
      const box = one("[data-withdraw-error]");
      box.replaceChildren();
      show(box, !!state.error);
      Object.keys(inputs).forEach((name) => {
        inputs[name].removeAttribute("aria-invalid");
        inputs[name].removeAttribute("aria-describedby");
      });
      const input = inputs[state.field];
      if (input) input.after(box);
      else form.prepend(box);
      if (!state.error) return;
      if (input) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "withdraw-error");
      }
      const sentences = [linked(add(state.error), SUPPORT_EMAIL, supportLink())];
      if (state.error === "withdraw_unreached") sentences.push(" ", add("withdraw_unreached_email"));
      box.append(...sentences);
    }

    function fail(key, field) {
      state.error = key;
      state.field = field || "";
      drawError();
      if (field) inputs[field].focus();
      else one("[data-withdraw-error]").focus();
    }

    function step(name) {
      state.step = name;
      state.error = "";
      state.field = "";
      draw();
      focusOn(title);
    }

    const looksLikeEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

    async function send() {
      if (sending) return;
      const name = inputs.name.value.trim();
      const email = inputs.email.value.trim();
      const accountEmail = inputs.account_email.value.trim();
      const signedIn = !!state.session;
      if (!name) return fail("withdraw_field_needed", "name");
      if (name.length > 80) return fail("withdraw_name_wrong", "name");
      if (!signedIn && !accountEmail) return fail("withdraw_field_needed", "account_email");
      if (!signedIn && !looksLikeEmail(accountEmail)) return fail("withdraw_email_wrong", "account_email");
      if (email && !looksLikeEmail(email)) return fail("withdraw_email_wrong", "email");
      sending = true;
      setBusy(confirm, true);
      label(confirm, "withdraw_sending");
      state.error = "";
      drawError();
      // The language on screen: the server writes its emails in it.
      const body = { name: name, language: lang };
      if (!signedIn) body.account_email = accountEmail;
      if (email) body.email = email;
      try {
        const out = signedIn
          ? await api("POST", "/billing/withdraw", body)
          : await api("POST", "/billing/withdraw_form", body, true);
        if (signedIn ? !out.state : out.received !== true) throw new BillingError("fallback");
        state.done = signedIn ? out : { form: true, received_at: out.received_at, account_email: accountEmail };
        say(null);
        step("done");
      } catch (e) {
        // A sign-in the server no longer takes: the open form still works.
        if (signedIn && (e.status === 401 || e.status === 403 || e.status === 409)) {
          await dropSession();
          if (!inputs.account_email.value) inputs.account_email.value = emailOf(state.session);
          state.session = null;
          state.status = null;
          if (panel) panel.reset();
          draw();
          fail("withdraw_session_ended");
        } else if (e.status === 429) {
          fail("withdraw_too_many");
        } else if (e.status === 400 && /name/i.test(e.message)) {
          fail("withdraw_name_wrong", "name");
        } else if (e.status === 400 && /email/i.test(e.message)) {
          // With no address of its own for the confirmation, the refused one is the account's.
          fail("withdraw_email_wrong", !signedIn && !email ? "account_email" : "email");
        } else {
          fail("withdraw_unreached");
        }
      } finally {
        sending = false;
        setBusy(confirm, false);
        label(confirm, "withdraw_confirm");
      }
    }

    // Only fills in step 1: nothing waits for it, and it failing changes nothing.
    async function loadStatus() {
      const session = state.session;
      try {
        // Without this header the server calls a Max plan "pro" (plan_wire.ts in voice-app).
        const status = await api("GET", "/billing/status", null, false, { "x-ownflow-plans": "max" });
        if (state.session !== session) return;
        state.status = status;
        draw();
      } catch (e) {
        // The withdrawal works without it.
      }
    }

    function signedIn(session) {
      state.session = session;
      if (!session) return draw();
      prefill();
      state.signInOpen = false;
      draw();
      loadStatus();
    }

    if (config.providers_open) {
      signInToggle.removeAttribute("aria-controls");
      signInToggle.removeAttribute("aria-expanded");
    }
    signInToggle.addEventListener("click", () => {
      if (config.providers_open) {
        window.location.assign("account?from=withdraw");
        return;
      }
      state.signInOpen = !state.signInOpen;
      draw();
      if (state.signInOpen) signInBox.querySelector("button").focus();
    });
    one("[data-withdraw-start]").addEventListener("click", () => step("second"));
    one("[data-withdraw-back]").addEventListener("click", () => step("first"));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      send();
    });
    renderers.push(draw);
    if (!config.providers_open) {
      panel = signInPanel(signInBox, (session) => {
        signedIn(session);
        focusOn(title);
      });
    }

    return async function boot() {
      if (!config.sales_open) show(one("[data-withdraw-closed]"), true);
      // The form works while the sign-in loads, and without it.
      draw();
      const session = await startingSession();
      if (session) signedIn(session);
    };
  }

  // ---- start ---------------------------------------------------------------

  const PAGES = { account: accountPage, billing_done: donePage, buy: buyPage, withdraw: withdrawPage };
  if (!Object.prototype.hasOwnProperty.call(PAGES, page)) return;

  languageSwitch();
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-action="language"]') : null;
    if (!target) return;
    const which = target.getAttribute("data-lang");
    const menu = target.closest("details");
    if (menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
    storageSet(window.localStorage, LANG_KEY, which);
    setLanguage(which);
  });

  (async function start() {
    const boot = PAGES[page]();
    await setLanguage(pickLanguage());
    document.body.setAttribute("data-billing-ready", "");
    await boot();
  })().catch((error) => {
    // A start that fails half way leaves nobody to end /account's wait for a first screen.
    const main = one("main");
    if (main) main.removeAttribute("aria-busy");
    throw error;
  });
})();
