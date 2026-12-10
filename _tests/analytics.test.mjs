// Tests for analytics.js in headless Chrome. Run from the repo root:
//
//   node --test _tests/analytics.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH overrides the macOS
// default); without Chrome every test is skipped. Jekyll does not publish
// folders that start with "_", so this file is not on the site.
//
// The pages are served from 127.0.0.1. /off/ is the repo with the key emptied. /on/
// is a temporary copy with a test key, and PostHog's API host pointed at /ph/
// on the same server, so nothing leaves the Mac. /ph/static/array.js is a fake
// PostHog that records every call in window.__ph. Set POSTHOG_ARRAY_JS to the
// path of posthog-js's dist/array.js to run the last test against the real
// library; its events then arrive at /ph/ and are decoded here.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

let offRoot;
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const REAL_POSTHOG = process.env.POSTHOG_ARRAY_JS || "";
const HAVE_CHROME = fs.existsSync(CHROME);
const KEY = "phc_test_key";
// The consent version analytics.js writes today, so a bump doesn't need a test edit.
const CONSENT_VERSION = Number(
  /const CONSENT_VERSION = (\d+);/.exec(fs.readFileSync(path.join(SITE, "analytics.js"), "utf8"))[1]
);
const PAGES = [
  "index.html",
  "meetings.html",
  "connect-ai.html",
  "pricing.html",
  "download.html",
  "privacy.html",
  "support.html",
  "terms.html",
  "dpa.html",
  "legal.html",
];
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

const FAKE_POSTHOG = `
window.__ph = { calls: [] };
window.posthog = {
  __loaded: false,
  init(key, config) {
    const plain = {};
    for (const name in config) if (typeof config[name] !== "function") plain[name] = config[name];
    window.__ph.calls.push(["init", key, plain]);
    this.__loaded = true;
    try { localStorage.setItem("ph_" + key + "_posthog", "{}"); } catch (e) {}
    if (config.loaded) config.loaded(this);
    if (config.capture_pageview) setTimeout(() => this.capture("$pageview", {}), 1);
  },
  capture(name, properties, options) { window.__ph.calls.push(["capture", name, properties || {}, options || {}]); },
  register_for_session(properties) { window.__ph.calls.push(["register_for_session", properties]); },
  opt_out_capturing() { window.__ph.calls.push(["opt_out_capturing"]); },
  set_config(config) { window.__ph.calls.push(["set_config", config]); },
};
`;

const BANNER = "document.querySelector('[data-analytics-banner]')";
const FOOTER_BUTTON = "document.querySelector('.analytics-footer-button')";
const ALLOW = "document.querySelector('[data-analytics-choice=granted]')";
const DENY = "document.querySelector('[data-analytics-choice=denied]')";
const CALLS = "(window.__ph ? window.__ph.calls : [])";
const NO_NAVIGATION = "window.addEventListener('click', (e) => e.preventDefault(), true)";

// Sign-in values that can reach any page (ticket 3.78). The two values are
// long and unlike anything else on a page, so a search for them can't hit by chance.
const SIGN_IN_NAMES = ["code", "state", "error", "error_code", "error_description", "token_hash", "type"];
const CODE = "secretcode123";
const STATE = "secretstate456";
// Runs before the page's own scripts. __script_asks holds the page's address
// each time a script from the PostHog host is added to the page, which is the
// moment the browser requests it. __history_start is the history length before
// any page script ran. __history_calls lists every pushState and replaceState
// call, because Chrome stops growing history.length at 50 entries.
const WATCH_SCRIPTS = `(() => {
  window.__script_asks = [];
  window.__history_start = history.length;
  window.__history_calls = [];
  for (const name of ["pushState", "replaceState"]) {
    const original = History.prototype[name];
    History.prototype[name] = function (...args) {
      window.__history_calls.push(name);
      return original.apply(this, args);
    };
  }
  const add = Node.prototype.appendChild;
  Node.prototype.appendChild = function (node) {
    if (node && node.tagName === "SCRIPT" && /\\/ph\\/static\\//.test(node.src)) window.__script_asks.push(location.href);
    return add.call(this, node);
  };
})()`;
const GPC_ON = "Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })";

// ---- site copy and server ------------------------------------------------

function copySite(dest) {
  fs.cpSync(SITE, dest, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src);
      return src === SITE || !(base.startsWith(".") || base.startsWith("_") || base === "node_modules");
    },
  });
}

// A copy of the site with the key emptied: what every page does while tracking is off.
function switchOff(root) {
  const file = path.join(root, "analytics.js");
  const text = fs.readFileSync(file, "utf8");
  const key = /posthog_key: "[^"]*",/g;
  assert.equal((text.match(key) || []).length, 1, "analytics.js: expected one posthog_key");
  fs.writeFileSync(file, text.replace(key, 'posthog_key: "",'));
}

