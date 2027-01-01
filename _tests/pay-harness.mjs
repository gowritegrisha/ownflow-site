// What buy, withdraw and billing tests share: a temporary copy of the site, a
// fake supabase-js, a pretend billing server and headless Chrome.
//
// The pretend server follows the voice-app api's /v1/billing routes (terms,
// checkout, portal, status, withdraw, withdraw_form) and /v1/auth/admit. The fields it adds to the
// status answer (prices, price, refund_until, withdrawal) are what the site
// reads and the server does not send yet; without prices nothing is sold.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "./chrome.mjs";

export const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SESSION_KEY = "sb-vppwhrhiegiqijxupxvn-auth-token";
export const WORDS = {
  en: JSON.parse(fs.readFileSync(path.join(SITE, "billing/words.en.json"), "utf8")),
  es: JSON.parse(fs.readFileSync(path.join(SITE, "billing/words.es.json"), "utf8")),
};
/** A word as a page shows it. */
export const word = (key, params = {}, lang = "en") =>
  WORDS[lang][key].replace(/\{(\w+)\}/g, (m, name) => (name in params ? params[name] : m));

export const SESSION = { access_token: "stub-token", user: { email: "name@example.com", user_metadata: { full_name: "Ana Example" } } };
export const PRICES = [{ amount: 1800, currency: "eur" }, { amount: 1800, currency: "usd" }];
export const PRO = {
  plan_id: "pro", currency: "eur", status: "active", trial_end: null,
  current_period_end: "2027-01-14T10:00:00.000Z", cancel_at_period_end: false,
  pending_payment_url: null, scheduled_change: null,
};
const CODE = "1234567890";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const FAKE_SUPABASE = `
window.__sb = { calls: [] };
window.supabase = {
  createClient(url, key, options) {
    window.__sb.calls.push(["createClient", url, key, options.auth.flowType, options.auth.detectSessionInUrl]);
    const KEY = "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
    const signIn = (email, identity = {}) => localStorage.setItem(KEY, JSON.stringify({ access_token: "stub-token", user: { email, ...identity } }));
    return {
      auth: {
        async getSession() {
          if (window.__sb.holdSession) await new Promise(done => { window.__sb.finishSession = done; });
          return { data: { session: read() }, error: null };
        },
        async signInWithOAuth(args) { window.__sb.calls.push(["signInWithOAuth", args]); return { data: {}, error: null }; },
        async signInWithOtp(args) {
          window.__sb.calls.push(["signInWithOtp", args]);
          // A test may hold the answer back, or make this request fail.
          if (window.__sb.otpDelay) await new Promise((done) => setTimeout(done, window.__sb.otpDelay));
          if (window.__sb.otpError) return { data: {}, error: window.__sb.otpError };
          if (args.email.startsWith("limit@")) return { data: {}, error: { status: 429 } };
          // "stranger@" has no account. Asked to create none, Supabase Auth refuses it and sends nothing.
          const refused = args.email.startsWith("stranger@") && args.options.shouldCreateUser === false;
          return { data: {}, error: refused ? { status: 422, code: "otp_disabled" } : null };
        },
        async verifyOtp(args) {
          window.__sb.calls.push(["verifyOtp", args]);
          if (window.__sb.holdExchange) await new Promise(done => { window.__sb.finishExchange = done; });
          if (window.__sb.stallExchange) {
            const request = options.global?.fetch || fetch;
            try {
              const response = await request(location.origin + "/auth/v1/verify", { method: "POST" });
              await response.json();
            } catch (error) {
              window.__sb.fetchError = error.name;
              return { data: {}, error: { name: "AuthRetryableFetchError", status: 0 } };
            }
          }
          if (args.token_hash === "verified-email" && args.type === "email") {
            signIn("name@example.com");
            return { data: {}, error: null };
          }
          // "0000000000" stands for a connection that drops, as supabase-js reports one.
          if (args.token === "0000000000") return { data: {}, error: { name: "AuthRetryableFetchError", status: 0 } };
          if (args.token !== "${CODE}") return { data: {}, error: { status: 403 } };
          signIn(args.email);
          return { data: {}, error: null };
        },
        async exchangeCodeForSession(code) {
          window.__sb.calls.push(["exchangeCodeForSession", code, location.href]);
          if (code === "bad") return { data: {}, error: { message: "bad code" } };
          if (code === "relay") {
            localStorage.setItem(KEY, JSON.stringify({
              access_token: "relay-token", user: { email: "relay@example.com", app_metadata: { provider: "apple" } }
            }));
          } else if (code === "linked") {
            signIn("name@example.com", {
              last_sign_in_at: new Date().toISOString(),
              app_metadata: { provider: "google", providers: ["google", "apple"] },
            });
          } else signIn("name@example.com");
          return { data: {}, error: null };
        },
        async signOut() { window.__sb.calls.push(["signOut"]); localStorage.removeItem(KEY); return { error: null }; },
      },
    };
  },
};
`;

