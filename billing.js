/*
 * Sign-in and billing on the site (Stripe offer spec, slice W5): the pricing
 * page, /account and /billing/done. One plain script; each page says which
 * part runs with data-billing-page on <body>.
 *
 * - Sign-in is Google through the app's own Supabase project, so the same
 *   Google account is the same Ownflow account. supabase-js comes from a
 *   pinned jsDelivr build with a subresource integrity hash, and only when it
 *   is needed: on the pricing page that is a click on "Get Pro" or a sign-in
 *   already stored in this browser. A visitor who only reads the
 *   pricing page loads nothing from another host and stores nothing.
 * - Supabase sends the browser back with ?code=… (PKCE). This script takes the
 *   code out of the address bar before anything else runs, so it never reaches
 *   a page view, then exchanges it.
 * - The billing routes live on the api function (ops/billing-test-mode.md in
 *   voice-app). They allow https://ownflow.ai on /v1/billing only. The site
 *   sends the Supabase access token; no key or secret is in this file. The
 *   publishable key below is public by design: it only starts a sign-in.
 * - Nothing here grants a plan. The webhook does, when Stripe confirms.
 *
 * Events, only after the visitor allowed analytics (analytics.js):
 *   checkout_started  plan_id, currency, trial_days, before going to Stripe
 *   checkout_done     plan_id, currency, status, once Stripe reports the plan
 */