function switchOn(root, port) {
  const file = path.join(root, "analytics.js");
  let text = fs.readFileSync(file, "utf8");
  const swaps = [
    // The key may be empty (tracking off) or the live project key.
    [/posthog_key: "[^"]*",/g, `posthog_key: "${KEY}",`],
    [/posthog_api_host: "https:\/\/eu\.i\.posthog\.com",/g, `posthog_api_host: "http://127.0.0.1:${port}/ph",`],
  ];
  for (const [from, to] of swaps) {
    assert.equal((text.match(from) || []).length, 1, `analytics.js: expected one ${from}`);
    text = text.replace(from, to);
  }
  fs.writeFileSync(file, text);
}

function decodeBatch(body) {
  // posthog-js gzips batches when it can, without saying so in a header.
  const raw = body[0] === 0x1f && body[1] === 0x8b ? zlib.gunzipSync(body) : body;
  let text = raw.toString("utf8");
  if (text.startsWith("data=")) {
    text = Buffer.from(decodeURIComponent(text.slice(5)), "base64").toString("utf8");
  }
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.batch)) return parsed.batch;
    return [parsed];
  } catch (e) {
    return [];
  }
}

function startServer(onRoot) {
  const log = [];
  const events = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      log.push({ method: req.method, path: url.pathname, referer: req.headers.referer || "" });
      if (url.pathname.startsWith("/ph/")) {
        if (url.pathname === "/ph/static/array.js") {
          res.writeHead(200, { "content-type": TYPES[".js"], "access-control-allow-origin": "*" });
          res.end(REAL_POSTHOG ? fs.readFileSync(REAL_POSTHOG) : FAKE_POSTHOG);
          return;
        }
        if (req.method === "POST") events.push(...decodeBatch(Buffer.concat(chunks)));
        res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
        res.end('{"status":1}');
        return;
      }
      const [, scope, ...rest] = url.pathname.split("/");
      const root = scope === "off" ? offRoot : scope === "on" ? onRoot() : null;
      const file = root && path.join(root, rest.join("/") || "index.html");
      if (!file || !file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ server, log, events, port: server.address().port }))
  );
}

// ---- Chrome over the DevTools protocol -----------------------------------

class Page {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.waiting = new Map();
    this.listeners = new Set();
    this.problems = [];
    ws.addEventListener("message", (message) => {
      const msg = JSON.parse(message.data);
      if (msg.id && this.waiting.has(msg.id)) {
        const { resolve, reject } = this.waiting.get(msg.id);
        this.waiting.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        this.problems.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(msg.params.type)) {
        this.problems.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        this.problems.push(`${msg.params.entry.text} ${msg.params.entry.url || ""}`);
      }
      for (const listener of this.listeners) listener(msg);
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }

  next(method) {
    return new Promise((resolve) => {
      const listener = (msg) => {
        if (msg.method === method) {
          this.listeners.delete(listener);
          resolve(msg.params);
        }
      };
      this.listeners.add(listener);
    });
  }

  async open(url) {
    const loaded = this.next("Page.loadEventFired");
    await this.send("Page.navigate", { url });
    await loaded;
    await this.wait(150);
  }

  async reload() {
    const loaded = this.next("Page.loadEventFired");
    await this.send("Page.reload");
    await loaded;
    await this.wait(150);
  }

  async js(expression) {
    const reply = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || "page error");
    return reply.result.value;
  }

  async until(condition, timeout = 3000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await this.js(`!!(${condition})`)) return true;
      await this.wait(25);
    }
    return false;
  }

  wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

