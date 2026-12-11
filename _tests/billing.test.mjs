// Tests for billing.js (pricing, /account, /billing/done) in headless Chrome.
// Run from the repo root:
//
//   node --test _tests/billing.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH overrides the macOS
// default); without Chrome every test is skipped.
//
// The site is a temporary copy served from 127.0.0.1, with extensionless
// paths like GitHub Pages (/pricing serves pricing.html). In that copy:
// - analytics.js has no key, so PostHog never loads; a test may put a stub
//   window.ownflowAnalytics in the page to see what billing.js sends.
// - supabase-js is a fake served at /sb/supabase.js, with its own integrity
//   hash, so the SRI path is exercised. Google is never opened.
// - api_base is /api on the same server. Most tests answer from a stub table.
//   The "production" test forwards /api to the real api function with
//   Origin https://ownflow.ai and a fake token, and expects 401 handled.
//   Set OWNFLOW_OFFLINE=1 to skip it.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROD_API = "https://vppwhrhiegiqijxupxvn.supabase.co/functions/v1/api/v1";
const SESSION_KEY = "sb-vppwhrhiegiqijxupxvn-auth-token";
const OFFLINE = process.env.OWNFLOW_OFFLINE === "1";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const FAKE_SUPABASE = `
window.__sb = { calls: [] };
window.supabase = {
  createClient(url, key, options) {
    window.__sb.calls.push(["createClient", url, key, options.auth.flowType, options.auth.detectSessionInUrl]);
    const KEY = "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
    return {
      auth: {
        async getSession() { return { data: { session: read() }, error: null }; },
        async signInWithOAuth(args) { window.__sb.calls.push(["signInWithOAuth", args]); return { data: {}, error: null }; },
        async exchangeCodeForSession(code) {
          window.__sb.calls.push(["exchangeCodeForSession", code, location.href]);
          if (code === "bad") return { data: {}, error: { message: "bad code" } };
          localStorage.setItem(KEY, JSON.stringify({ access_token: "stub-token", user: { email: "name@example.com" } }));
          return { data: {}, error: null };
        },
        async signOut() { window.__sb.calls.push(["signOut"]); localStorage.removeItem(KEY); return { error: null }; },
      },
    };
  },
};
`;

const SB_CALLS = "(window.__sb ? window.__sb.calls : [])";
// The provider buttons the page shows, in order (billing.js PROVIDERS).
const PROVIDERS_SHOWN = "[...document.querySelectorAll('[data-sign-in-choice] [data-provider]')].map((b) => b.getAttribute('data-provider'))";
// What each provider button sends: its provider, the page as redirectTo, and
// scopes for Google only (Supabase asks Apple and GitHub for its defaults).
const EXPECTED_SIGN_INS = (base, pagePath) => [
  { provider: "apple", options: { redirectTo: base + pagePath } },
  { provider: "google", options: { redirectTo: base + pagePath, scopes: "openid email profile" } },
  { provider: "github", options: { redirectTo: base + pagePath } },
];
const MESSAGE = "(document.querySelector('[data-billing-message]:not([hidden])')?.textContent || '')";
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

// For the /on/ copy, where analytics.js is switched on and the visitor has
// allowed it: a stand-in for PostHog's script that records every call with
// the address the page had at that moment.
const FAKE_POSTHOG = `
window.__ph = [];
window.posthog = {
  __loaded: false,
  init(key, config) {
    window.__ph.push(["init", location.href]);
    this.__loaded = true;
    if (config.loaded) config.loaded(this);
    if (config.capture_pageview) setTimeout(() => this.capture("$pageview", {}), 1);
  },
  capture(name, properties) { window.__ph.push(["capture", location.href, name, properties || {}, document.referrer]); },
  register_for_session(properties) { window.__ph.push(["register_for_session", location.href, properties]); },
  opt_out_capturing() {},
  set_config() {},
};
`;
const CONSENT_VERSION = Number(/const CONSENT_VERSION = (\d+);/.exec(fs.readFileSync(path.join(SITE, "analytics.js"), "utf8"))[1]);

const TRIALING_PRO = {
  plan_id: "pro",
  currency: "eur",
  status: "trialing",
  trial_end: "2026-12-06T10:00:00.000Z",
  current_period_end: "2026-12-06T10:00:00.000Z",
  cancel_at_period_end: false,
  pending_payment_url: null,
  scheduled_change: null,
};

function copySite(dest, port) {
  fs.cpSync(SITE, dest, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src);
      return src === SITE || !(base.startsWith(".") || base.startsWith("_") || base === "node_modules");
    },
  });
  const analytics = path.join(dest, "analytics.js");
  fs.writeFileSync(analytics, fs.readFileSync(analytics, "utf8").replace(/posthog_key: "[^"]*",/, 'posthog_key: "",'));
  const file = path.join(dest, "billing.js");
  let text = fs.readFileSync(file, "utf8");
  const integrity = "sha384-" + crypto.createHash("sha384").update(FAKE_SUPABASE).digest("base64");
  const swaps = [
    [/api_base: "[^"]*",/g, `api_base: "http://127.0.0.1:${port}/api",`],
    [/supabase_js_src: "[^"]*",/g, `supabase_js_src: "http://127.0.0.1:${port}/sb/supabase.js",`],
    [/supabase_js_integrity: "[^"]*",/g, `supabase_js_integrity: "${integrity}",`],
  ];
  for (const [from, to] of swaps) {
    assert.equal((text.match(from) || []).length, 1, `billing.js: expected one ${from}`);
    text = text.replace(from, to);
  }
  fs.writeFileSync(file, text);
}

// The same copy with analytics.js switched on and pointed at this server's
// /ph, served under /on/.
function copySiteWithAnalytics(dest, port) {
  copySite(dest, port);
  const file = path.join(dest, "analytics.js");
  let text = fs.readFileSync(file, "utf8");
  const swaps = [
    [/posthog_key: "[^"]*",/g, 'posthog_key: "phc_test_key",'],
    [/posthog_api_host: "https:\/\/eu\.i\.posthog\.com",/g, `posthog_api_host: "http://127.0.0.1:${port}/ph",`],
  ];
  for (const [from, to] of swaps) {
    assert.equal((text.match(from) || []).length, 1, `analytics.js: expected one ${from}`);
    text = text.replace(from, to);
  }
  fs.writeFileSync(file, text);
}