// Answers at once, a new answer for every widget.
const FAKE_TURNSTILE = `
window.__ts = { rendered: [], removed: [], options: [] };
window.turnstile = {
  render(node, options) {
    window.__ts.options.push(options);
    const id = window.__ts.rendered.push(options.sitekey);
    setTimeout(() => options.callback("captcha-answer-" + id), 50);
    return id;
  },
  remove(id) { window.__ts.removed.push(id); },
};
`;

const ANALYTICS_STUB = `
window.__events = [];
window.ownflowAnalytics = {
  capture(name, properties) {
    window.__events.push([name, properties]);
    fetch("/__event", { method: "POST", body: JSON.stringify([name, properties]), keepalive: true });
    return true;
  },
};
`;

/** billing.js with each `[pattern, text]` in place; each pattern has to be there exactly once. */
export function swapped(code, swaps) {
  return swaps.reduce((text, [from, to]) => {
    assert.equal((text.match(from) || []).length, 1, `billing.js: expected one ${from}`);
    return text.replace(from, to);
  }, code);
}

/** Sets the two switches, whichever way the repository has them: they change in the sale hour. */
export const switches = (salesOpen, maxOpen) => [
  [/sales_open: (?:false|true),/g, `sales_open: ${salesOpen},`],
  [/max_open: (?:false|true),/g, `max_open: ${maxOpen},`],
];

/** Sets the switch for new accounts by emailed code, whichever way the repository has it. */
const codeSignUp = (code, open) => code.replace(/code_sign_up_open: (?:false|true),/, `code_sign_up_open: ${open},`);