async function launchChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-chrome-"));
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const portFile = path.join(profile, "DevToolsActivePort");
  const end = Date.now() + 15000;
  while (!fs.existsSync(portFile) || fs.readFileSync(portFile, "utf8").split("\n").length < 2) {
    if (Date.now() > end) throw new Error("Chrome did not open its debugging port");
    await new Promise((r) => setTimeout(r, 100));
  }
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const page = new Page(ws);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Log.enable");
  return {
    page,
    async close() {
      ws.close();
      const exited = new Promise((resolve) => proc.once("exit", resolve));
      proc.kill();
      await exited;
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

// ---- tests -----------------------------------------------------------------

describe("analytics.js", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let chrome;
  let page;
  let srv;
  let onRoot;
  let base;

  before(async () => {
    offRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-off-"));
    copySite(offRoot);
    switchOff(offRoot);
    onRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-site-"));
    copySite(onRoot);
    srv = await startServer(() => onRoot);
    switchOn(onRoot, srv.port);
    base = `http://127.0.0.1:${srv.port}`;
    chrome = await launchChrome();
    page = chrome.page;
  });

  after(async () => {
    await chrome?.close();
    srv?.server.close();
    if (onRoot) fs.rmSync(onRoot, { recursive: true, force: true });
    if (offRoot) fs.rmSync(offRoot, { recursive: true, force: true });
  });

  async function fresh() {
    await page.open("about:blank");
    await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
    srv.log.length = 0;
    srv.events.length = 0;
    page.problems.length = 0;
  }

  const posthogRequests = () => srv.log.filter((r) => r.path.startsWith("/ph/"));
  const storage = () =>
    page.js("({ local: Object.keys(localStorage), session: Object.keys(sessionStorage), cookie: document.cookie })");
  const calls = async (kind) => (await page.js(CALLS)).filter((c) => c[0] === kind);
  const captured = async (name) => (await calls("capture")).filter((c) => c[1] === name);

  async function withSignal(source, body) {
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source });
    try {
      await body();
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  }

  async function allowOn(url) {
    await page.open(url);
    assert.ok(await page.until(BANNER), "banner shown");
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[0] === "init")`), "PostHog initialised");
  }

  test("off: with no key the pages load nothing, store nothing and show no banner", async () => {
    for (const name of PAGES) {
      await fresh();
      await page.open(`${base}/off/${name}`);
      await page.wait(250);
      assert.equal(await page.js(BANNER), null, `${name}: no banner`);
      assert.equal(await page.js(FOOTER_BUTTON), null, `${name}: no footer button`);
      assert.equal(await page.js("typeof window.posthog"), "undefined", `${name}: no PostHog`);
      assert.deepEqual(await storage(), { local: [], session: [], cookie: "" }, `${name}: nothing stored`);
      const foreign = await page.js(
        "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin))"
      );
      assert.deepEqual(foreign, [], `${name}: no request to another host`);
      assert.ok(
        srv.log.some((r) => r.path === "/off/analytics.js"),
        `${name}: includes analytics.js`
      );
      assert.deepEqual(page.problems, [], `${name}: no console errors`);
    }
  });

  test("on: the banner asks first, with two equal buttons, and nothing loads before an answer", async () => {
    await fresh();
    await page.open(`${base}/on/index.html`);
    assert.ok(await page.until(BANNER));
    assert.equal(await page.js(`${ALLOW}.textContent`), "Allow");
    assert.equal(await page.js(`${DENY}.textContent`), "Don't allow");
    const looks = await page.js(`[${ALLOW}, ${DENY}].map((b) => { const s = getComputedStyle(b);
      return [s.backgroundColor, s.borderTopColor, s.color, s.fontWeight, Math.round(b.getBoundingClientRect().height)].join("|"); })`);
    assert.equal(looks[0], looks[1], "same style for both answers");
    assert.ok(await page.js(FOOTER_BUTTON), "footer button");
    await page.wait(300);
    assert.deepEqual(posthogRequests(), []);
    assert.deepEqual(await storage(), { local: [], session: [], cookie: "" });
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(page.problems, []);
  });

  test("on: Don't allow is remembered on every page and nothing loads", async () => {
    await fresh();
    await page.open(`${base}/on/index.html`);
    await page.js(`${DENY}.click()`);
    assert.equal(await page.js(BANNER), null);
    const saved = JSON.parse(await page.js("localStorage.getItem('ownflow_analytics_consent')"));
    assert.equal(saved.choice, "denied");
    assert.equal(saved.version, CONSENT_VERSION);
    for (const name of ["index.html", "download.html", "meetings.html"]) {
      await page.open(`${base}/on/${name}`);
      await page.wait(250);
      assert.equal(await page.js(BANNER), null, `${name}: not asked again`);
    }
    assert.deepEqual(posthogRequests(), []);
    assert.deepEqual((await storage()).local, ["ownflow_analytics_consent"]);
    assert.deepEqual(page.problems, []);
  });

  test("on: Allow loads PostHog with the privacy settings, and is remembered", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    assert.equal(await page.js(BANNER), null);
    const [init] = await calls("init");
    assert.equal(init[1], KEY);
    const config = init[2];
    assert.equal(config.api_host, `http://127.0.0.1:${srv.port}/ph`);
    assert.equal(config.ui_host, "https://eu.posthog.com");
    for (const [name, value] of Object.entries({
      persistence: "localStorage",
      person_profiles: "identified_only",
      capture_pageview: true,
      autocapture: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      mask_personal_data_properties: true,
      respect_dnt: true,
    })) {
      assert.equal(config[name], value, name);
    }
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`), "pageview");
    assert.deepEqual(
      posthogRequests().map((r) => r.path),
      ["/ph/static/array.js"]
    );
    await page.open(`${base}/on/pricing.html`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[0] === "init")`), "loads on the next page without asking");
    assert.equal(await page.js(BANNER), null);
    assert.deepEqual(page.problems, []);
  });

  test("events: download_click, cta_click and outbound_click, sent at once", async () => {
    await fresh();
    await allowOn(`${base}/on/download.html`);
    await page.js(NO_NAVIGATION);
    await page.js("document.querySelector('[data-cta-id=download-dmg]').click()");
    await page.js("document.querySelector('a[href$=\"/releases/latest\"]').click()");
    await page.js("document.querySelector('[data-cta-id=download-header_download]').click()");
    await page.js("document.querySelector('.site-footer a[href=\"terms.html\"]').click()");
    const ours = (await calls("capture")).filter((c) => c[1] !== "$pageview");
    assert.deepEqual(
      ours.map((c) => [c[1], c[2], c[3]]),
      [
        [
          "download_click",
          {
            cta_id: "download-dmg",
            link_url: "https://github.com/gowritegrisha/ownflow-releases/releases/latest/download/Ownflow-arm64.dmg",
            file_name: "Ownflow-arm64.dmg",
          },
          { send_instantly: true },
        ],
        [
          "outbound_click",
          {
            link_url: "https://github.com/gowritegrisha/ownflow-releases/releases/latest",
            link_host: "github.com",
          },
          { send_instantly: true },
        ],
        [
          "cta_click",
          { cta_id: "download-header_download", link_url: `${base}/on/download.html` },
          { send_instantly: true },
        ],
      ]
    );
    // A middle click counts too; a right click does not.
    await page.js(
      "document.querySelector('[data-cta-id=download-dmg]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }))"
    );
    await page.js(
      "document.querySelector('[data-cta-id=download-dmg]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }))"
    );
    assert.equal((await captured("download_click")).length, 2);
    assert.deepEqual(page.problems, []);
  });

  test("events: billing.js's named events go out only after Allow, and only the listed names", async () => {
    const CAPTURE = (name, props) => `window.ownflowAnalytics.capture(${JSON.stringify(name)}, ${JSON.stringify(props)})`;
    await fresh();
    await page.open(`${base}/on/pricing.html`);
    assert.ok(await page.until(BANNER), "banner shown");
    assert.equal(await page.js(CAPTURE("checkout_started", { plan_id: "pro" })), false, "dropped before a choice");
    await page.js(`${DENY}.click()`);
    assert.equal(await page.js(CAPTURE("checkout_started", { plan_id: "pro" })), false, "dropped after Don't allow");
    assert.equal(await page.js("typeof window.posthog"), "undefined");

    await fresh();
    await allowOn(`${base}/on/pricing.html`);
    assert.equal(await page.js(CAPTURE("made_up_event", { a: 1 })), false, "unlisted name dropped");
    assert.equal(
      await page.js(CAPTURE("checkout_started", { plan_id: "pro", currency: "eur", trial_days: 7, email: { x: 1 } })),
      true
    );
    assert.deepEqual(
      (await captured("checkout_started")).map((c) => [c[2], c[3]]),
      [[{ plan_id: "pro", currency: "eur", trial_days: 7 }, { send_instantly: true }]],
      "objects are dropped from the properties"
    );
    assert.deepEqual(await captured("made_up_event"), []);
  });

  test("events: the CTA ids on the home page and the support mail button", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    await page.js(NO_NAVIGATION);
    const ids = await page.js("[...document.querySelectorAll('[data-cta-id]')].map((el) => el.dataset.ctaId)");
    assert.deepEqual(ids, [
      "home-header_download",
      "home-hero_download",
      "home-meetings_link",
      "home-connect_ai_link",
      "home-close_download",
      "home-pricing_link",
    ]);
    await page.js("document.querySelectorAll('[data-cta-id]').forEach((el) => el.click())");
    assert.deepEqual(
      (await captured("cta_click")).map((c) => c[2].cta_id),
      ids
    );
    await page.open(`${base}/on/support.html`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[0] === "init")`));
    await page.js(NO_NAVIGATION);
    await page.js("document.querySelector('[data-cta-id=support-email]').click()");
    assert.deepEqual((await captured("cta_click")).map((c) => c[2]), [{ cta_id: "support-email" }], "no mail address sent");
  });

  test("utm: parameters on the page where the visitor allows tag the session before the first pageview", async () => {
    await fresh();
    await allowOn(
      `${base}/on/index.html?utm_source=linkedin&utm_medium=social&utm_campaign=public_launch-2026-12&ref=x`
    );
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`));
    const order = (await page.js(CALLS)).map((c) => c[0] === "capture" ? c[1] : c[0]);
    assert.ok(order.indexOf("register_for_session") < order.indexOf("$pageview"), order.join(","));
    assert.deepEqual((await calls("register_for_session"))[0][1], {
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "public_launch-2026-12",
    });
  });

  test("utm: a page without parameters registers nothing", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    await page.wait(100);
    assert.deepEqual(await calls("register_for_session"), []);
  });

  for (const [label, source] of [
    ["Do Not Track", "Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' })"],
    ["Global Privacy Control", "Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })"],
  ]) {
    test(`${label}: never asked and never counted, even after an earlier Allow`, async () => {
      await fresh();
      await withSignal(source, async () => {
        await page.open(`${base}/on/index.html`);
        await page.wait(250);
        assert.equal(await page.js(BANNER), null);
        assert.equal(await page.js(FOOTER_BUTTON), null);
        await page.js(
          `localStorage.setItem('ownflow_analytics_consent', JSON.stringify({ choice: 'granted', version: ${CONSENT_VERSION}, saved_at: new Date().toISOString() }))`
        );
        await page.reload();
        await page.wait(250);
        assert.equal(await page.js("typeof window.posthog"), "undefined");
        assert.deepEqual(posthogRequests(), []);
      });
    });
  }

  test("withdraw: the footer button reopens the choice; Don't allow stops PostHog and deletes its storage", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    assert.ok((await storage()).local.includes(`ph_${KEY}_posthog`), "fake PostHog stored something");
    await page.js(`${FOOTER_BUTTON}.click()`);
    assert.ok(await page.until(BANNER));
    assert.match(await page.js(`${BANNER}.textContent`), /Your choice now: allowed\./);
    assert.equal(await page.js(`document.activeElement === ${ALLOW}`), true, "focus moves into the banner");
    const reloaded = page.next("Page.loadEventFired");
    srv.log.length = 0;
    await page.js(`${DENY}.click()`);
    await reloaded;
    await page.wait(250);
    assert.deepEqual((await storage()).local, ["ownflow_analytics_consent"]);
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(posthogRequests(), []);
  });

  test("consent: a choice older than a year, or from another version, asks again and drops PostHog's old ID", async () => {
    for (const saved of [
      { choice: "granted", version: CONSENT_VERSION, saved_at: new Date(Date.now() - 400 * 86400000).toISOString() },
      { choice: "granted", version: CONSENT_VERSION - 1, saved_at: new Date().toISOString() },
      "not json",
    ]) {
      await fresh();
      await page.open(`${base}/on/terms.html`);
      await page.js(`localStorage.setItem('ownflow_analytics_consent', ${JSON.stringify(JSON.stringify(saved))})`);
      await page.js(`localStorage.setItem('ph_${KEY}_posthog', '{}')`);
      await page.reload();
      assert.ok(await page.until(BANNER), JSON.stringify(saved));
      assert.equal(await page.js("typeof window.posthog"), "undefined");
      assert.deepEqual((await storage()).local, ["ownflow_analytics_consent"], "old PostHog ID deleted");
    }
  });

  // ---- sign-in values (ticket 3.78) ------------------------------------------

  const ADDRESS = "location.href";
  const grantedConsent = (choice) =>
    `localStorage.setItem('ownflow_analytics_consent', JSON.stringify({ choice: '${choice}', version: ${CONSENT_VERSION}, saved_at: new Date().toISOString() }))`;
  const posthogStarted = () => page.until(`${CALLS}.some((c) => c[0] === "init")`);

  // Stores a choice for this origin, so the next page starts PostHog (or not) at once.
  async function storeChoice(choice) {
    await page.open(`${base}/on/terms.html`);
    await page.js(grantedConsent(choice));
  }

  function assertNoSignInValues(text, label) {
    for (const value of [CODE, STATE]) assert.ok(!text.includes(value), `${label}: holds ${value}`);
  }

  test("sign-in: each of the seven names leaves the address before PostHog's script is requested, and utm_* stays", async () => {
    for (const name of SIGN_IN_NAMES) {
      await fresh();
      await storeChoice("granted");
      await withSignal(WATCH_SCRIPTS, async () => {
        await page.open(`${base}/on/download.html?${name}=${CODE}&utm_source=a`);
        assert.ok(await posthogStarted(), `${name}: PostHog started`);
        const clean = `${base}/on/download.html?utm_source=a`;
        assert.deepEqual(await page.js("window.__script_asks"), [clean], `${name}: address when the script was requested`);
        assert.equal(await page.js(ADDRESS), clean, `${name}: address now`);
        assert.deepEqual((await calls("register_for_session"))[0][1], { utm_source: "a" }, `${name}: utm_source registered`);
        const asked = srv.log.filter((r) => r.path === "/ph/static/array.js");
        assert.equal(asked.length, 1, `${name}: one request for the script`);
        assertNoSignInValues(asked[0].referer, `${name}: Referer of the script request`);
        assertNoSignInValues(JSON.stringify(await page.js(CALLS)), `${name}: PostHog calls`);
      });
    }
  });

  test("sign-in: the Site URL landing (/?code=…&state=…) is clean before Allow, and PostHog sees neither value", async () => {
    await fresh();
    await withSignal(WATCH_SCRIPTS, async () => {
      await page.open(`${base}/on/?code=${CODE}&state=${STATE}`);
      assert.ok(await page.until(BANNER), "banner shown");
      assert.equal(await page.js(ADDRESS), `${base}/on/`, "address before the answer");
      await page.js(`${ALLOW}.click()`);
      assert.ok(await posthogStarted(), "PostHog started");
      assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`), "page view");
      assert.deepEqual(await page.js("window.__script_asks"), [`${base}/on/`]);
      assertNoSignInValues(JSON.stringify(await page.js(CALLS)), "init and page view");
      // Only the PostHog host counts: the site's own stylesheet and fonts are requested
      // from this same origin before analytics.js runs, and never leave it.
      assertNoSignInValues(posthogRequests().map((r) => `${r.path} ${r.referer}`).join("\n"), "requests to PostHog and their Referer");
    });
  });

  test("sign-in: a fragment naming a token or an error is removed whole, before PostHog's script is requested", async () => {
    const fragments = [
      `#access_token=${CODE}&refresh_token=${STATE}&token_type=bearer`,
      `#error=access_denied&error_code=otp_expired&error_description=${CODE}`,
      `#provider_token=${CODE}`,
      `#provider_refresh_token=${CODE}`,
      `#id_token=${CODE}`,
      `#code=${CODE}&state=${STATE}`,
      `#token_hash=${CODE}&type=magiclink`,
      `#site-analytics&access_token=${CODE}`,
      `#%61ccess_token=${CODE}`,
    ];
    for (const fragment of fragments) {
      for (const choice of ["granted", null]) {
        await fresh();
        if (choice) await storeChoice(choice);
        await withSignal(WATCH_SCRIPTS, async () => {
          await page.open(`${base}/on/${fragment}`);
          if (choice) assert.ok(await posthogStarted(), `${fragment}: PostHog started`);
          else assert.ok(await page.until(BANNER), `${fragment}: banner shown`);
          assert.equal(await page.js(ADDRESS), `${base}/on/`, `${fragment}: address with choice ${choice}`);
          assert.equal(await page.js("location.hash"), "", `${fragment}: no fragment`);
          if (choice) assert.deepEqual(await page.js("window.__script_asks"), [`${base}/on/`], `${fragment}: when requested`);
        });
      }
    }
  });

  test("sign-in: a plain anchor stays, and so does a fragment that only looks like a token or an error", async () => {
    for (const fragment of ["#site-analytics", "#top", "#my-error-section", "#a=b", "#access_token_notes", "#retention"]) {
      await fresh();
      await storeChoice("granted");
      await withSignal(WATCH_SCRIPTS, async () => {
        await page.open(`${base}/on/privacy.html${fragment}`);
        assert.ok(await posthogStarted(), `${fragment}: PostHog started`);
        assert.equal(await page.js("location.hash"), fragment, `${fragment}: kept`);
        assert.deepEqual(await page.js("window.__script_asks"), [`${base}/on/privacy.html${fragment}`], `${fragment}: when requested`);
      });
    }
  });

  test("sign-in: privacy.html#site-analytics keeps its anchor and the fold of #retention opens at phone width", async () => {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    try {
      await fresh();
      await page.open(`${base}/on/privacy.html?code=${CODE}#site-analytics`);
      assert.equal(await page.js(ADDRESS), `${base}/on/privacy.html#site-analytics`);
      assert.equal(
        await page.js("(() => { const el = document.getElementById('site-analytics'); return !!el && !el.closest('details.fold:not([open])'); })()"),
        true,
        "the analytics paragraph is not inside a closed fold"
      );
      await page.open(`${base}/on/privacy.html?state=${STATE}#retention`);
      assert.equal(await page.js(ADDRESS), `${base}/on/privacy.html#retention`);
      assert.equal(
        await page.js("[...document.querySelectorAll('details.fold')].filter((f) => f.open).map((f) => f.id).join()"),
        "retention",
        "only the fold named by the anchor is open"
      );
    } finally {
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("sign-in: every other query name stays, byte for byte, in its order", async () => {
    await fresh();
    await page.open(
      `${base}/on/support.html?utm_source=a&ref=b%20c&c%6Fde=${CODE}&q=a+b&code=${CODE}&state=${STATE}&utm_term=x%2By&flag&type=magiclink`
    );
    assert.equal(await page.js("location.search"), "?utm_source=a&ref=b%20c&q=a+b&utm_term=x%2By&flag");
    assert.equal(await page.js("location.pathname"), "/on/support.html");
    await page.open(`${base}/on/support.html?code=${CODE}&code=${STATE}`);
    assert.equal(await page.js("location.search"), "", "all copies of a name go, and the empty query leaves no ?");
    assert.equal(await page.js(ADDRESS), `${base}/on/support.html`);
  });

  test("sign-in: every visitor gets a clean address, and Don't allow and Global Privacy Control still load nothing", async () => {
    // No choice stored.
    await fresh();
    await page.open(`${base}/on/?code=${CODE}`);
    assert.ok(await page.until(BANNER));
    assert.equal(await page.js(ADDRESS), `${base}/on/`, "no choice");

    // Don't allow.
    await fresh();
    await storeChoice("denied");
    srv.log.length = 0;
    await page.open(`${base}/on/?code=${CODE}`);
    await page.wait(250);
    assert.equal(await page.js(ADDRESS), `${base}/on/`, "Don't allow");
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(posthogRequests(), []);

    // Global Privacy Control, even after an earlier Allow.
    await fresh();
    await storeChoice("granted");
    srv.log.length = 0;
    await withSignal(GPC_ON, async () => {
      await page.open(`${base}/on/?code=${CODE}`);
      await page.wait(250);
      assert.equal(await page.js(ADDRESS), `${base}/on/`, "Global Privacy Control");
      assert.equal(await page.js("typeof window.posthog"), "undefined");
      assert.equal(await page.js(BANNER), null);
      assert.deepEqual(posthogRequests(), []);
    });

    // The analytics switch off (no key): the address is still cleaned.
    await fresh();
    await page.open(`${base}/off/?code=${CODE}&state=${STATE}&utm_source=a#access_token=${CODE}`);
    await page.wait(250);
    assert.equal(await page.js(ADDRESS), `${base}/off/?utm_source=a`, "analytics switch off");
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(page.problems, []);
  });

  test("sign-in: the clean replaces the history entry and adds none", async () => {
    for (const url of [`${base}/on/?code=${CODE}`, `${base}/on/#access_token=${CODE}`, `${base}/off/?code=${CODE}`]) {
      await fresh();
      await withSignal(WATCH_SCRIPTS, async () => {
        await page.open(url);
        assert.equal(await page.js("history.length === window.__history_start"), true, `${url}: length`);
        assert.deepEqual(await page.js("window.__history_calls"), ["replaceState"], `${url}: one replaceState, no pushState`);
        assert.equal(await page.js(ADDRESS).then((href) => href.includes(CODE)), false, url);
      });
    }
  });

  test("sign-in: the next ownflow.ai page's referrer holds neither value", async () => {
    await fresh();
    await page.open(`${base}/on/?code=${CODE}&state=${STATE}`);
    const loaded = page.next("Page.loadEventFired");
    await page.js("document.querySelector('a[href=\"pricing.html\"]').click()");
    await loaded;
    await page.wait(150);
    assert.equal(await page.js("location.pathname"), "/on/pricing.html");
    assert.equal(await page.js("document.referrer"), `${base}/on/`);
  });

  test("real PostHog: a page that opened with sign-in values sends none of them and stores none", { skip: REAL_POSTHOG ? false : "set POSTHOG_ARRAY_JS" }, async () => {
    await fresh();
    const { userAgent } = await page.send("Browser.getVersion");
    await page.send("Emulation.setUserAgentOverride", { userAgent: userAgent.replace("HeadlessChrome", "Chrome") });
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })",
    });
    await page.open(`${base}/on/download.html?code=${CODE}&state=${STATE}&utm_source=a`);
    assert.ok(await page.until(BANNER));
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until("window.posthog && window.posthog.__loaded"), "PostHog loaded");
    const end = Date.now() + 8000;
    while (Date.now() < end && !srv.events.some((e) => e.event === "$pageview")) await page.wait(100);
    const pageview = srv.events.find((e) => e.event === "$pageview");
    assert.ok(pageview, `pageview arrived; events ${srv.events.map((e) => e.event)}`);
    assert.equal(pageview.properties.$current_url, `${base}/on/download.html?utm_source=a`);
    assert.equal(pageview.properties.utm_source, "a");
    assertNoSignInValues(JSON.stringify(srv.events), "every event PostHog sent");
    assertNoSignInValues(posthogRequests().map((r) => `${r.path} ${r.referer}`).join("\n"), "requests to PostHog and their Referer");
    const stored = await page.js(
      `(() => {
        const out = {};
        for (const store of [localStorage, sessionStorage]) {
          for (const key of Object.keys(store)) out[key] = store.getItem(key);
        }
        return out;
      })()`
    );
    const phKeys = Object.keys(stored).filter((key) => key.startsWith("ph_") || key.startsWith("__ph_"));
    assert.ok(phKeys.length > 0, "PostHog stored something to check");
    assertNoSignInValues(JSON.stringify(stored), `storage (${phKeys.join(", ")})`);
    assert.equal(await page.js("document.cookie"), "", "no cookie");
    console.log("real PostHog pageview address:", pageview.properties.$current_url);
    console.log("real PostHog storage keys checked:", Object.keys(stored).join(", "));
  });

  test("real PostHog: events reach the API host, nothing else is contacted",{ skip: REAL_POSTHOG ? false : "set POSTHOG_ARRAY_JS" }, async () => {
    await fresh();
    // PostHog drops events from bots: a HeadlessChrome user agent, or navigator.webdriver.
    const { userAgent } = await page.send("Browser.getVersion");
    await page.send("Emulation.setUserAgentOverride", { userAgent: userAgent.replace("HeadlessChrome", "Chrome") });
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })",
    });
    await page.open(`${base}/on/download.html?utm_source=linkedin&utm_medium=social&utm_campaign=public_launch-2026-12`);
    assert.ok(await page.until(BANNER));
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until("window.posthog && window.posthog.__loaded"), "PostHog loaded");
    await page.js(NO_NAVIGATION);
    await page.js("document.querySelector('[data-cta-id=download-dmg]').click()");
    const end = Date.now() + 8000;
    while (Date.now() < end && !(srv.events.some((e) => e.event === "$pageview") && srv.events.some((e) => e.event === "download_click"))) {
      await page.wait(100);
    }
    const pageview = srv.events.find((e) => e.event === "$pageview");
    const download = srv.events.find((e) => e.event === "download_click");
    const seen = `events ${srv.events.map((e) => e.event)}; requests ${posthogRequests().map((r) => r.method + " " + r.path)}`;
    assert.ok(pageview, `pageview arrived; ${seen}`);
    assert.ok(download, `download_click arrived; ${seen}`);
    assert.equal(pageview.properties.utm_source, "linkedin");
    assert.equal(download.properties.utm_campaign, "public_launch-2026-12");
    assert.equal(download.properties.cta_id, "download-dmg");
    assert.equal(download.properties.file_name, "Ownflow-arm64.dmg");
    const foreign = await page.js(
      "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin))"
    );
    assert.deepEqual(foreign, []);
    const stored = await storage();
    assert.equal(stored.cookie, "", "no cookie");
    console.log("real PostHog requests:", [...new Set(posthogRequests().map((r) => `${r.method} ${r.path}`))].join(", "));
    console.log("real PostHog storage:", JSON.stringify(stored));
    console.log("real PostHog download_click properties:", Object.keys(download.properties).sort().join(", "));

    // Withdraw: PostHog stops, its storage goes, and the reloaded page sends nothing.
    await page.js(`${FOOTER_BUTTON}.click()`);
    const reloaded = page.next("Page.loadEventFired");
    await page.js(`${DENY}.click()`);
    await reloaded;
    srv.log.length = 0;
    srv.events.length = 0;
    await page.wait(1500);
    assert.deepEqual(await storage(), { local: ["ownflow_analytics_consent"], session: [], cookie: "" });
    assert.deepEqual(posthogRequests(), []);
    assert.deepEqual(page.problems, []);
  });
});

// Needs no Chrome. The rule of ticket 3.78 is written down where the next person edits a page.
test("README: states that no page sends the browser on to a URL taken from its query or fragment", () => {
  const readme = fs.readFileSync(path.join(SITE, "README.md"), "utf8");
  const lines = readme.split("\n").filter((line) => /No page sends the browser on to a URL taken from its query or fragment/.test(line));
  assert.equal(lines.length, 1, "exactly one line states the rule");
});