function startServer(getRoot) {
  const log = [];
  const state = { mode: "stub", stub: {}, prodRoutes: new Set() };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const url = new URL(req.url, "http://x");
      const body = Buffer.concat(chunks).toString("utf8");
      if (url.pathname === "/__event") {
        log.push({ event: JSON.parse(body) });
        res.writeHead(204);
        res.end();
        return;
      }
      if (url.pathname.startsWith("/ph/")) {
        log.push({ method: req.method, path: url.pathname + url.search, referer: req.headers.referer || "", body });
        if (url.pathname === "/ph/static/array.js") {
          res.writeHead(200, { "content-type": TYPES[".js"], "access-control-allow-origin": "*" });
          res.end(FAKE_POSTHOG);
        } else {
          res.writeHead(204, { "access-control-allow-origin": "*" });
          res.end();
        }
        return;
      }
      if (url.pathname === "/sb/supabase.js") {
        log.push({ method: req.method, path: url.pathname });
        res.writeHead(200, { "content-type": TYPES[".js"], "access-control-allow-origin": "*" });
        res.end(FAKE_SUPABASE);
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        const route = url.pathname.slice(4);
        log.push({ method: req.method, path: url.pathname, auth: req.headers.authorization || null, body });
        if (state.mode === "prod" || state.prodRoutes.has(`${req.method} ${route}`)) {
          try {
            const upstream = await fetch(PROD_API + route, {
              method: req.method,
              headers: {
                origin: "https://ownflow.ai",
                ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}),
                ...(req.headers["content-type"] ? { "content-type": req.headers["content-type"] } : {}),
              },
              body: req.method === "GET" ? undefined : body,
            });
            log.push({ upstream: upstream.status, cors: upstream.headers.get("access-control-allow-origin") });
            res.writeHead(upstream.status, { "content-type": "application/json" });
            res.end(await upstream.text());
          } catch (e) {
            res.writeHead(502);
            res.end();
          }
          return;
        }
        let answer = state.stub[`${req.method} ${route}`];
        if (Array.isArray(answer)) answer = answer.length > 1 ? answer.shift() : answer[0];
        answer = answer || { status: 404, body: { error: { code: "not_found", message: "Not found" } } };
        res.writeHead(answer.status, { "content-type": "application/json" });
        res.end(JSON.stringify(answer.body));
        return;
      }
      const root = getRoot();
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
      let file = path.join(root, rel);
      if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
      log.push({ method: req.method, path: url.pathname });
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ server, log, state, port: server.address().port }))
  );
}

// Every page and text file GitHub Pages publishes, as paths from the repo
// root. Folders starting with "_" or "." aren't published, and fonts/ holds
// only the fonts' licenses.
function publishedTextFiles(rel = "") {
  return fs.readdirSync(path.join(SITE, rel), { withFileTypes: true }).flatMap((entry) => {
    if (/^[._]/.test(entry.name) || (!rel && entry.name === "fonts")) return [];
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return publishedTextFiles(name);
    return /\.(html|txt)$/.test(entry.name) ? [name] : [];
  });
}

/** Each line of the published pages and text files that matches `re`, as "file:line: text". */
function publishedLinesMatching(re) {
  return publishedTextFiles().flatMap((file) =>
    fs
      .readFileSync(path.join(SITE, file), "utf8")
      .split("\n")
      .flatMap((line, i) => (re.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 140)}`] : []))
  );
}

// These read files only, so they run without Chrome.
describe("one paid plan, in the files", () => {
  test("no published page or text file sells a trial", () => {
    const files = publishedTextFiles();
    for (const file of ["pricing.html", "download.html", "meetings.html", "llms.txt", "llms-full.txt", "billing/done.html"]) {
      assert.ok(files.includes(file), `${file} is checked`);
    }
    // The no-card Pro trial comes back once the published Mac app can start it.
    assert.deepEqual(publishedLinesMatching(/\btrials?\b|try pro free|meeting hours or 7 days/i), []);
  });

  test("no published page or text file offers Business, €30 or $30", () => {
    // The ticket's second grep, on every published page, so a page that
    // merges later with Business in it fails here. \b leaves the
    // BusinessApplication category in index.html's structured data alone.
    assert.deepEqual(publishedLinesMatching(/\bbusiness\b|€30|\$30/i), []);
  });

  test("billing.js sells Pro only and never calls change_plan", () => {
    const code = fs
      .readFileSync(path.join(SITE, "billing.js"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /change_plan|€30|\$30/);
    // The one place left: the alias that reads an older ?plan=business, or a
    // subscription still reported as business, as Pro.
    assert.deepEqual(
      code.split("\n").filter((l) => /business/i.test(l)).map((l) => l.trim()),
      ['const PLAN_ALIASES = { business: "pro" };']
    );
  });

  test("llms-full.txt's pricing section says what the pricing page says", () => {
    const html = fs.readFileSync(path.join(SITE, "pricing.html"), "utf8");
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    const full = fs.readFileSync(path.join(SITE, "llms-full.txt"), "utf8");
    const start = full.indexOf("Source: https://ownflow.ai/pricing.html");
    assert.ok(start > 0, "llms-full.txt has a pricing section");
    const end = full.indexOf("\n---\n", start);
    const section = full.slice(start, end > 0 ? end : undefined);
    const text = (s) => s.replace(/<small>/g, ", ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    const lines = (re, from = main) => [...from.matchAll(re)].map((m) => text(m[1]));
    // The section's "## " blocks, by heading.
    const blocks = Object.fromEntries(
      section.split(/^## /m).slice(1).map((block) => [block.slice(0, block.indexOf("\n")), block])
    );
    assert.deepEqual(Object.keys(blocks), ["Free", "Pro", "Compare plans", "Questions"], "two plans, as on the page");

    // Each card: its line, its hours and exactly its list of features, under its own heading.
    const cards = main.split('<li data-plan-card="').slice(1);
    assert.equal(cards.length, 2);
    for (const card of cards) {
      const [name] = lines(/<h2>([\s\S]*?)<\/h2>/g, card);
      const block = blocks[name] || "";
      for (const line of [...lines(/<div class="plan-head">[\s\S]*?<p>([\s\S]*?)<\/p>/g, card), ...lines(/<p class="hours">([\s\S]*?)<\/p>/g, card)]) {
        assert.ok(block.includes(`\n${line}\n`), `${name}: "${line}"`);
      }
      assert.deepEqual(
        [...block.matchAll(/^- (.+)$/gm)].map((m) => m[1]),
        lines(/<li>([\s\S]*?)<\/li>/g, card.slice(card.indexOf('<ul class="feat">'), card.indexOf("</ul>", card.indexOf('<ul class="feat">')))),
        `${name}: the same features`
      );
    }

    // The table, row by row, and the questions.
    const header = lines(/<th scope="col">([\s\S]*?)<\/th>/g).slice(1);
    assert.ok(blocks["Compare plans"].includes(`|  | ${header.join(" | ")} |\n`), "table header");
    for (const row of lines(/<th scope="row">([\s\S]*?)<\/th>/g)) {
      assert.match(blocks["Compare plans"], new RegExp(`^\\| ${row.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\|( [^|]+ \\|){${header.length}}$`, "m"), `row "${row}"`);
    }
    const wanted = [
      ...lines(/<div class="page-head wide">[\s\S]*?<p>([\s\S]*?)<\/p>/g),
      ...lines(/<summary>([\s\S]*?)<\/summary>/g).map((q) => `### ${q}`),
      ...lines(/<div class="plans-note wide">\s*<p>([\s\S]*?)<\/p>/g),
    ];
    const missing = wanted.filter((line) => !section.includes(line));
    assert.deepEqual(missing, [], "the intro, the note and every question of the page are in llms-full.txt");

    // And nothing extra: each line of the section, each table cell but Yes and
    // No, is text the page shows (its main part or the footer's line), so
    // llms-full.txt can't say more than the page.
    const pageText = text(html.slice(html.indexOf("<main"), html.indexOf("</footer>")));
    const extra = section
      .split("\n")
      .slice(1)
      .map((line) => line.trim())
      .filter((line) => line && !/^\|(-{3}\|)+$/.test(line))
      .flatMap((line) => (line.startsWith("|") ? line.split("|").map((cell) => cell.trim()).filter((cell) => cell && cell !== "Yes" && cell !== "No") : [line]))
      .map((line) => line.replace(/^#+ /, "").replace(/^- /, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))
      .filter((line) => !pageText.includes(line));
    assert.deepEqual(extra, [], "every line of llms-full.txt's pricing section is on the page");
  });
});

