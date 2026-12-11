/*
 * Sign-in and billing on the site (Stripe offer spec, slice W5): the pricing
 * page, /account and /billing/done. One plain script; each page says which
 * part runs with data-billing-page on <body>.
 *
 * - Sign-in is Apple, Google or GitHub through the app's own Supabase
 *   project, so the same sign-in is the same Ownflow account. Every prompt
 *   offers the three in that order (PROVIDERS). supabase-js comes from a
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
  const PROJECT_REF = new URL(config.supabase_url).hostname.split(".")[0];
  // supabase-js's default storage key; read only to decide whether to load it.
  const SESSION_KEY = "sb-" + PROJECT_REF + "-auth-token";
  const PENDING_KEY = "ownflow_pending_checkout";
  const PROVIDER_KEY = "ownflow_sign_in_provider";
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

  // The sign-in choices, in the order every Ownflow surface shows them:
  // Apple, Google, GitHub. Google keeps the scopes it always asked for.
  // Apple and GitHub send none, so Supabase asks for its defaults (email and
  // name for Apple, user:email for GitHub). Marks are inline: no request to
  // another host. Apple's logo and GitHub's mark take the text colour; the
  // Google G keeps Google's colours.
  const PROVIDERS = [
    {
      id: "apple",
      label: "Continue with Apple",
      scopes: null,
      mark:
        '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>',
    },
    {
      id: "google",
      label: "Continue with Google",
      scopes: "openid email profile",
      mark:
        '<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>',
    },
    {
      id: "github",
      label: "Continue with GitHub",
      scopes: null,
      mark:
        '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>',
    },
  ];
  const SAME_SIGN_IN_LINE = "Use the same sign-in each time. A different email address makes a separate account.";
  // Apple's Hide My Email gives each app its own relay address, so it never
  // matches the address of a Google or GitHub sign-in.
  const RELAY_DOMAIN = /@privaterelay\.appleid\.com$/i;
  const RELAY_LINE = "This is an Apple Hide My Email address. If you sign in to the app another way, this is a separate account.";

  const MESSAGES = {
    network: "We couldn't reach Ownflow. Check your connection and try again.",
    unauthorized: "Your sign-in has expired. Sign in again.",
    forbidden: "Sign in to buy a plan.",
    account_disabled: "This account is disabled. Write to support if you think that's a mistake.",
    subscription_exists: "This account already has a plan. See it on your account page.",
    subscription_missing: "This account has no billing yet. Choose a plan on the pricing page.",
    billing_not_configured: "Payments aren't open yet. Try again later.",
    unavailable: "Payments are unavailable for a moment. Try again in a few minutes.",
    sign_in_failed: "Sign-in didn't finish. Try again.",
    // Supabase refuses a GitHub account with no verified email, so a retry can't help.
    sign_in_failed_github: "If you used GitHub, verify your email on GitHub, or pick another sign-in.",
    sign_in_unavailable: "Sign-in couldn't load. Check your connection, or turn off a blocker for this site, and try again.",
    fallback: "Something went wrong. Try again.",
  };

  // ---- address bar ---------------------------------------------------------

  // Before analytics.js counts the page view: the sign-in code, Supabase's
  // error fields and Stripe's session id leave the address bar.
  const landing = (function cleanAddress() {
    const url = new URL(window.location.href);
    // Supabase can put a failed sign-in's error in the fragment.
    const fragment = new URLSearchParams(url.hash.slice(1));
    const out = {
      code: url.searchParams.get("code"),
      error:
        url.searchParams.get("error_description") ||
        url.searchParams.get("error") ||
        fragment.get("error_description") ||
        fragment.get("error"),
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

  // The provider the last sign-in click started, read once and forgotten when
  // the browser comes back from it.
  const lastProvider = (function () {
    if (!landing.code && !landing.error) return null;
    let id = null;
    try {
      id = window.sessionStorage.getItem(PROVIDER_KEY);
      window.sessionStorage.removeItem(PROVIDER_KEY);
    } catch (e) {
      id = null;
    }
    return id;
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

  /**
   * Shows one message in the page's live region. `parts` are strings and
   * inline nodes, wrapped in one <p>; or, when the first part is a <p> or a
   * <div>, block nodes that go in as they are.
   */
  function say(parts, tone) {
    const box = document.querySelector("[data-billing-message]");
    if (!box) return;
    box.replaceChildren();
    if (!parts || !parts.length) {
      box.hidden = true;
      return;
    }
    const first = parts[0];
    if (first instanceof Element && (first.tagName === "P" || first.tagName === "DIV")) {
      parts.forEach((part) => box.appendChild(part));
    } else {
      box.appendChild(el("p", {}, parts));
    }
    box.setAttribute("data-tone", tone || "info");
    box.hidden = false;
  }

  function sayError(error) {
    const code = error && error.code ? error.code : "fallback";
    const text = MESSAGES[code] || (error && error.status === 409 && error.message) || MESSAGES.fallback;
    const parts = [text];
    if (code === "subscription_exists") {
      parts.push(" ", el("a", { href: accountHref(), text: "Go to your account" }));
    } else if (code === "subscription_missing" && document.body.getAttribute("data-billing-page") !== "pricing") {
      parts.push(" ", el("a", { href: pricingHref(), text: "See plans" }));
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

  function isRelayAddress(session) {
    return RELAY_DOMAIN.test(emailOf(session));
  }

  /** A sign-in that came back without a session. GitHub gets the one hint a retry needs. */
  function saySignInFailed() {
    say(
      [MESSAGES.sign_in_failed + (lastProvider === "github" ? " " + MESSAGES.sign_in_failed_github : "")],
      "error"
    );
  }

  function providerOf(id) {
    for (let i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === id) return PROVIDERS[i];
    return null;
  }

  /** Starts a sign-in with one of PROVIDERS. Supabase sends the browser back to this page. */
  async function signIn(button, providerId) {
    if (isBusy(button)) return;
    const provider = providerOf(providerId);
    if (!provider) {
      sayError(new BillingError("sign_in_failed"));
      return;
    }
    setBusy(button, true);
    try {
      const client = await loadClient();
      const options = { redirectTo: returnUrl() };
      if (provider.scopes) options.scopes = provider.scopes;
      storageSet(window.sessionStorage, PROVIDER_KEY, provider.id);
      const result = await client.auth.signInWithOAuth({ provider: provider.id, options: options });
      if (result.error) throw new BillingError("sign_in_failed");
      // supabase-js navigates to the provider; nothing else runs on this page.
    } catch (e) {
      setBusy(button, false);
      sayError(e instanceof BillingError ? e : new BillingError("sign_in_failed"));
    }
  }

  /**
   * The three sign-in buttons, one size, stacked, none of them filled (the
   * page's filled button stays its main action), and the line under them.
   * `place` names the page in each button's CTA id, e.g. account-sign_in_apple.
   */
  function signInChoice(place) {
    const box = el("div", { class: "sign-in-choice", "data-sign-in-choice": "" });
    PROVIDERS.forEach((provider) => {
      const button = el("button", {
        type: "button",
        class: "btn btn-secondary btn-provider",
        "data-action": "sign_in",
        "data-provider": provider.id,
        "data-cta-id": place + "-sign_in_" + provider.id,
      });
      const mark = document.createElement("template");
      mark.innerHTML = provider.mark;
      button.appendChild(mark.content);
      button.appendChild(el("span", { text: provider.label }));
      box.appendChild(button);
    });
    box.appendChild(el("p", { class: "fine", text: SAME_SIGN_IN_LINE }));
    return box;
  }

  /** Fills the page's static sign-in slot ([data-sign-in-slot]) with the choice. */
  function fillSignInSlot(place) {
    const slot = document.querySelector("[data-sign-in-slot]");
    if (slot && !slot.querySelector("[data-sign-in-choice]")) slot.appendChild(signInChoice(place));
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
    const out = el("button", { type: "button", class: "link-button", "data-action": "sign_out", text: "Sign out" });
    const parts = ["Signed in as ", el("strong", { text: emailOf(session) }), " · "];
    if (document.body.getAttribute("data-billing-page") !== "account") {
      parts.push(el("a", { href: accountHref(), text: "Your account" }), " · ");
    }
    parts.push(out);
    box.appendChild(el("p", {}, parts));
    if (isRelayAddress(session) && document.body.getAttribute("data-billing-page") !== "pricing") {
      box.appendChild(el("p", { class: "fine", "data-relay-note": "", text: RELAY_LINE }));
    }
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
      if (row) row.replaceChildren("Use the same sign-in you use in the app.");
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
          askSignIn(MESSAGES.unauthorized, "error");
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

    /**
     * Get Pro while signed out: the three sign-in buttons in the page's
     * message box. The plan waits in sessionStorage until the browser is back.
     */
    function askSignIn(text, tone) {
      const choice = signInChoice("pricing");
      say([el("p", { text: text }), choice], tone || "info");
      const first = choice.querySelector("button");
      if (first) first.focus();
    }

    /** After the sign-in: say who is signed in and let them continue, never charge silently. */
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
      const parts = ["Signed in as ", el("strong", { text: emailOf(state.session) }), ". "];
      if (isRelayAddress(state.session)) parts.push(el("br"), el("span", { "data-relay-note": "", text: RELAY_LINE }));
      parts.push(el("br"), go);
      say(parts, "info");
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
        askSignIn("Sign in to get " + planName(planId) + ". Use the same sign-in you use in the app.");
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
      else if (name === "sign_in") signIn(action, action.getAttribute("data-provider"));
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
        saySignInFailed();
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
    fillSignInSlot("account");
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
      return el("a", { class: "btn btn-secondary", href: url, rel: "noopener", text: text });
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
            el("a", { href: pricingHref(), text: "See plans" }),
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
      if (name === "sign_in") signIn(target, target.getAttribute("data-provider"));
      else if (name === "sign_out") signOut();
      else if (name === "portal") openPortal(target);
    });

    (async function boot() {
      const finished = await finishSignIn();
      if (!finished) {
        showSignedOut();
        saySignInFailed();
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
    fillSignInSlot("billing_done");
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
            el("a", { href: sub.pending_payment_url, rel: "noopener", text: "Confirm the payment" }),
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
      show("Thanks", "Sign in the way you did at checkout to see your plan.");
      if (signInBox) signInBox.hidden = false;
    }

    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
      if (!target) return;
      const name = target.getAttribute("data-action");
      if (name === "sign_in") signIn(target, target.getAttribute("data-provider"));
      else if (name === "sign_out") signOut();
    });

    (async function boot() {
      const finished = await finishSignIn();
      if (!finished) {
        askSignIn();
        saySignInFailed();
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