function copySite(dest, port, salesOpen, words, banner, captcha, maxOpen, codeSignUpOpen, providersOpen, testflight) {
  fs.cpSync(SITE, dest, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src);
      return src === SITE || !(base.startsWith(".") || base.startsWith("_") || base === "node_modules");
    },
  });
  const analytics = path.join(dest, "analytics.js");
  // With the banner on, PostHog's host is this server too: a test that presses "Allow" sends nothing outside.
  fs.writeFileSync(analytics, fs.readFileSync(analytics, "utf8")
    .replace(/posthog_key: "[^"]*",/, `posthog_key: "${banner ? "phc_test" : ""}",`)
    .replace(/posthog_api_host: "[^"]*",/, `posthog_api_host: "http://127.0.0.1:${port}/ph",`));
  const file = path.join(dest, "billing.js");
  const integrity = "sha384-" + crypto.createHash("sha384").update(FAKE_SUPABASE).digest("base64");
  const swaps = [
    [/api_base: "[^"]*",/g, `api_base: "http://127.0.0.1:${port}/api",`],
    [/supabase_js_src: "[^"]*",/g, `supabase_js_src: "http://127.0.0.1:${port}/sb/supabase.js",`],
    [/supabase_js_integrity: "[^"]*",/g, `supabase_js_integrity: "${integrity}",`],
    ...switches(salesOpen, maxOpen),
    [/providers_open: (?:false|true),/g, `providers_open: ${providersOpen},`],
    // Stripe's pages are pretend ones too, answered inside Chrome.
    [/stripe_domain: "stripe\.com",/g, `stripe_domain: "stripe.test",`],
    [/turnstile_site_key: "[^"]*",/g, `turnstile_site_key: "${captcha ? "test-site-key" : ""}",`],
  ];
  // With a key the widget is the pretend one. Without one the address stays as shipped, so that a test can see
  // that nothing asks Cloudflare for it.
  if (captcha) swaps.push([/turnstile_src: "[^"]*",/g, `turnstile_src: "http://127.0.0.1:${port}/ts/api.js",`]);
  if (testflight) swaps.push([/testflight_open: false,/g, "testflight_open: true,"], [/testflight_url: "",/g, `testflight_url: "${testflight}",`]);
  fs.writeFileSync(file, codeSignUp(swapped(fs.readFileSync(file, "utf8"), swaps), codeSignUpOpen));
  if (words) {
    for (const lang of ["en", "es"]) fs.writeFileSync(path.join(dest, `billing/words.${lang}.json`), JSON.stringify(words(lang, WORDS[lang])));
  }
}

/** What the pretend server holds; `reset` puts it back between tests. */
function freshState() {
  return {
    sales: true,
    sub: null,
    stale: false,
    terms_version: "2027-01-15.1",
    prices: PRICES,
    extra: {},
    /** "METHOD /route" → { status, code, message } or "down". */
    fail: {},
    delay: 0,
    /** "METHOD /route" → ms, for a route that is late on its own. */
    routeDelay: {},
    /** How late the sign-in library comes. */
    libraryDelay: 0,
    withdrawals: new Set(),
    /** Languages whose word file answers 404. */
    noWords: [],
    withdraw: { state: "withdrawn", plan_ended: true, last_day: "2027-01-14", refund_by: "2027-01-20", money_returned: false },
  };
}

const NAME_LINK = /:\/\/|www\.|[/<>@]/;

function answer(state, method, route, auth, body) {
  const error = (status, code, message = code) => ({ status, body: { error: { code, message } } });
  const failing = state.fail[`${method} ${route}`];
  if (failing) return error(failing.status, failing.code, failing.message);
  if (method === "POST" && route === "/sign-in-codes") {
    if (!state.code) return error(404, "sign_in_codes_off");
    state.challenge = body.challenge;
    return { status: 202, body: state.code };
  }
  if (method === "POST" && route === "/sign-in-codes/verify") {
    const challenge = crypto.createHash("sha256").update(Buffer.from(body.verifier, "hex")).digest("hex");
    if (challenge !== state.challenge || body.code_id !== state.code.code_id ||
        body.code !== CODE.slice(0, state.code.code_length)) return error(403, "code_refused");
    return { status: 200, body: { token_hash: "verified-email" } };
  }
  const open = route === "/billing/withdraw_form";
  if (!open && auth !== "Bearer stub-token" && auth !== "Bearer relay-token") return error(401, "unauthorized");
  const ok = (value) => ({ status: 200, body: value });
  switch (`${method} ${route}`) {
    case "POST /auth/admit":
      return ok({ user_id: "u1", cohort: "beta", membership: "active" });
    case "GET /billing/status":
      return ok({
        subscription: state.sub,
        trial_available: false,
        stale: state.stale,
        prices: state.prices,
        ...state.extra,
      });
    case "GET /billing/terms":
      return ok({ terms_version: state.terms_version });
    case "POST /billing/checkout": {
      if (!state.sales) return error(503, "billing_not_configured", "Payments aren't open");
      if (state.sub) return error(409, "subscription_exists");
      const consent = body.consent || {};
      if (consent.starts_now !== true || !consent.terms_version) return error(400, "consent_required");
      if (!state.terms_version) return error(503, "terms_unavailable");
      if (consent.terms_version !== state.terms_version) return error(409, "terms_outdated");
      return ok({ url: "https://checkout.stripe.test/c/1", trial_days: 0 });
    }
    case "POST /billing/portal":
      return ok({ url: "https://billing.stripe.test/p/1" });
    case "POST /billing/withdraw": {
      if (body.name !== undefined && (!body.name.trim() || NAME_LINK.test(body.name))) return error(400, "bad_request", "Invalid name");
      const first = !state.withdrawals.has(auth);
      state.withdrawals.add(auth);
      const w = state.withdraw;
      const none = w.state === "no_payment" || w.state === "late";
      return ok({
        ...w,
        state: first ? w.state : "already",
        received_at: "2027-01-02T09:30:00.000Z",
        refund_by: none ? null : w.refund_by,
        amount: none || w.amount === null ? null : { amount: 1800, currency: "eur" },
      });
    }
    case "POST /billing/withdraw_form":
      if (!body.name || NAME_LINK.test(body.name)) return error(400, "bad_request", "Invalid name");
      if (!/@/.test(body.account_email || "")) return error(400, "bad_request", "Invalid email");
      return ok({ received: true, received_at: "2027-01-02T09:30:00.000Z" });
    default:
      return error(404, "not_found", "Not found");
  }
}

/**
 * `words` swaps the copy's word files, for a layout check with text of a real length.
 * `banner` leaves the analytics question on, under a key of no project: nothing
 * loads unless a test presses "Allow", and what it then sends stays here.
 * `testflight` turns the iPhone beta's switch on, with that address.
 */
export async function setup({ salesOpen = true, words = null, banner = false, captcha = false, maxOpen = false, codeSignUpOpen = false, providersOpen = false, testflight = "" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-pay-site-"));
  const srv = { log: [], state: freshState() };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      const text = Buffer.concat(chunks).toString("utf8");
      if (url.pathname === "/auth/v1/verify") {
        // Hold the real browser request until the test sends a late success.
        srv.state.exchange = res;
        return;
      }
      if (url.pathname === "/__event") {
        srv.log.push({ event: JSON.parse(text) });
        res.writeHead(204).end();
        return;
      }
      if (url.pathname === "/sb/supabase.js") {
        srv.log.push({ method: req.method, path: url.pathname });
        setTimeout(() => res.writeHead(200, { "content-type": TYPES[".js"], "access-control-allow-origin": "*" }).end(FAKE_SUPABASE), srv.state.libraryDelay);
        return;
      }
      if (url.pathname === "/ts/api.js") {
        if (srv.state.checkUnavailable) return res.writeHead(503).end();
        srv.log.push({ method: req.method, path: url.pathname });
        res.writeHead(200, { "content-type": TYPES[".js"] }).end(FAKE_TURNSTILE);
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        const route = url.pathname.slice(4);
        const body = text ? JSON.parse(text) : {};
        const auth = req.headers.authorization || null;
        srv.log.push({ method: req.method, path: url.pathname, route, auth, body, plans: req.headers["x-ownflow-plans"] });
        if (srv.state.fail[`${req.method} ${route}`] === "down") {
          req.socket.destroy();
          return;
        }
        const out = answer(srv.state, req.method, route, auth, body);
        const late = srv.state.routeDelay[`${req.method} ${route}`] ?? srv.state.delay;
        setTimeout(() => res.writeHead(out.status, { "content-type": "application/json" }).end(JSON.stringify(out.body)), late);
        return;
      }
      let file = path.join(root, decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html");
      if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
      srv.log.push({ method: req.method, path: url.pathname });
      const gone = srv.state.noWords.some((lang) => url.pathname.endsWith(`/billing/words.${lang}.json`));
      if (gone || !file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  copySite(root, port, salesOpen, words, banner, captcha, maxOpen, codeSignUpOpen, providersOpen, testflight);
  const base = `http://127.0.0.1:${port}`;
  const chrome = await launchChrome("ownflow-pay-chrome-");
  const page = chrome.page;
  const stripePages = [];
  // What the page asked Cloudflare for. Each request is refused inside Chrome, so none leaves the machine.
  const cloudflare = [];
  await page.send("Fetch.enable", {
    patterns: [{ urlPattern: "https://*.stripe.test/*" }, { urlPattern: "https://challenges.cloudflare.com/*" }],
  });
  page.listeners.add((msg) => {
    if (msg.method !== "Fetch.requestPaused") return;
    if (msg.params.request.url.startsWith("https://challenges.cloudflare.com/")) {
      cloudflare.push(msg.params.request.url);
      page.send("Fetch.failRequest", { requestId: msg.params.requestId, errorReason: "BlockedByClient" });
      return;
    }
    stripePages.push(msg.params.request.url);
    page.send("Fetch.fulfillRequest", {
      requestId: msg.params.requestId,
      responseCode: 200,
      responseHeaders: [{ name: "content-type", value: "text/html" }],
      body: Buffer.from("<!doctype html><title>stripe</title><p>stripe</p>").toString("base64"),
    });
  });

  let scriptId = null;
  let clockScript = null;

  const t = {
    page,
    base,
    srv,
    stripePages,
    cloudflare,
    async fresh({ session = null, timezone = "Europe/Madrid", language = "en-GB", width = 1280, height = 900, theme = "light" } = {}) {
      await page.open("about:blank");
      await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
      await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
      await page.send("Emulation.setTimezoneOverride", { timezoneId: timezone });
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
      if (scriptId) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptId });
      if (clockScript) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: clockScript });
      clockScript = null;
      const seed = session
        ? `try { if (!sessionStorage.getItem("__seeded")) { sessionStorage.setItem("__seeded", "1"); localStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(JSON.stringify(session))}); } } catch (e) {}`
        : "";
      const added = await page.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `Object.defineProperty(Navigator.prototype, "language", { get: () => ${JSON.stringify(language)} });\n${seed}\n${ANALYTICS_STUB}`,
      });
      scriptId = added.identifier;
      srv.log.length = 0;
      srv.state = freshState();
      stripePages.length = 0;
      cloudflare.length = 0;
      page.problems.length = 0;
    },
    /** Until the next `fresh`, the page's clock reads `iso`. */
    async clock(iso) {
      const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `{ const Real = Date; const at = ${Date.parse(iso)}; globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }; }`,
      });
      clockScript = identifier;
    },
    async open(name) {
      await page.open(`${base}/${name}`);
      assert.ok(await page.until("document.body.hasAttribute('data-billing-ready')"), `${name} started`);
    },
    // Chrome reports the explicit off response as a failed resource load.
    codeOffLog: "Failed to load resource: the server responded with a status of 404 (Not Found) " + base + "/api/sign-in-codes",
    calls: (route) => srv.log.filter((r) => r.route && (!route || r.route === route)),
    events: () => srv.log.filter((r) => r.event).map((r) => r.event),
    /** What a person sees of the element, or "" when it is hidden or absent. */
    text: (selector) =>
      page.js(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((n) => n.checkVisibility()).map((n) => n.innerText).join("\\n")`),
    visible: (selector) =>
      page.js(`[...document.querySelectorAll(${JSON.stringify(selector)})].some((n) => n.checkVisibility())`),
    async sees(part, selector = "main") {
      const found = await page.until(`document.querySelector(${JSON.stringify(selector)}).innerText.includes(${JSON.stringify(part)})`);
      assert.ok(found, `"${part}" in ${selector}: ${await t.text(selector)}`);
    },
    click: (selector) => page.js(`document.querySelector(${JSON.stringify(selector)}).click()`),
    type: (selector, value) =>
      page.js(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); n.value = ${JSON.stringify(value)}; n.dispatchEvent(new Event("input", { bubbles: true })); })()`),
    async key(name) {
      const keys = { Tab: [9, ""], Enter: [13, "\r"], Space: [32, " "] };
      const [code, chars] = keys[name];
      const event = { key: name === "Space" ? " " : name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code };
      await page.send("Input.dispatchKeyEvent", { type: chars ? "keyDown" : "rawKeyDown", ...event, text: chars });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    },
    /** Tabs until the element has the focus. */
    async tabTo(selector) {
      for (let i = 0; i < 60; i += 1) {
        if (await page.js(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`)) return;
        await t.key("Tab");
      }
      assert.fail(`${selector} is not reachable by Tab`);
    },
    async fits(label) {
      const size = await page.js("[document.documentElement.scrollWidth, document.documentElement.clientWidth]");
      assert.ok(size[0] <= size[1], `${label}: ${size[0]} > ${size[1]}`);
    },
    async close() {
      await chrome.close();
      server.closeAllConnections();
      server.close();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
  return t;
}