describe("billing.js", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let chrome;
  let page;
  let srv;
  let root;
  let base;
  const stripePages = [];

  before(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-billing-site-"));
    srv = await startServer(() => root);
    copySite(root, srv.port);
    copySiteWithAnalytics(path.join(root, "on"), srv.port);
    base = `http://127.0.0.1:${srv.port}`;
    chrome = await launchChrome("ownflow-billing-chrome-");
    page = chrome.page;
    // Stripe's pages are answered here, so a redirect to Checkout or the
    // portal is seen without leaving the Mac.
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://*.stripe.test/*" }] });
    page.listeners.add((msg) => {
      if (msg.method !== "Fetch.requestPaused") return;
      stripePages.push(msg.params.request.url);
      page.send("Fetch.fulfillRequest", {
        requestId: msg.params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: "content-type", value: "text/html" }],
        body: Buffer.from("<!doctype html><title>stripe</title><p>stripe</p>").toString("base64"),
      });
    });
  });

  after(async () => {
    await chrome?.close();
    srv?.server.closeAllConnections();
    srv?.server.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  async function fresh({ timezone = "Europe/Madrid", session = null, analytics = false } = {}) {
    await page.open("about:blank");
    await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
    await page.send("Emulation.setTimezoneOverride", { timezoneId: timezone });
    if (fresh.scriptId) {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: fresh.scriptId });
      fresh.scriptId = null;
    }
    const setup = [];
    if (session) {
      setup.push(
        `try { if (!sessionStorage.getItem("__seeded")) { sessionStorage.setItem("__seeded", "1"); localStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(JSON.stringify(session))}); } } catch (e) {}`
      );
    }
    if (analytics) setup.push(ANALYTICS_STUB);
    if (setup.length) {
      const added = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: setup.join("\n") });
      fresh.scriptId = added.identifier;
    }
    srv.log.length = 0;
    srv.state.mode = "stub";
    srv.state.stub = {};
    srv.state.prodRoutes = new Set();
    stripePages.length = 0;
    page.problems.length = 0;
  }

  const SESSION = { access_token: "stub-token", user: { email: "name@example.com" } };
  const apiCalls = () => srv.log.filter((r) => r.path && r.path.startsWith("/api/"));

  /**
   * Opens `pageUrl` signed out once per provider, waits for the choice inside
   * `scope` (after `reveal` runs, if given), clicks that provider's button and
   * returns what each click passed to signInWithOAuth, in the page's order.
   */
  async function signInEachProvider(pageUrl, scope, reveal) {
    const sent = [];
    for (const id of ["apple", "google", "github"]) {
      await fresh();
      await page.open(base + pageUrl);
      if (reveal) await page.js(reveal);
      assert.ok(await page.until(`document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")}).length === 3`), `${pageUrl}: three buttons`);
      assert.deepEqual(await page.js(PROVIDERS_SHOWN), ["apple", "google", "github"], `${pageUrl}: Apple, Google, GitHub`);
      await page.js(`document.querySelector(${JSON.stringify(scope + " [data-provider=" + id + "]")}).click()`);
      assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`), `${pageUrl}: ${id} started`);
      const calls = (await page.js(SB_CALLS)).filter((c) => c[0] === "signInWithOAuth");
      assert.equal(calls.length, 1, `${pageUrl}: one sign-in per click`);
      sent.push(calls[0][1]);
      assert.deepEqual(apiCalls(), [], `${pageUrl}: no billing call before the sign-in`);
    }
    return sent;
  }

  // Each page that offers sign-in, and how its choice is reached.
  const SIGN_IN_PAGES = [
    { place: "pricing", url: "/pricing", path: "/pricing", scope: "[data-billing-message]", reveal: "document.querySelector('[data-checkout=pro]').click()" },
    { place: "account", url: "/account", path: "/account", scope: "[data-account-signed-out]" },
    { place: "billing_done", url: "/billing/done", path: "/billing/done", scope: "[data-done-sign-in]" },
  ];

  test("sign-in: every prompt shows Continue with Apple, Google and GitHub alike, none of them filled, with inline marks", async () => {
    for (const { place, url, scope, reveal } of SIGN_IN_PAGES) {
      await fresh();
      await page.open(base + url);
      if (reveal) await page.js(reveal);
      assert.ok(await page.until(`document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")}).length === 3`), `${place}: three buttons`);
      const buttons = await page.js(`[...document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")})].map((b) => {
        const box = b.getBoundingClientRect();
        const mark = b.querySelector('svg');
        return {
          text: b.textContent,
          cls: b.className,
          action: b.getAttribute('data-action'),
          cta: b.getAttribute('data-cta-id'),
          type: b.getAttribute('type'),
          mark: !!mark && mark.getAttribute('aria-hidden') === 'true' && Math.round(mark.getBoundingClientRect().width),
          size: [Math.round(box.width), Math.round(box.height)],
        };
      })`);
      assert.deepEqual(
        buttons.map((b) => [b.text, b.cls, b.action, b.cta, b.type, b.mark]),
        [
          ["Continue with Apple", "btn btn-secondary btn-provider", "sign_in", `${place}-sign_in_apple`, "button", 16],
          ["Continue with Google", "btn btn-secondary btn-provider", "sign_in", `${place}-sign_in_google`, "button", 16],
          ["Continue with GitHub", "btn btn-secondary btn-provider", "sign_in", `${place}-sign_in_github`, "button", 16],
        ],
        `${place}: labels, order, style and CTA ids`
      );
      assert.equal(new Set(buttons.map((b) => b.size.join("x"))).size, 1, `${place}: one size: ${JSON.stringify(buttons.map((b) => b.size))}`);
      assert.deepEqual(
        await page.js(`[...document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")})].map((b) => getComputedStyle(b).backgroundColor)`),
        ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(255, 255, 255)"],
        `${place}: white fill, as Apple's outlined style and Google's light theme`
      );
      assert.equal(
        await page.js("document.querySelector('main').querySelectorAll('p div, p p, p [data-sign-in-choice]').length"),
        0,
        `${place}: no block inside a <p>`
      );
      assert.ok(buttons[0].size[1] >= 40, `${place}: the site's control height`);
      assert.equal(
        await page.js(`document.querySelector(${JSON.stringify(scope + " [data-sign-in-choice] .fine")}).textContent`),
        "Use the same sign-in each time. A different email address makes a separate account.",
        `${place}: the line under the buttons`
      );
      assert.doesNotMatch(await page.js("document.querySelector('main').textContent"), /Sign in with Google|Google account/, `${place}: no Google-only line`);
      const foreign = await page.js(
        "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin))"
      );
      assert.deepEqual(foreign, [], `${place}: the marks fetch nothing`);
      assert.deepEqual(page.problems, [], `${place}: no console problems`);
    }
  });

  test("sign-in: on pricing each provider sends its own id and comes back to /pricing", async () => {
    const pricing = SIGN_IN_PAGES[0];
    assert.deepEqual(await signInEachProvider(pricing.url, pricing.scope, pricing.reveal), EXPECTED_SIGN_INS(base, "/pricing"));
  });

  test("sign-in: a hostile query or fragment never reaches redirectTo", async () => {
    // A change that forwards the query, the fragment or a next/redirect_to
    // value would send the browser off ownflow.ai after the sign-in.
    const HOSTILE = "?next=https://evil.example&redirect_to=//evil.example#redirect_to=https://evil.example";
    for (const { url, path: pagePath, scope, reveal } of SIGN_IN_PAGES) {
      assert.deepEqual(await signInEachProvider(url + HOSTILE, scope, reveal), EXPECTED_SIGN_INS(base, pagePath), `${url}: redirectTo is the page`);
    }
  });

  test("sign-in: a GitHub return with an error says how to fix it; others get the plain retry line", async () => {
    const FAILED = "Sign-in didn't finish. Try again.";
    const GITHUB_HINT = "If you used GitHub, verify your email on GitHub, or pick another sign-in.";
    const returns = [
      ["github", "?error=server_error&error_description=Unverified+email", `${FAILED} ${GITHUB_HINT}`],
      ["github", "#error=server_error&error_code=unexpected_failure&error_description=Unverified+email", `${FAILED} ${GITHUB_HINT}`],
      ["apple", "#error=access_denied&error_description=cancelled", FAILED],
      ["google", "?code=bad", FAILED],
    ];
    for (const { url, scope, reveal } of SIGN_IN_PAGES) {
      for (const [id, back, said] of returns) {
        await fresh();
        await page.open(base + url);
        if (reveal) await page.js(reveal);
        assert.ok(await page.until(`document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")}).length === 3`));
        await page.js(`document.querySelector(${JSON.stringify(scope + " [data-provider=" + id + "]")}).click()`);
        assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`));
        assert.equal(await page.js("sessionStorage.getItem('ownflow_sign_in_provider')"), id, `${url}: the click is remembered`);
        // Through about:blank: a fragment-only change on the same page would
        // be a same-document navigation with no load event.
        await page.open("about:blank");
        await page.open(base + url + back);
        assert.ok(await page.until(`${MESSAGE} === ${JSON.stringify(said)}`), `${url} ${id} ${back}: ${await page.js(MESSAGE)}`);
        assert.equal(await page.js("location.search + location.hash"), "", `${url}: the error left the address`);
        assert.equal(await page.js("sessionStorage.getItem('ownflow_sign_in_provider')"), null, `${url}: forgotten once back`);
        assert.deepEqual(apiCalls(), [], `${url}: no billing call`);
      }
    }
  });

  test("sign-in: a Hide My Email address is named next to 'Signed in as', and an ordinary one isn't", async () => {
    const RELAY = { access_token: "stub-token", user: { email: "x7k2p9@privaterelay.appleid.com" } };
    const LINE = "This is an Apple Hide My Email address. If you sign in to the app another way, this is a separate account.";
    const NOTE = "[...document.querySelectorAll('[data-relay-note]')].map((n) => n.textContent)";
    for (const [session, want] of [[RELAY, [LINE]], [SESSION, []]]) {
      const who = session.user.email;
      // /account and /billing/done: under the signed-in line.
      for (const url of ["/account", "/billing/done"]) {
        await fresh({ session });
        srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: TRIALING_PRO, trial_available: false, stale: false } };
        await page.open(base + url);
        assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), `${url}: signed-in line`);
        assert.deepEqual(await page.js(NOTE), want, `${url} ${who}`);
      }
      // Pricing: in the message, before Continue to checkout, and not twice.
      await fresh({ session });
      srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: false, stale: false } };
      await page.open(`${base}/pricing`);
      await page.js("sessionStorage.setItem('ownflow_pending_checkout', JSON.stringify({ plan_id: 'pro', currency: 'eur' }))");
      await page.reload();
      assert.ok(await page.until("document.querySelector('[data-action=continue_checkout]')"), "continue offered");
      assert.deepEqual(await page.js(NOTE), want, `pricing ${who}`);
      if (want.length) {
        assert.ok(
          await page.js("!!(document.querySelector('[data-billing-message] [data-relay-note]').compareDocumentPosition(document.querySelector('[data-action=continue_checkout]')) & Node.DOCUMENT_POSITION_FOLLOWING)"),
          "the line comes before the button"
        );
      }
    }
  });

  test("sign-in: an unknown provider id starts nothing", async () => {
    await fresh();
    await page.open(`${base}/account`);
    assert.ok(await page.until("document.querySelectorAll('[data-provider]').length === 3"));
    await page.js("const b = document.querySelector('[data-provider=github]'); b.setAttribute('data-provider', 'gitlab'); b.click();");
    assert.ok(await page.until(`${MESSAGE}.includes("Sign-in didn't finish")`), "says it didn't start");
    assert.deepEqual((await page.js(SB_CALLS)).filter((c) => c[0] === "signInWithOAuth"), []);
  });

  test("sign-in with analytics allowed: the clicks send only CTA ids, and no code, state or token reaches PostHog", async () => {
    const CODE = "secretcode123";
    const STATE = "secretstate456";
    for (const { place, url, scope, reveal } of SIGN_IN_PAGES) {
      await fresh();
      srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: TRIALING_PRO, trial_available: false, stale: false } };
      await page.open(`${base}/on/terms.html`);
      await page.js(
        `localStorage.setItem('ownflow_analytics_consent', JSON.stringify({ choice: 'granted', version: ${CONSENT_VERSION}, saved_at: new Date().toISOString() }))`
      );
      await page.open(`${base}/on${url}`);
      if (reveal) await page.js(reveal);
      assert.ok(await page.until(`document.querySelectorAll(${JSON.stringify(scope + " [data-provider]")}).length === 3`), `${place}: three buttons`);
      assert.ok(await page.until("(window.__ph || []).some((c) => c[0] === 'init')"), `${place}: PostHog started`);
      for (const id of ["apple", "google", "github"]) {
        await page.js(`document.querySelector(${JSON.stringify(scope + " [data-provider=" + id + "]")}).click()`);
      }
      assert.ok(await page.until(`${SB_CALLS}.filter((c) => c[0] === "signInWithOAuth").length === 3`), `${place}: three sign-ins started`);
      assert.deepEqual(
        (await page.js("window.__ph")).filter((c) => c[0] === "capture" && c[2] === "cta_click" && /-sign_in_/.test(c[3].cta_id)).map((c) => c[3]),
        ["apple", "google", "github"].map((id) => ({ cta_id: `${place}-sign_in_${id}` })),
        `${place}: one cta_click per button, with its CTA id and nothing else`
      );
      const before = JSON.stringify(await page.js("window.__ph"));

      // Back from the provider with a code (and a state, which Supabase doesn't
      // send but another flow might). On pricing the plan waits for a click.
      if (place === "pricing") {
        srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: false, stale: false } };
      }
      await page.open(`${base}/on${url}?code=${CODE}&state=${STATE}`);
      assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "exchangeCodeForSession")`), `${place}: code exchanged`);
      assert.equal((await page.js(SB_CALLS)).find((c) => c[0] === "exchangeCodeForSession")[1], CODE);
      assert.ok(await page.until("(window.__ph || []).some((c) => c[2] === '$pageview')"), `${place}: page view`);
      if (place === "pricing") {
        assert.ok(await page.until("document.querySelector('[data-action=continue_checkout]')"), "signed in, continue offered");
      } else if (place === "billing_done") {
        assert.ok(await page.until("(window.__ph || []).some((c) => c[2] === 'checkout_done')", 8000), "checkout_done sent");
      } else {
        assert.ok(await page.until("!document.querySelector('[data-account-signed-in]').hidden"), "signed in");
      }
      const after = JSON.stringify(await page.js("window.__ph"));
      assert.equal(await page.js("location.search"), "", `${place}: the address is clean`);
      const toPostHog = srv.log.filter((r) => r.path && r.path.startsWith("/ph/")).map((r) => `${r.path} ${r.referer} ${r.body}`).join("\n");
      for (const secret of [CODE, STATE, "stub-token", "access_token"]) {
        for (const [label, text] of [["calls before", before], ["calls after", after], ["requests to PostHog", toPostHog]]) {
          assert.ok(!text.includes(secret), `${place}: ${label} hold ${secret}`);
        }
      }
    }
  });

  test("pricing: a checkout that meets an expired sign-in offers the three buttons again", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: false, stale: false } };
    srv.state.stub["POST /billing/checkout"] = { status: 401, body: { error: { code: "unauthorized", message: "x" } } };
    await page.open(`${base}/pricing`);
    assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), "signed-in line");
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${MESSAGE}.includes("sign-in has expired")`), "401 explained");
    assert.deepEqual(await page.js(PROVIDERS_SHOWN), ["apple", "google", "github"]);
    assert.deepEqual(JSON.parse(await page.js("sessionStorage.getItem('ownflow_pending_checkout')")), { plan_id: "pro", currency: "eur" });
    await page.js("document.querySelector('[data-billing-message] [data-provider=apple]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`));
    assert.deepEqual((await page.js(SB_CALLS)).find((c) => c[0] === "signInWithOAuth")[1], EXPECTED_SIGN_INS(base, "/pricing")[0]);
  });

  test("pricing: a reader loads nothing from another host, stores nothing and gets no sign-in library", async () => {
    await fresh();
    await page.open(`${base}/pricing`);
    await page.wait(250);
    // One paid plan: two cards, Free and Pro, and one buy link.
    assert.deepEqual(await page.js("[...document.querySelectorAll('[data-plan-card]')].map((c) => c.getAttribute('data-plan-card'))"), ["free", "pro"]);
    assert.deepEqual(await page.js("[...document.querySelectorAll('.compare thead th[scope=col]')].slice(1).map((th) => th.textContent)"), ["Free", "Pro"]);
    assert.equal(await page.js("document.querySelectorAll('[data-checkout]').length"), 1);
    assert.match(await page.js("document.querySelector('h1').textContent"), /Pricing/);
    assert.doesNotMatch(await page.js("document.body.textContent"), /during the test|€90|7-day|Card needed|40 h|extra hours|welcome meeting hour/i);
    // Only what ships is sold: no Business, no move up from Pro, no trial the app can't start yet, no unlimited meetings yet.
    assert.doesNotMatch(await page.js("document.documentElement.outerHTML"), /business|€30|\$30|per user|move up|trial|3 meeting hours or 7 days|unlimited meetings/i);
    assert.equal(
      await page.js("document.querySelector('[data-plan-card=pro] .hours').textContent"),
      "6 h of meetings a month in cloud quality"
    );
    assert.match(await page.js("document.body.textContent"), /last 30 days/);
    // "Download for free" is the one call to action: every filled button and every card button is the download.
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('main .btn')].map((b) => [b.textContent, b.classList.contains('btn-secondary')])"),
      [["Download for free", false], ["Download for free", true]]
    );
    assert.deepEqual(await page.js("[...document.querySelectorAll('[data-checkout]')].map((b) => b.textContent)"), ["Get Pro"]);
    assert.equal(await page.js("document.querySelector('[data-buy=pro]').textContent"), "Already on Ownflow? Get Pro");
    assert.equal(await page.js("document.querySelector('[data-checkout]').classList.contains('link-button')"), true);
    assert.equal(await page.js("typeof window.supabase"), "undefined");
    assert.ok(!srv.log.some((r) => r.path === "/sb/supabase.js"), "no supabase-js");
    assert.deepEqual(apiCalls(), []);
    assert.deepEqual(await page.js("[Object.keys(localStorage), Object.keys(sessionStorage)]"), [[], []]);
    const foreign = await page.js(
      "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin))"
    );
    assert.deepEqual(foreign, []);
    assert.deepEqual(page.problems, []);
  });

  test("phone width: pricing, account and done fit 390 px with no sideways scroll", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: TRIALING_PRO, trial_available: false, stale: false } };
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    try {
      for (const url of ["/pricing", "/account", "/billing/done"]) {
        await page.open(base + url);
        await page.wait(300);
        const wide = await page.js(
          "[...document.querySelectorAll('main *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1).map((n) => n.tagName + '.' + n.className)"
        );
        assert.deepEqual(wide, [], `${url}: nothing past the right edge`);
        assert.ok(await page.js("document.documentElement.scrollWidth <= innerWidth"), `${url}: no sideways scroll`);
      }
    } finally {
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("pricing: euros in Madrid, dollars in New York, and the switch", async () => {
    const prices = "[...document.querySelectorAll('[data-free-price], [data-price-of]')].map((n) => n.textContent)";
    // The cards, the note, the table and the questions: everything but the currency switch.
    const sold = "[...document.querySelectorAll('.plans, .plans-note, #compare, #faq')].map((n) => n.textContent).join(' ')";
    await fresh({ timezone: "Europe/Madrid" });
    await page.open(`${base}/pricing`);
    assert.deepEqual(await page.js(prices), ["€0", "€15"]);
    assert.match(await page.js("document.querySelector('[data-tax-line]').textContent"), /VAT included/);
    assert.doesNotMatch(await page.js(sold), /business|€30|\$30|\$/i, "euros: Free and Pro only");
    await fresh({ timezone: "America/New_York" });
    await page.open(`${base}/pricing`);
    assert.deepEqual(await page.js(prices), ["$0", "$15"]);
    assert.equal(await page.js("document.querySelector('[data-price-of=pro]').textContent"), "$15");
    assert.match(await page.js("document.querySelector('[data-tax-line]').textContent"), /sales tax/);
    assert.doesNotMatch(await page.js(sold), /business|€30|\$30|€/i, "dollars: Free and Pro only");
    assert.equal(await page.js("document.querySelector('[data-currency=usd]').getAttribute('aria-pressed')"), "true");
    await page.js("document.querySelector('[data-currency=eur]').click()");
    assert.equal(await page.js("document.querySelector('[data-price-of=pro]').textContent"), "€15");
    await page.reload();
    assert.equal(await page.js("document.querySelector('[data-price-of=pro]').textContent"), "€15", "choice kept");
  });

  test("pricing: the Mac app's ?plan=pro makes Get Pro the one filled button", async () => {
    await fresh();
    await page.open(`${base}/pricing?plan=pro`);
    assert.ok(await page.js("document.querySelector('[data-plan-card=pro]').classList.contains('is-picked')"));
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('main .btn:not(.btn-secondary)')].map((b) => b.textContent)"),
      ["Get Pro"]
    );
    assert.equal(await page.js("document.querySelector('[data-plan-card=pro] [data-download]')"), null, "no download on the picked card");
    assert.equal(await page.js("document.querySelector('[data-buy=pro]').textContent"), "Use the same sign-in you use in the app.");
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${PROVIDERS_SHOWN}.length === 3`), "the sign-in choice");
    assert.deepEqual(await page.js(PROVIDERS_SHOWN), ["apple", "google", "github"]);
    assert.deepEqual(JSON.parse(await page.js("sessionStorage.getItem('ownflow_pending_checkout')")), { plan_id: "pro", currency: "eur" });
    await page.js("document.querySelector('[data-provider=apple]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`), "sign-in started");
  });

  test("pricing: an older app's ?plan=business shows the Pro card, and Get Pro is the one filled button", async () => {
    await fresh({ timezone: "America/New_York" });
    await page.open(`${base}/pricing?plan=business`);
    assert.deepEqual(await page.js("[...document.querySelectorAll('.is-picked')].map((c) => c.getAttribute('data-plan-card'))"), ["pro"]);
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('main .btn:not(.btn-secondary)')].map((b) => b.textContent)"),
      ["Get Pro"]
    );
    assert.equal(await page.js("document.querySelector('[data-plan-card=pro] [data-price-of=pro]').textContent"), "$15");
    assert.equal(await page.js("document.querySelector('[data-plan-card=business]')"), null);
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${PROVIDERS_SHOWN}.length === 3`), "the sign-in choice");
    assert.deepEqual(await page.js(PROVIDERS_SHOWN), ["apple", "google", "github"]);
    await page.js("document.querySelector('[data-provider=github]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`), "sign-in started");
    assert.deepEqual(JSON.parse(await page.js("sessionStorage.getItem('ownflow_pending_checkout')")), { plan_id: "pro", currency: "usd" });
  });

  test("pricing: a Business checkout left pending from before is dropped, not turned into Pro", async () => {
    await fresh();
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: false, stale: false } };
    await page.open(`${base}/pricing`);
    await page.js("sessionStorage.setItem('ownflow_pending_checkout', JSON.stringify({ plan_id: 'business', currency: 'eur' }))");
    await page.open(`${base}/pricing?code=good`);
    assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), "signed-in line");
    await page.wait(200);
    assert.equal(await page.js("document.querySelector('[data-action=continue_checkout]')"), null, "no continue button");
    assert.equal(await page.js("sessionStorage.getItem('ownflow_pending_checkout')"), null);
    assert.deepEqual(apiCalls().filter((r) => r.method === "POST"), []);
  });

  test("pricing: Get Pro signed out offers Apple, Google and GitHub, and Google goes back to /pricing", async () => {
    await fresh();
    await page.open(`${base}/pricing`);
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${PROVIDERS_SHOWN}.length === 3`), "the sign-in choice");
    assert.deepEqual(await page.js(PROVIDERS_SHOWN), ["apple", "google", "github"]);
    assert.match(await page.js(MESSAGE), /^Sign in to get Pro\. Use the same sign-in you use in the app\./);
    assert.equal(await page.js("document.activeElement.getAttribute('data-provider')"), "apple", "focus on the first choice");
    await page.js("document.querySelector('[data-provider=google]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`), "sign-in started");
    const calls = await page.js(SB_CALLS);
    const [, url, key, flow, detect] = calls[0];
    assert.deepEqual([calls[0][0], url, flow, detect], ["createClient", "https://vppwhrhiegiqijxupxvn.supabase.co", "pkce", false]);
    assert.match(key, /^sb_publishable_/, "the publishable key, never a secret");
    const signIn = calls.find((c) => c[0] === "signInWithOAuth")[1];
    assert.equal(signIn.provider, "google");
    assert.equal(signIn.options.redirectTo, `${base}/pricing`);
    assert.deepEqual(JSON.parse(await page.js("sessionStorage.getItem('ownflow_pending_checkout')")), {
      plan_id: "pro",
      currency: "eur",
    });
    assert.deepEqual(apiCalls(), [], "no billing call before sign-in");
  });

  test("pricing: back from Google, the code leaves the address bar, then 'Signed in as' and continue", async () => {
    await fresh();
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: true, stale: false } };
    srv.state.stub["POST /billing/checkout"] = {
      status: 200,
      body: { url: "https://checkout.stripe.test/c/pay/cs_test_1", trial_days: 7 },
    };
    await page.open(`${base}/pricing`);
    await page.js("sessionStorage.setItem('ownflow_pending_checkout', JSON.stringify({ plan_id: 'pro', currency: 'usd' }))");
    await page.open(`${base}/pricing?code=good&plan=pro`);
    assert.ok(await page.until("document.querySelector('[data-action=continue_checkout]')"), "continue button");
    const exchange = (await page.js(SB_CALLS)).find((c) => c[0] === "exchangeCodeForSession");
    assert.equal(exchange[1], "good");
    assert.doesNotMatch(exchange[2], /code=/, "code removed before the exchange");
    assert.equal(await page.js("location.search"), "?plan=pro");
    assert.match(await page.js(MESSAGE), /Signed in as name@example\.com/);
    assert.match(await page.js(MESSAGE), /Pro, \$15 a month/);
    assert.match(await page.js("document.querySelector('[data-billing-who]').textContent"), /name@example\.com/);
    assert.ok(await page.js("document.querySelector('[data-plan-card=pro]').classList.contains('is-picked')"));
    assert.deepEqual(apiCalls().map((r) => [r.method, r.path, r.auth]), [["GET", "/api/billing/status", "Bearer stub-token"]]);
    await page.js("document.querySelector('[data-action=continue_checkout]').click()");
    assert.ok(await page.until("location.hostname === 'checkout.stripe.test'", 4000), "went to Stripe");
    const post = apiCalls().find((r) => r.method === "POST");
    assert.deepEqual(JSON.parse(post.body), { plan_id: "pro", currency: "usd" });
    assert.equal(post.auth, "Bearer stub-token");
  });

  test("pricing: a bad code says sign-in didn't finish and calls nothing", async () => {
    await fresh();
    await page.open(`${base}/pricing?code=bad`);
    assert.ok(await page.until(`${MESSAGE}.includes("Sign-in didn't finish")`));
    assert.equal(await page.js("location.search"), "");
    assert.deepEqual(apiCalls(), []);
  });

  test("pricing: signed in, one click goes to checkout once; checkout_started only through analytics", async () => {
    await fresh({ session: SESSION, analytics: true });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: true, stale: false } };
    srv.state.stub["POST /billing/checkout"] = {
      status: 200,
      body: { url: "https://checkout.stripe.test/c/pay/cs_test_2", trial_days: 7 },
    };
    await page.open(`${base}/pricing`);
    assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), "signed-in line");
    await page.js("const b = document.querySelector('[data-checkout=pro]'); b.click(); b.click();");
    assert.ok(await page.until("location.hostname === 'checkout.stripe.test'", 4000), "went to Stripe");
    assert.equal(apiCalls().filter((r) => r.method === "POST").length, 1, "double click sends one checkout");
    assert.deepEqual(srv.log.filter((r) => r.event).map((r) => r.event), [
      ["checkout_started", { plan_id: "pro", currency: "eur", trial_days: 7 }],
    ]);
  });

  test("pricing: 409 subscription_exists points to the account page", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: false, stale: false } };
    srv.state.stub["POST /billing/checkout"] = {
      status: 409,
      body: { error: { code: "subscription_exists", message: "x" } },
    };
    await page.open(`${base}/pricing`);
    assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), "signed-in line");
    assert.equal(await page.js("document.querySelector('[data-checkout=pro]').textContent"), "Get Pro", "no trial label");
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${MESSAGE}.includes("already has a plan")`));
    assert.equal(await page.js("document.querySelector('[data-billing-message] a').getAttribute('href')"), "account.html");
    assert.equal(await page.js("document.querySelector('[data-checkout=pro]').getAttribute('aria-disabled')"), null);
  });

  test("pricing: an account that has a plan sees 'Your plan', which leads to the account page", async () => {
    for (const planId of ["pro", "business"]) {
      await fresh({ session: SESSION });
      srv.state.stub["GET /billing/status"] = {
        status: 200,
        body: { subscription: { ...TRIALING_PRO, plan_id: planId, status: "active" }, trial_available: false, stale: false },
      };
      await page.open(`${base}/pricing`);
      assert.ok(await page.until("document.querySelector('[data-checkout=pro]').textContent === 'Your plan'"), `${planId}: Your plan`);
      assert.equal(await page.js("document.querySelector('[data-buy=pro]').textContent"), "On your account: Your plan");
      assert.doesNotMatch(await page.js("document.querySelector('main').textContent"), /change plan|upgrade|business/i);
      await page.js("document.querySelector('[data-checkout=pro]').click()");
      assert.ok(await page.until("location.pathname === '/account.html'", 4000), `${planId}: to the account page`);
      assert.deepEqual(apiCalls().filter((r) => r.method === "POST"), [], `${planId}: no checkout`);
    }
  });

  test("production: a fake token on /v1/billing/checkout gets 401, handled as signed out", { skip: OFFLINE }, async () => {
    await fresh({ session: { access_token: "fake.token.value", user: { email: "name@example.com" } } });
    srv.state.mode = "prod";
    await page.open(`${base}/pricing`);
    // The status call on load already meets the 401 and drops the session.
    assert.ok(await page.until(`localStorage.getItem(${JSON.stringify(SESSION_KEY)}) === null`, 15000), "session dropped");
    const upstream = srv.log.filter((r) => r.upstream);
    assert.ok(upstream.length >= 1);
    assert.equal(upstream[0].upstream, 401);
    assert.equal(upstream[0].cors, "https://ownflow.ai", "the api allows the site origin");
    assert.equal(await page.js("document.querySelector('[data-billing-who]').hidden"), true);
    assert.deepEqual(page.problems.filter((p) => !/401/.test(p)), []);
  });

  test("production: /account with a fake token shows the sign-in button", { skip: OFFLINE }, async () => {
    await fresh({ session: { access_token: "fake.token.value", user: { email: "name@example.com" } } });
    srv.state.mode = "prod";
    await page.open(`${base}/account`);
    assert.ok(await page.until("!document.querySelector('[data-account-signed-out]').hidden", 15000), "signed-out view");
    assert.match(await page.js(MESSAGE), /sign-in has expired/);
    const upstream = srv.log.filter((r) => r.upstream);
    assert.equal(upstream[0].upstream, 401);
  });

  test("production: checkout and portal with a fake token get 401 and offer sign-in again", { skip: OFFLINE }, async () => {
    const fake = { access_token: "fake.token.value", user: { email: "name@example.com" } };
    await fresh({ session: fake });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: true, stale: false } };
    srv.state.prodRoutes = new Set(["POST /billing/checkout"]);
    await page.open(`${base}/pricing`);
    assert.ok(await page.until("!document.querySelector('[data-billing-who]').hidden"), "signed-in line");
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${MESSAGE}.includes("sign-in has expired")`, 15000), "401 explained");
    const post = apiCalls().find((r) => r.path === "/api/billing/checkout");
    assert.deepEqual(JSON.parse(post.body), { plan_id: "pro", currency: "eur" });
    assert.equal(post.auth, "Bearer fake.token.value");
    assert.equal(srv.log.find((r) => r.upstream).upstream, 401);
    assert.ok(await page.js("!!document.querySelector('[data-billing-message] [data-action=sign_in]')"), "sign-in offered");
    assert.equal(await page.js(`localStorage.getItem(${JSON.stringify(SESSION_KEY)})`), null, "session dropped");
    assert.equal(await page.js("location.hostname"), "127.0.0.1", "stayed on the site");

    for (const [route, click] of [["POST /billing/portal", "document.querySelector('[data-action=portal]').click()"]]) {
      await fresh({ session: fake });
      srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: TRIALING_PRO, trial_available: false, stale: false } };
      srv.state.prodRoutes = new Set([route]);
      await page.open(`${base}/account`);
      assert.ok(await page.until("document.querySelector('[data-action=portal]')"), `${route}: account loaded`);
      await page.js(click);
      assert.ok(await page.until("!document.querySelector('[data-account-signed-out]').hidden", 15000), `${route}: signed-out view`);
      assert.match(await page.js(MESSAGE), /sign-in has expired/);
      assert.equal(srv.log.find((r) => r.upstream).upstream, 401, `${route}: production answered 401`);
      assert.equal(srv.log.find((r) => r.upstream).cors, "https://ownflow.ai");
    }
  });

  test("account: signed out offers Apple, Google and GitHub, each back to /account", async () => {
    await fresh();
    await page.open(`${base}/account`);
    assert.ok(await page.until("!document.querySelector('[data-account-signed-out]').hidden"));
    assert.match(await page.js("document.querySelector('[data-account-signed-out]').textContent"), /Use the same sign-in you use in the Ownflow app\./);
    assert.deepEqual(await signInEachProvider("/account", "[data-account-signed-out]"), EXPECTED_SIGN_INS(base, "/account"));
  });

  test("account: Free says what Pro adds, with no trial the app can't start yet", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: true, stale: false } };
    await page.open(`${base}/account`);
    assert.ok(await page.until("document.querySelector('.plan-name')"));
    assert.equal(await page.js("document.querySelector('.plan-name').textContent"), "Free");
    const freeBox = await page.js("document.querySelector('[data-plan-box]').textContent");
    assert.match(freeBox, /last 30 days/);
    assert.match(freeBox, /Pro adds 6 h of meetings a month in cloud quality and keeps your full history\./);
    assert.doesNotMatch(freeBox, /welcome|trial|Try Pro free|business/i);
    assert.equal(await page.js("document.querySelector('[data-plan-box] a').getAttribute('href')"), "pricing.html");
  });

  // What the account page may offer: Manage billing, and a link to pay an open invoice. Nothing else.
  const ACCOUNT_ACTIONS = "[...document.querySelectorAll('[data-plan-box] button, [data-plan-box] a.btn')].map((b) => b.getAttribute('data-action') || 'pay')";
  const NO_PLAN_CHANGE = /upgrade|switch|change plan|keep pro|business|€30|\$30/i;

  test("account: Pro in each currency shows the plan and Manage billing, and no plan change", async () => {
    for (const [currency, price] of [["eur", "€15"], ["usd", "$15"]]) {
      await fresh({ session: SESSION });
      srv.state.stub["GET /billing/status"] = {
        status: 200,
        body: { subscription: { ...TRIALING_PRO, currency }, trial_available: false, stale: false },
      };
      srv.state.stub["POST /billing/portal"] = { status: 200, body: { url: "https://billing.stripe.test/p/session/test_1" } };
      await page.open(`${base}/account`);
      assert.ok(await page.until("document.querySelector('.plan-name')"));
      const box = await page.js("document.querySelector('[data-plan-box]').textContent");
      assert.equal(await page.js("document.querySelector('.plan-name').textContent"), "Pro");
      assert.ok(box.includes(`${price} a month. First payment on 6 Dec 2026.`), `${currency}: ${box}`);
      assert.doesNotMatch(box, /trial/i);
      assert.doesNotMatch(await page.js("document.querySelector('main').textContent"), NO_PLAN_CHANGE);
      assert.deepEqual(await page.js(ACCOUNT_ACTIONS), ["portal"], `${currency}: Manage billing only`);
      await page.js("document.querySelector('[data-action=portal]').click()");
      assert.ok(await page.until("location.hostname === 'billing.stripe.test'", 4000), "went to the portal");
      assert.deepEqual(
        apiCalls().map((r) => `${r.method} ${r.path}`),
        ["GET /api/billing/status", "POST /api/billing/portal"],
        "never POST /billing/change_plan"
      );
    }
  });

  test("account: a cancel that is coming says when Pro ends", async () => {
    await fresh({ session: SESSION });
    const ending = {
      ...TRIALING_PRO,
      status: "active",
      trial_end: null,
      current_period_end: "2026-12-29T10:00:00.000Z",
      cancel_at_period_end: true,
    };
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: ending, trial_available: false, stale: false } };
    await page.open(`${base}/account`);
    assert.ok(await page.until("document.querySelector('.plan-name')"));
    assert.match(await page.js("document.querySelector('[data-plan-box]').textContent"), /Cancelled\. Pro stays until 29 Dec 2026\./);
    assert.deepEqual(await page.js(ACCOUNT_ACTIONS), ["portal"]);
  });

  test("account: a subscription still reported as Business reads as Pro, with no plan change; past due shows the card prompt", async () => {
    await fresh({ session: SESSION });
    // What the billing routes may answer for a test subscription on a Business price until they report it as Pro.
    const business = {
      ...TRIALING_PRO,
      plan_id: "business",
      status: "active",
      trial_end: null,
      current_period_end: "2026-12-29T10:00:00.000Z",
      scheduled_change: { plan_id: "pro", effective_at: "2026-12-29T10:00:00.000Z" },
    };
    srv.state.stub["GET /billing/status"] = [
      { status: 200, body: { subscription: business, trial_available: false, stale: false } },
      { status: 200, body: { subscription: { ...business, status: "past_due", scheduled_change: null, pending_payment_url: "https://invoice.stripe.test/i/1" }, trial_available: false, stale: true } },
    ];
    await page.open(`${base}/account`);
    assert.ok(await page.until("document.querySelector('.plan-name')"));
    const box = "document.querySelector('[data-plan-box]').textContent";
    assert.equal(await page.js("document.querySelector('.plan-name').textContent"), "Pro");
    assert.match(await page.js(box), /^ProRenews on 29 Dec 2026\./, "no price for an older price: never Pro's €15 or Business's €30");
    assert.doesNotMatch(await page.js(box), /Switches to/);
    assert.doesNotMatch(await page.js("document.querySelector('main').textContent"), NO_PLAN_CHANGE);
    assert.deepEqual(await page.js(ACCOUNT_ACTIONS), ["portal"]);
    await page.reload();
    assert.ok(await page.until("document.querySelector('.plan-name')"));
    assert.equal(await page.js("document.querySelector('.plan-name').textContent"), "Pro");
    assert.match(await page.js(box), /Payment failed\. Update your card/);
    assert.match(await page.js(box), /There's an open invoice\./);
    assert.match(await page.js(box), /may be out of date/);
    assert.equal(await page.js("document.querySelector('[data-plan-box] a.btn').getAttribute('href')"), "https://invoice.stripe.test/i/1");
    assert.deepEqual(await page.js(ACCOUNT_ACTIONS), ["pay", "portal"]);
    assert.ok(!apiCalls().some((r) => r.path.includes("change_plan")), "never POST /billing/change_plan");
  });

  test("account: portal before any purchase says there is no billing yet", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = { status: 200, body: { subscription: null, trial_available: true, stale: false } };
    srv.state.stub["POST /billing/portal"] = { status: 409, body: { error: { code: "subscription_missing", message: "x" } } };
    await page.open(`${base}/account`);
    assert.ok(await page.until("document.querySelector('[data-action=portal]')"));
    await page.js("document.querySelector('[data-action=portal]').click()");
    assert.ok(await page.until(`${MESSAGE}.includes("no billing yet")`));
  });

  test("done: the session id leaves the address bar; confirming, then 'Pro is on' and checkout_done once", async () => {
    await fresh({ session: SESSION, analytics: true });
    srv.state.stub["GET /billing/status"] = [
      { status: 200, body: { subscription: null, trial_available: true, stale: false } },
      { status: 200, body: { subscription: TRIALING_PRO, trial_available: false, stale: false } },
    ];
    await page.open(`${base}/billing/done?session_id=cs_test_123`);
    assert.equal(await page.js("location.search"), "");
    assert.equal(await page.js("document.querySelector('[data-done-title]').textContent"), "Confirming your payment");
    assert.ok(await page.until("document.querySelector('[data-done-title]').textContent === 'Pro is on'", 8000));
    assert.match(await page.js("document.querySelector('[data-done-detail]').textContent"), /€15 a month\. Your first payment is on 6 Dec 2026\./);
    assert.equal(await page.js("document.querySelector('[data-done-email]').textContent"), "name@example.com");
    assert.deepEqual(await page.js("window.__events"), [["checkout_done", { plan_id: "pro", currency: "eur", status: "trialing" }]]);
    await page.reload();
    assert.ok(await page.until("document.querySelector('[data-done-title]').textContent === 'Pro is on'", 8000));
    assert.deepEqual(await page.js("window.__events"), [], "not sent again on reload");
    // The page's links work from the billing/ folder.
    assert.equal(await page.js("document.querySelector('[data-cta-id=billing_done-download]').href"), `${base}/download.html`);
    assert.equal(await page.js("document.querySelector('link[rel=stylesheet][href$=\"site.css\"]').sheet !== null"), true);
    assert.deepEqual(page.problems, []);
  });

  test("done: a subscription still reported as Business says 'Pro is on', and the page offers no plan change", async () => {
    await fresh({ session: SESSION });
    srv.state.stub["GET /billing/status"] = {
      status: 200,
      body: { subscription: { ...TRIALING_PRO, plan_id: "business", status: "active", trial_end: null }, trial_available: false, stale: false },
    };
    await page.open(`${base}/billing/done?session_id=cs_test_456`);
    assert.ok(await page.until("document.querySelector('[data-done-title]').textContent === 'Pro is on'", 8000));
    assert.equal(await page.js("document.querySelector('[data-done-detail]').textContent"), "Payment received.");
    assert.doesNotMatch(await page.js("document.querySelector('main').textContent"), /business|change your plan|€30|\$30/i);
  });

  test("done: signed out asks for the sign-in used at checkout: Apple, Google or GitHub, each back to /billing/done", async () => {
    await fresh();
    await page.open(`${base}/billing/done?session_id=cs_test_123`);
    assert.ok(await page.until("!document.querySelector('[data-done-sign-in]').hidden"));
    assert.equal(await page.js("document.querySelector('[data-done-detail]').textContent"), "Sign in the way you did at checkout to see your plan.");
    assert.deepEqual(
      await signInEachProvider("/billing/done?session_id=cs_test_123", "[data-done-sign-in]"),
      EXPECTED_SIGN_INS(base, "/billing/done")
    );
  });
});