(function () {
  "use strict";

  const BILLING_CONFIG = {
    supabase_url: "https://vppwhrhiegiqijxupxvn.supabase.co",
    supabase_publishable_key: "sb_publishable_vfFjoG0zXtejDeXUX7goxg_Z6NoHKa2",
    api_base: "https://vppwhrhiegiqijxupxvn.supabase.co/functions/v1/api/v1",
    supabase_js_src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js",
    supabase_js_integrity: "sha384-uteMfOloLDGt042uDz+xHGF3ym63/WQ6rFq7murQRG8Ih7QrXGEGNtWd8688sb4O",
  };

  const config = BILLING_CONFIG;
  // The page part of the CTA ids of the links and buttons made here.
  const PAGE_NAME = document.body.getAttribute("data-billing-page");
  const ctaId = (slot) => PAGE_NAME + "-" + slot;
  const PROJECT_REF = new URL(config.supabase_url).hostname.split(".")[0];
  // supabase-js's default storage key; read only to decide whether to load it.
  const SESSION_KEY = "sb-" + PROJECT_REF + "-auth-token";
  const PENDING_KEY = "ownflow_pending_checkout";
  const CURRENCY_KEY = "ownflow_currency";
  const DONE_SENT_KEY = "ownflow_checkout_done_sent";
  const REQUEST_TIMEOUT_MS = 20000;
  const CONFIRM_POLL_MS = 3000;
  const CONFIRM_WAIT_MS = 60000;

  // Pro is the one paid plan. Business was folded into Pro on 7 Dec 2026, so
  // an older Upgrade link (?plan=business) lands on the Pro card, and a
  // subscription the billing routes still report as business reads as Pro.
  const PLANS = {
    pro: { name: "Pro", eur: "€15", usd: "$15" },
  };
  const PLAN_ALIASES = { business: "pro" };
  const CURRENCIES = ["eur", "usd"];

  const MESSAGES = {
    network: "We couldn't reach Ownflow. Check your connection and try again.",
    unauthorized: "Your sign-in has expired. Sign in again.",
    forbidden: "Sign in with Google to buy a plan.",
    account_disabled: "This account is disabled. Write to support if you think that's a mistake.",
    subscription_exists: "This account already has a plan. See it on your account page.",
    subscription_missing: "This account has no billing yet. Choose a plan on the pricing page.",
    billing_not_configured: "Payments aren't open yet. Try again later.",
    unavailable: "Payments are unavailable for a moment. Try again in a few minutes.",
    sign_in_failed: "Sign-in didn't finish. Try again.",
    sign_in_unavailable: "Sign-in couldn't load. Check your connection, or turn off a blocker for this site, and try again.",
    fallback: "Something went wrong. Try again.",
  };

  // ---- address bar ---------------------------------------------------------

  // Before analytics.js counts the page view: the sign-in code, Supabase's
  // error fields and Stripe's session id leave the address bar.
  const landing = (function cleanAddress() {
    const url = new URL(window.location.href);
    const out = {
      code: url.searchParams.get("code"),
      error: url.searchParams.get("error_description") || url.searchParams.get("error"),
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

  function formatDate(iso) {
    if (!iso) return null;
    const date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  /** The plan an id stands for: a key of PLANS, or null. */
  function planIdOf(value) {
    const id = typeof value === "string" ? value.toLowerCase() : "";
    const planId = Object.prototype.hasOwnProperty.call(PLAN_ALIASES, id) ? PLAN_ALIASES[id] : id;
    return Object.prototype.hasOwnProperty.call(PLANS, planId) ? planId : null;
  }

  /**
   * The price of a plan the site sells, or null. It takes the id as the
   * server sent it, so a subscription on an older price shows no price
   * rather than Pro's.
   */
  function priceOf(planId, currency) {
    const plan = Object.prototype.hasOwnProperty.call(PLANS, planId) ? PLANS[planId] : null;
    return plan && plan[currency] ? plan[currency] : null;
  }

  function planName(planId) {
    const known = planIdOf(planId);
    return known ? PLANS[known].name : "A paid plan";
  }

  /** Where Supabase sends the browser back: the page itself, without .html. */
  function returnUrl() {
    const path = window.location.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
    return window.location.origin + path;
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

  function setBusy(button, busy) {
    if (!button) return;
    if (busy) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }

  function isBusy(button) {
    return !!button && button.getAttribute("aria-disabled") === "true";
  }

  /** Shows one message in the page's live region. `parts` are strings and nodes. */
  function say(parts, tone) {
    const box = document.querySelector("[data-billing-message]");
    if (!box) return;
    box.replaceChildren();
    if (!parts || !parts.length) {
      box.hidden = true;
      return;
    }
    const p = el("p", {}, parts);
    box.appendChild(p);
    box.setAttribute("data-tone", tone || "info");
    box.hidden = false;
  }

  function sayError(error) {
    const code = error && error.code ? error.code : "fallback";
    const text = MESSAGES[code] || (error && error.status === 409 && error.message) || MESSAGES.fallback;
    const parts = [text];
    if (code === "subscription_exists") {
      parts.push(" ", el("a", { href: accountHref(), "data-cta-id": ctaId("go_to_account"), text: "Go to your account" }));
    } else if (code === "subscription_missing" && document.body.getAttribute("data-billing-page") !== "pricing") {
      parts.push(" ", el("a", { href: pricingHref(), "data-cta-id": ctaId("error_see_plans"), text: "See plans" }));
    }
    say(parts, "error");
  }

  function siteRoot() {
    return document.body.getAttribute("data-site-root") || "";
  }

  function accountHref() {
    return siteRoot() + "account.html";
  }

  function pricingHref() {
    return siteRoot() + "pricing.html";
  }

  // ---- Supabase sign-in ----------------------------------------------------

  let clientPromise = null;

  function hasStoredSession() {
    return !!storageGet(window.localStorage, SESSION_KEY);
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

  /** The signed-in Google session, or null. Loads supabase-js. */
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

  async function signIn(button) {
    setBusy(button, true);
    try {
      const client = await loadClient();
      const result = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: returnUrl(), scopes: "openid email profile" },
      });
      if (result.error) throw new BillingError("sign_in_failed");
      // supabase-js navigates to Google; nothing else runs on this page.
    } catch (e) {
      setBusy(button, false);
      sayError(e instanceof BillingError ? e : new BillingError("sign_in_failed"));
    }
  }

  async function signOut() {
    storageSet(window.sessionStorage, PENDING_KEY, null);
    try {
      const client = await loadClient();
      await client.auth.signOut({ scope: "local" });
    } catch (e) {
      // Fall through: the stored session goes below either way.
    }
    storageSet(window.localStorage, SESSION_KEY, null);
    window.location.reload();
  }

  // ---- billing routes ------------------------------------------------------

  function BillingError(code, status, message) {
    this.code = code;
    this.status = status || 0;
    this.message = message || code;
  }

  async function api(method, path, body) {
    const session = await currentSession();
    if (!session) throw new BillingError("unauthorized", 401);
    const headers = { authorization: "Bearer " + session.access_token };
    if (body) headers["content-type"] = "application/json";
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
    let response;
    try {
      response = await fetch(config.api_base + path, {
        method: method,
        headers: headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      });
    } catch (e) {
      throw new BillingError("network");
    } finally {
      if (timer) clearTimeout(timer);
    }
    let data = null;
    try {
      data = await response.json();
    } catch (e) {
      data = null;
    }
    if (!response.ok) {
      const error = data && data.error ? data.error : {};
      const code = typeof error.code === "string" ? error.code : "http_" + response.status;
      throw new BillingError(code, response.status, typeof error.message === "string" ? error.message : "");
    }
    return data;
  }

  /** A 401 means the stored session is no good: drop it so the page offers sign-in. */
  async function handleAuthError(error) {
    if (error && error.code === "unauthorized") {
      try {
        const client = await loadClient();
        await client.auth.signOut({ scope: "local" });
      } catch (e) {
        storageSet(window.localStorage, SESSION_KEY, null);
      }
      return true;
    }
    return false;
  }

  // ---- shared signed-in line -------------------------------------------------

  function showWho(session) {
    const box = document.querySelector("[data-billing-who]");
    if (!box) return;
    box.replaceChildren();
    if (!session) {
      box.hidden = true;
      return;
    }
    const out = el("button", { type: "button", class: "link-button", "data-action": "sign_out", "data-cta-id": ctaId("sign_out"), text: "Sign out" });
    const parts = ["Signed in as ", el("strong", { text: emailOf(session) }), " · "];
    if (document.body.getAttribute("data-billing-page") !== "account") {
      parts.push(el("a", { href: accountHref(), "data-cta-id": ctaId("your_account"), text: "Your account" }), " · ");
    }
    parts.push(out);
    box.appendChild(el("p", {}, parts));
    box.hidden = false;
  }

  // ---- pricing page --------------------------------------------------------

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

  function pricingPage() {
    const state = {
      currency: guessCurrency(),
      session: null,
      status: null,
    };

    function renderCurrency() {
      document.querySelectorAll("[data-currency]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.getAttribute("data-currency") === state.currency));
      });
      document.querySelectorAll("[data-price-of]").forEach((node) => {
        const price = priceOf(node.getAttribute("data-price-of"), state.currency);
        if (price) node.textContent = price;
      });
      document.querySelectorAll("[data-tax-line]").forEach((node) => {
        node.textContent = state.currency === "usd" ? "per month, plus sales tax where due" : "per month, VAT included";
      });
      document.querySelectorAll("[data-free-price]").forEach((node) => {
        node.textContent = state.currency === "usd" ? "$0" : "€0";
      });
      renderPlans();
    }

    // "Download for free" is the page's one call to action. Buying is a small
    // "Already on Ownflow? Get Pro" link. With one paid plan, an account that
    // has a subscription sees "Your plan", which leads to its account page.
    function renderPlans() {
      const held = state.status && state.status.subscription;
      document.querySelectorAll("[data-checkout]").forEach((button) => {
        const planId = button.getAttribute("data-checkout");
        const lead = document.querySelector('[data-buy="' + planId + '"] [data-buy-lead]');
        if (held) {
          button.textContent = "Your plan";
          if (lead) lead.textContent = "On your account: ";
        } else {
          button.textContent = "Get " + planName(planId);
          if (lead) lead.textContent = "Already on Ownflow? ";
        }
      });
    }

    // The Mac app's Upgrade link (?plan=pro) comes from someone who already
    // has the app, so that card's buy link takes the download's place as the
    // one filled button, and the other downloads turn secondary. An older
    // app's ?plan=business picks the Pro card through PLAN_ALIASES.
    function pickPlanFromLink() {
      const planId = planIdOf(landing.plan);
      if (!planId) return;
      const card = document.querySelector('[data-plan-card="' + planId + '"]');
      const buy = card && card.querySelector("[data-checkout]");
      const act = card && card.querySelector(".tier-act");
      if (!card || !buy || !act) return;
      card.classList.add("is-picked");
      document.querySelectorAll("[data-download]").forEach((link) => link.classList.add("btn-secondary"));
      buy.className = "btn";
      act.replaceChildren(buy);
      const row = card.querySelector('[data-buy="' + planId + '"]');
      if (row) row.replaceChildren("Use the Google account you use in the app.");
    }

    async function loadStatus() {
      try {
        state.status = await api("GET", "/billing/status");
      } catch (e) {
        state.status = null;
        if (await handleAuthError(e)) {
          state.session = null;
          showWho(null);
        }
      }
      renderPlans();
    }

    async function startCheckout(planId, button) {
      if (isBusy(button)) return;
      if (state.status && state.status.subscription) {
        window.location.href = accountHref();
        return;
      }
      setBusy(button, true);
      say(["Opening checkout…"], "info");
      try {
        const out = await api("POST", "/billing/checkout", { plan_id: planId, currency: state.currency });
        if (!out || typeof out.url !== "string" || out.url.indexOf("https://") !== 0) {
          throw new BillingError("fallback");
        }
        storageSet(window.sessionStorage, PENDING_KEY, null);
        if (track("checkout_started", { plan_id: planId, currency: state.currency, trial_days: out.trial_days })) {
          await wait(250);
        }
        window.location.assign(out.url);
      } catch (e) {
        setBusy(button, false);
        if (await handleAuthError(e)) {
          state.session = null;
          showWho(null);
          rememberPending(planId);
          say(
            [MESSAGES.unauthorized + " ", el("button", { type: "button", class: "link-button", "data-action": "sign_in", "data-cta-id": ctaId("sign_in_again"), text: "Sign in with Google" })],
            "error"
          );
          return;
        }
        sayError(e);
      }
    }

    function rememberPending(planId) {
      storageSet(window.sessionStorage, PENDING_KEY, JSON.stringify({ plan_id: planId, currency: state.currency }));
    }

    function readPending() {
      try {
        const pending = JSON.parse(storageGet(window.sessionStorage, PENDING_KEY) || "null");
        // Only a plan the page sells: a pending Business checkout from before
        // the change is dropped, never turned into a different purchase.
        if (
          pending &&
          Object.prototype.hasOwnProperty.call(PLANS, pending.plan_id) &&
          CURRENCIES.indexOf(pending.currency) >= 0
        ) {
          return pending;
        }
      } catch (e) {
        // A broken value is dropped below.
      }
      storageSet(window.sessionStorage, PENDING_KEY, null);
      return null;
    }

    /** After Google: say who is signed in and let them continue, never charge silently. */
    function offerPending(pending) {
      state.currency = pending.currency;
      renderCurrency();
      if (state.status && state.status.subscription) {
        storageSet(window.sessionStorage, PENDING_KEY, null);
        sayError(new BillingError("subscription_exists"));
        return;
      }
      const go = el("button", {
        type: "button",
        class: "btn",
        "data-action": "continue_checkout",
        "data-plan": pending.plan_id,
        "data-cta-id": "pricing-continue_checkout",
        text: "Continue to checkout: " + planName(pending.plan_id) + ", " + priceOf(pending.plan_id, pending.currency) + " a month",
      });
      say(["Signed in as ", el("strong", { text: emailOf(state.session) }), ". ", el("br"), go], "info");
      go.focus();
    }

    async function onCheckoutClick(planId, button) {
      if (isBusy(button)) return;
      if (!state.session) {
        setBusy(button, true);
        try {
          state.session = await currentSession();
        } catch (e) {
          setBusy(button, false);
          sayError(e instanceof BillingError ? e : new BillingError("sign_in_unavailable"));
          return;
        }
        setBusy(button, false);
      }
      if (!state.session) {
        rememberPending(planId);
        signIn(button);
        return;
      }
      startCheckout(planId, button);
    }

    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const currency = target.closest("[data-currency]");
      if (currency) {
        state.currency = currency.getAttribute("data-currency");
        storageSet(window.localStorage, CURRENCY_KEY, state.currency);
        renderCurrency();
        return;
      }
      const checkout = target.closest("[data-checkout]");
      if (checkout) {
        onCheckoutClick(checkout.getAttribute("data-checkout"), checkout);
        return;
      }
      const action = target.closest("[data-action]");
      if (!action) return;
      const name = action.getAttribute("data-action");
      if (name === "continue_checkout") startCheckout(action.getAttribute("data-plan"), action);
      else if (name === "sign_in") signIn(action);
      else if (name === "sign_out") signOut();
    });

    pickPlanFromLink();
    renderCurrency();

    (async function boot() {
      const pending = readPending();
      // A reader with no stored sign-in and no sign-in coming back loads nothing.
      if (!landing.code && !landing.error && !hasStoredSession()) return;
      const finished = await finishSignIn();
      if (!finished) {
        storageSet(window.sessionStorage, PENDING_KEY, null);
        say([MESSAGES.sign_in_failed], "error");
        return;
      }
      try {
        state.session = await currentSession();
      } catch (e) {
        sayError(e instanceof BillingError ? e : new BillingError("sign_in_unavailable"));
        return;
      }
      showWho(state.session);
      if (!state.session) return;
      await loadStatus();
      if (pending && state.session) offerPending(pending);
    })();
  }

  // ---- account page --------------------------------------------------------

  // The plan, Manage billing (Stripe's portal: card, invoices, cancel) and a
  // cancel that is coming. Pro is the one paid plan, so there is no plan to
  // change to, and this page never calls POST /billing/change_plan.
  function accountPage() {
    const state = { session: null, status: null };
    const signedOut = document.querySelector("[data-account-signed-out]");
    const signedIn = document.querySelector("[data-account-signed-in]");
    const planBox = document.querySelector("[data-plan-box]");

    function showSignedOut() {
      state.session = null;
      showWho(null);
      if (signedIn) signedIn.hidden = true;
      if (signedOut) signedOut.hidden = false;
    }

    function line(text, cls) {
      return el("p", cls ? { class: cls, text: text } : { text: text });
    }

    function payLink(url, text) {
      return el("a", { class: "btn btn-secondary", href: url, rel: "noopener", "data-cta-id": ctaId("pay_invoice"), "data-cta-private": "", text: text });
    }

    function render() {
      if (!planBox) return;
      planBox.replaceChildren();
      const status = state.status;
      if (!status) {
        planBox.appendChild(line("Loading your plan…", "fine"));
        return;
      }
      const sub = status.subscription;
      const actions = el("div", { class: "plan-actions" });
      const manage = el("button", {
        type: "button",
        class: "btn",
        "data-action": "portal",
        "data-cta-id": "account-manage_billing",
        text: "Manage billing",
      });

      if (!sub) {
        planBox.appendChild(el("p", { class: "plan-name", text: "Free" }));
        planBox.appendChild(
          line("Unlimited dictation on your Mac, and meeting history and your own AI for the last 30 days.")
        );
        planBox.appendChild(
          el("p", {}, [
            "Pro adds 6 h of meetings a month in cloud quality and keeps your full history. ",
            el("a", { href: pricingHref(), "data-cta-id": ctaId("see_plans"), text: "See plans" }),
          ])
        );
        manage.className = "btn btn-secondary";
        actions.appendChild(manage);
        planBox.appendChild(actions);
        planBox.appendChild(line("Manage billing shows past invoices once you've paid for a plan.", "fine"));
        if (status.stale) planBox.appendChild(line("Stripe didn't answer just now, so this may be out of date.", "fine"));
        return;
      }

      const price = priceOf(sub.plan_id, sub.currency);
      const periodEnd = formatDate(sub.current_period_end);
      const trialEnd = formatDate(sub.trial_end);
      planBox.appendChild(el("p", { class: "plan-name", text: planName(sub.plan_id) }));

      if (sub.status === "trialing") {
        planBox.appendChild(
          line(
            sub.cancel_at_period_end
              ? "Cancelled. " + planName(sub.plan_id) + " stays until " + trialEnd + ", and you won't be charged."
              : (price ? price + " a month. " : "") + "First payment on " + trialEnd + "."
          )
        );
      } else if (sub.status === "active") {
        planBox.appendChild(
          line(
            sub.cancel_at_period_end
              ? "Cancelled. " + planName(sub.plan_id) + " stays until " + periodEnd + "."
              : (price ? price + " a month. " : "") + "Renews on " + periodEnd + "."
          )
        );
      } else if (sub.status === "past_due" || sub.status === "unpaid") {
        planBox.appendChild(line("Payment failed. Update your card in Manage billing to keep your plan.", "plan-alert"));
      } else if (sub.status === "incomplete") {
        planBox.appendChild(line("Your payment needs confirming before the plan starts.", "plan-alert"));
      } else if (sub.status === "paused") {
        planBox.appendChild(line("Paused. Resume it in Manage billing."));
      }

      // An open invoice: a first payment that needs confirming, a failed
      // renewal, or an older upgrade that was never paid. A plan change a
      // test subscription may still have scheduled is not shown: with one
      // paid plan there is nothing to switch to.
      if (sub.pending_payment_url) {
        planBox.appendChild(line("There's an open invoice."));
        actions.appendChild(payLink(sub.pending_payment_url, "Pay the open invoice"));
      }

      actions.appendChild(manage);
      planBox.appendChild(actions);

      if (status.stale) planBox.appendChild(line("Stripe didn't answer just now, so this may be out of date.", "fine"));
    }

    async function refresh() {
      try {
        state.status = await api("GET", "/billing/status");
        render();
      } catch (e) {
        if (await handleAuthError(e)) {
          showSignedOut();
          say([MESSAGES.unauthorized], "error");
          return;
        }
        if (planBox) planBox.replaceChildren(line("We couldn't load your plan.", "plan-alert"));
        sayError(e);
      }
    }

    async function openPortal(button) {
      if (isBusy(button)) return;
      setBusy(button, true);
      say(["Opening billing…"], "info");
      try {
        const out = await api("POST", "/billing/portal");
        if (!out || typeof out.url !== "string" || out.url.indexOf("https://") !== 0) throw new BillingError("fallback");
        window.location.assign(out.url);
      } catch (e) {
        setBusy(button, false);
        if (await handleAuthError(e)) {
          showSignedOut();
          say([MESSAGES.unauthorized], "error");
          return;
        }
        sayError(e);
      }
    }

    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
      if (!target) return;
      const name = target.getAttribute("data-action");
      if (name === "sign_in") signIn(target);
      else if (name === "sign_out") signOut();
      else if (name === "portal") openPortal(target);
    });

    (async function boot() {
      const finished = await finishSignIn();
      if (!finished) {
        showSignedOut();
        say([MESSAGES.sign_in_failed], "error");
        return;
      }
      try {
        state.session = await currentSession();
      } catch (e) {
        showSignedOut();
        sayError(e instanceof BillingError ? e : new BillingError("sign_in_unavailable"));
        return;
      }
      if (!state.session) {
        showSignedOut();
        return;
      }
      showWho(state.session);
      if (signedOut) signedOut.hidden = true;
      if (signedIn) signedIn.hidden = false;
      render();
      await refresh();
    })();
  }

  // ---- /billing/done -------------------------------------------------------

  function donePage() {
    const title = document.querySelector("[data-done-title]");
    const detail = document.querySelector("[data-done-detail]");
    const signInBox = document.querySelector("[data-done-sign-in]");
    const emailSlot = document.querySelector("[data-done-email]");

    function show(heading, text, parts) {
      if (title) title.textContent = heading;
      if (detail) {
        detail.replaceChildren();
        detail.appendChild(document.createTextNode(text));
        (parts || []).forEach((part) => detail.appendChild(part));
      }
    }

    function confirmed(sub) {
      const price = priceOf(sub.plan_id, sub.currency);
      if (sub.status === "trialing") {
        show(
          planName(sub.plan_id) + " is on",
          (price ? price + " a month. " : "") + "Your first payment is on " + formatDate(sub.trial_end) + "."
        );
      } else {
        show(planName(sub.plan_id) + " is on", "Payment received.");
      }
      const key = [sub.plan_id, sub.currency, sub.status].join("-");
      if (storageGet(window.sessionStorage, DONE_SENT_KEY) !== key) {
        if (track("checkout_done", { plan_id: sub.plan_id, currency: sub.currency, status: sub.status })) {
          storageSet(window.sessionStorage, DONE_SENT_KEY, key);
        }
      }
    }

    async function poll() {
      const start = Date.now();
      for (;;) {
        let status = null;
        try {
          status = await api("GET", "/billing/status");
        } catch (e) {
          if (await handleAuthError(e)) {
            askSignIn();
            return;
          }
          if (e.code !== "network" && e.code !== "unavailable") {
            sayError(e);
            return;
          }
        }
        const sub = status && status.subscription;
        if (sub && (sub.status === "trialing" || sub.status === "active")) {
          confirmed(sub);
          return;
        }
        if (sub && sub.status === "incomplete" && sub.pending_payment_url) {
          show("Confirm your payment", "Your bank asks you to confirm the payment. ", [
            el("a", { href: sub.pending_payment_url, rel: "noopener", "data-cta-id": ctaId("confirm_payment"), "data-cta-private": "", text: "Confirm the payment" }),
          ]);
          return;
        }
        if (Date.now() - start >= CONFIRM_WAIT_MS) {
          show("Still confirming", "We'll update this when Stripe confirms. Your account page shows the plan once it's confirmed.");
          return;
        }
        await wait(CONFIRM_POLL_MS);
      }
    }

    function askSignIn() {
      show("Thanks", "Sign in with the Google account you used at checkout to see your plan.");
      if (signInBox) signInBox.hidden = false;
    }

    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
      if (!target) return;
      const name = target.getAttribute("data-action");
      if (name === "sign_in") signIn(target);
      else if (name === "sign_out") signOut();
    });

    (async function boot() {
      const finished = await finishSignIn();
      if (!finished) {
        askSignIn();
        say([MESSAGES.sign_in_failed], "error");
        return;
      }
      let session = null;
      try {
        session = await currentSession();
      } catch (e) {
        askSignIn();
        sayError(e instanceof BillingError ? e : new BillingError("sign_in_unavailable"));
        return;
      }
      if (!session) {
        askSignIn();
        return;
      }
      showWho(session);
      if (emailSlot && emailOf(session)) {
        emailSlot.textContent = emailOf(session);
        if (emailSlot.parentNode) emailSlot.parentNode.hidden = false;
      }
      await poll();
    })();
  }

  // ---- start ---------------------------------------------------------------

  function init() {
    const page = document.body.getAttribute("data-billing-page");
    if (page === "pricing") pricingPage();
    else if (page === "account") accountPage();
    else if (page === "billing_done") donePage();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
