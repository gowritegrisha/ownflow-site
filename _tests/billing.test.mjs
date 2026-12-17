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
    // The one exception is the home page's <meta name="business-profile-verification">, which the ChatGPT business
    // profile check needs; \b matches inside its hyphenated name, so lines holding that meta name are skipped.
    assert.deepEqual(publishedLinesMatching(/^(?!.*name="business-profile-verification").*(\bbusiness\b|€30|\$30)/i), []);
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
    assert.equal(await page.js("document.querySelector('[data-buy=pro]').textContent"), "Use the Google account you use in the app.");
    await page.js("document.querySelector('[data-checkout=pro]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`), "sign-in started");
    assert.deepEqual(JSON.parse(await page.js("sessionStorage.getItem('ownflow_pending_checkout')")), { plan_id: "pro", currency: "eur" });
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

  test("pricing: Get Pro signed out asks Google, back to /pricing", async () => {
    await fresh();
    await page.open(`${base}/pricing`);
    await page.js("document.querySelector('[data-checkout=pro]').click()");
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

  test("account: signed out offers Google sign-in back to /account", async () => {
    await fresh();
    await page.open(`${base}/account`);
    assert.ok(await page.until("!document.querySelector('[data-account-signed-out]').hidden"));
    await page.js("document.querySelector('[data-action=sign_in]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`));
    const signIn = (await page.js(SB_CALLS)).find((c) => c[0] === "signInWithOAuth")[1];
    assert.equal(signIn.options.redirectTo, `${base}/account`);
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

  test("done: signed out asks for the Google account used at checkout", async () => {
    await fresh();
    await page.open(`${base}/billing/done?session_id=cs_test_123`);
    assert.ok(await page.until("!document.querySelector('[data-done-sign-in]').hidden"));
    await page.js("document.querySelector('[data-done-sign-in] [data-action=sign_in]').click()");
    assert.ok(await page.until(`${SB_CALLS}.some((c) => c[0] === "signInWithOAuth")`));
    const signIn = (await page.js(SB_CALLS)).find((c) => c[0] === "signInWithOAuth")[1];
    assert.equal(signIn.options.redirectTo, `${base}/billing/done`);
  });
});
