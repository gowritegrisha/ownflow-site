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
// on the same server, so nothing leaves the Mac. /host/ is the same copy for the
// name ownflow.test, which Chrome resolves to 127.0.0.1: the library records no
// network traffic on localhost, so a check run there would prove nothing.
// The library's path in those copies serves a fake PostHog that records every
// call in window.__ph. The "real PostHog" tests serve the library the site
// ships instead; what it sends arrives at /ph/ and is decoded here. Set
// POSTHOG_ARRAY_JS to another array.full.js to try it before shipping it.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { removeProfile } from "./chrome.mjs";
import { swapped, switches } from "./pay-harness.mjs";

let offRoot;
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ANALYTICS_SOURCE = fs.readFileSync(path.join(SITE, "analytics.js"), "utf8");
// The library the site serves, and the hash analytics.js asks the browser for.
const LIBRARY = /const POSTHOG_SCRIPT = "([^"]+)";/.exec(ANALYTICS_SOURCE)[1];
const LIBRARY_INTEGRITY = /const POSTHOG_SCRIPT_INTEGRITY = "([^"]+)";/.exec(ANALYTICS_SOURCE)[1];
const REAL_POSTHOG = process.env.POSTHOG_ARRAY_JS || path.join(SITE, LIBRARY);
const isLibrary = (address) => address.endsWith(`/${LIBRARY}`);
const sha384 = (data) => `sha384-${createHash("sha384").update(data).digest("base64")}`;
const HAVE_CHROME = fs.existsSync(CHROME);
// True only while a "real PostHog" test runs; every other test gets the fake.
let serveReal = false;
// True while a test serves a library that does not match either hash.
let serveTampered = false;
const KEY = "phc_test_key";
// The consent version analytics.js writes today, so a bump doesn't need a test edit.
const CONSENT_VERSION = Number(/const CONSENT_VERSION = (\d+);/.exec(ANALYTICS_SOURCE)[1]);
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
    window.__ph.config = config;
    window.__ph.calls.push(["init", key, JSON.parse(JSON.stringify(plain))]);
    this.__loaded = true;
    try { localStorage.setItem("ph_" + key + "_posthog", "{}"); } catch (e) {}
    if (config.loaded) config.loaded(this);
    if (config.capture_pageview) setTimeout(() => this.capture("$pageview", {}), 1);
  },
  capture(name, properties, options) {
    const event = window.__ph.config.before_send({ event: name, properties: { ...(properties || {}) } });
    if (event) window.__ph.calls.push(["capture", name, event.properties, options || {}]);
  },
  stopSessionRecording() { window.__ph.calls.push(["stopSessionRecording"]); },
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
// each time PostHog's library is added to the page, which is the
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
    if (node && node.tagName === "SCRIPT" && node.src.endsWith(${JSON.stringify(`/${LIBRARY}`)})) window.__script_asks.push(location.href);
    return add.call(this, node);
  };
})()`;
const GPC_ON = "Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })";
const DNT_ON = "Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' })";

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

function switchOn(root, port, host = "127.0.0.1") {
  const file = path.join(root, "analytics.js");
  let text = fs.readFileSync(file, "utf8");
  const swaps = [
    // The key may be empty (tracking off) or the live project key.
    [/posthog_key: "[^"]*",/g, `posthog_key: "${KEY}",`],
    [/posthog_api_host: "https:\/\/eu\.i\.posthog\.com",/g, `posthog_api_host: "http://${host}:${port}/ph",`],
    // The copy may serve the fake, so the browser is given its hash as well.
    [
      /POSTHOG_SCRIPT_INTEGRITY = "sha384-[^"]*";/g,
      `POSTHOG_SCRIPT_INTEGRITY = "${sha384(fs.readFileSync(REAL_POSTHOG))} ${sha384(FAKE_POSTHOG)}";`,
    ],
  ];
  for (const [from, to] of swaps) {
    assert.equal((text.match(from) || []).length, 1, `analytics.js: expected one ${from}`);
    text = text.replace(from, to);
  }
  fs.writeFileSync(file, text);
  // These tests press /pricing's paid buttons while they answer in place: sales closed.
  const billing = path.join(root, "billing.js");
  fs.writeFileSync(billing, swapped(fs.readFileSync(billing, "utf8"), switches(false, false)));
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

// Every switch a project's own settings can turn on. The site's settings have to
// win over each of them.
const REMOTE_CONFIG = {
  supportedCompression: ["gzip", "gzip-js"],
  hasFeatureFlags: true,
  autocaptureExceptions: true,
  autocapture_opt_out: false,
  captureDeadClicks: true,
  capturePerformance: { network_timing: true, web_vitals: true, web_vitals_allowed_metrics: null },
  heatmaps: true,
  sessionRecording: {
    endpoint: "/s/",
    consoleLogRecordingEnabled: true,
    networkPayloadCapture: { recordHeaders: true, recordBody: true, capturePerformance: true },
    masking: { maskAllInputs: false },
    recordCanvas: true,
    canvasFps: 4,
    canvasQuality: "0.4",
    recorderVersion: "v2",
  },
  logs: { captureConsoleLogs: true },
  surveys: true,
  conversations: true,
  productTours: true,
  errorTracking: { autocaptureExceptions: true, suppressionRules: [] },
  siteApps: [],
  defaultIdentifiedOnly: true,
  analytics: { endpoint: "/i/v0/e/" },
  elementsChainAsString: true,
};

// rrweb gzips the large parts of a snapshot into latin1 strings inside the JSON.
function unpack(value) {
  if (typeof value === "string") {
    if (value.charCodeAt(0) !== 0x1f || value.charCodeAt(1) !== 0x8b) return value;
    return unpack(JSON.parse(zlib.gunzipSync(Buffer.from(value, "latin1")).toString("utf8")));
  }
  if (Array.isArray(value)) return value.map(unpack);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v)]));
  }
  return value;
}

function startServer(onRoot, hostRoot) {
  const log = [];
  const events = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      log.push({ method: req.method, path: url.pathname, query: url.search, referer: req.headers.referer || "" });
      if (isLibrary(url.pathname)) {
        res.writeHead(200, { "content-type": TYPES[".js"] });
        res.end(serveTampered ? `${FAKE_POSTHOG} ` : serveReal ? fs.readFileSync(REAL_POSTHOG) : FAKE_POSTHOG);
        return;
      }
      if (url.pathname.startsWith("/ph/")) {
        if (url.pathname === `/ph/array/${KEY}/config`) {
          res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
          res.end(JSON.stringify(REMOTE_CONFIG));
          return;
        }
        if (req.method === "POST") events.push(...decodeBatch(Buffer.concat(chunks)));
        res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
        res.end('{"status":1}');
        return;
      }
      const [, scope, ...rest] = url.pathname.split("/");
      const root = scope === "off" ? offRoot : scope === "on" ? onRoot() : scope === "host" ? hostRoot() : null;
      let file = root && path.join(root, decodeURIComponent(rest.join("/")) || "index.html");
      // As GitHub Pages does, /pricing serves pricing.html.
      if (file && !fs.existsSync(file) && fs.existsSync(`${file}.html`)) file = `${file}.html`;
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
      "--mute-audio",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      // A press in visit() lands on "Sign in with Google" on /account, which
      // leaves for the live Supabase project and Google. No case may reach them.
      "--host-resolver-rules=MAP ownflow.test 127.0.0.1, " +
        ["supabase.co", "google.com", "googleapis.com", "gstatic.com"].map((host) => `MAP *.${host} ~NOTFOUND`).join(", "),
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
  const devtools = async (address, init) => (await fetch(`http://127.0.0.1:${port}/json/${address}`, init)).text();
  const attach = async (target) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    const page = new Page(ws);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Log.enable");
    return page;
  };
  const page = await attach(JSON.parse(await devtools("list")).find((t) => t.type === "page"));
  return {
    page,
    // A tab of its own, as a visitor opens a second one.
    async newTab() {
      const target = JSON.parse(await devtools("new?about:blank", { method: "PUT" }));
      const tab = await attach(target);
      tab.close = async () => {
        tab.ws.close();
        await devtools(`close/${target.id}`);
      };
      return tab;
    },
    async close() {
      page.ws.close();
      const exited = new Promise((resolve) => proc.once("exit", resolve));
      proc.kill();
      await exited;
      await removeProfile(profile);
    },
  };
}

// ---- tests -----------------------------------------------------------------

describe("analytics.js", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let chrome;
  let page;
  let srv;
  let onRoot;
  let hostRoot;
  let base;
  let hostBase;

  before(async () => {
    offRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-off-"));
    copySite(offRoot);
    switchOff(offRoot);
    onRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-site-"));
    copySite(onRoot);
    hostRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-analytics-host-"));
    copySite(hostRoot);
    srv = await startServer(() => onRoot, () => hostRoot);
    switchOn(onRoot, srv.port);
    switchOn(hostRoot, srv.port, "ownflow.test");
    base = `http://127.0.0.1:${srv.port}`;
    hostBase = `http://ownflow.test:${srv.port}`;
    chrome = await launchChrome();
    page = chrome.page;
  });

  after(async () => {
    await chrome?.close();
    srv?.server.close();
    if (onRoot) fs.rmSync(onRoot, { recursive: true, force: true });
    if (offRoot) fs.rmSync(offRoot, { recursive: true, force: true });
    if (hostRoot) fs.rmSync(hostRoot, { recursive: true, force: true });
  });

  // Each real-library test has a tab of its own, closed afterwards, so nothing
  // an earlier page still sends or restores reaches the next test.
  function realTest(name, body) {
    test(name, async () => {
      const shared = page;
      const tab = await chrome.newTab();
      page = tab;
      serveReal = true;
      try {
        await body();
      } finally {
        await tab.close();
        page = shared;
        await quiet();
        serveReal = false;
      }
    });
  }

  // Until no request has arrived for a second: what a closed page still had
  // queued lands here.
  async function quiet() {
    let seen = -1;
    while (seen !== srv.log.length) {
      seen = srv.log.length;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  async function fresh() {
    await page.open("about:blank");
    await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
    srv.log.length = 0;
    srv.events.length = 0;
    page.problems.length = 0;
  }

  // Everything PostHog's: its library, from this site, and its host.
  const posthogRequests = () => srv.log.filter((r) => r.path.startsWith("/ph/") || isLibrary(r.path));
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
    assert.ok(await page.until(BANNER), `banner shown: ${url}`);
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[0] === "init")`), `PostHog initialised: ${url}`);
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
    assert.equal(await page.js(`${DENY}.textContent`), "Don’t allow");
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
      capture_heatmaps: true,
      disable_session_recording: false,
      enable_recording_console_log: false,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: false,
      advanced_disable_feature_flags: true,
      mask_personal_data_properties: true,
      respect_dnt: true,
    })) {
      assert.equal(config[name], value, name);
    }
    assert.deepEqual(config.session_recording, {
      maskAllInputs: true,
      recordHeaders: false,
      recordBody: false,
      captureCanvas: { recordCanvas: false },
    });
    assert.deepEqual(config.capture_performance, { web_vitals: true, network_timing: false, web_vitals_attribution: false });
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`), "pageview");
    assert.deepEqual(
      posthogRequests().map((r) => r.path),
      [`/on/${LIBRARY}`]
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
    await page.js("document.querySelector('.site-footer a[href=\"terms\"]').click()");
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
            cta_id: "download-release_notes_link",
            link_url: "https://github.com/gowritegrisha/ownflow-releases/releases/latest",
            link_host: "github.com",
          },
          { send_instantly: true },
        ],
        [
          "cta_click",
          { cta_id: "download-header_download", link_url: `${base}/on/download` },
          { send_instantly: true },
        ],
        [
          "cta_click",
          { cta_id: "download-footer_terms", link_url: `${base}/on/terms` },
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

  test("events: the funnel's CTA ids on the home page and the support mail button", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    await page.js(NO_NAVIGATION);
    const funnel = [
      "home-hero_download",
      "home-meetings_link",
      "home-close_download",
      "home-pricing_link",
      "home-connect_ai_link",
    ];
    const ids = await page.js("[...document.querySelectorAll('[data-cta-id]')].map((el) => el.dataset.ctaId)");
    assert.deepEqual(ids.filter((id) => funnel.includes(id)), funnel, "the five keep their names and order");
    await page.js(`${JSON.stringify(funnel)}.forEach((id) => document.querySelector('[data-cta-id=' + id + ']').click())`);
    assert.deepEqual((await captured("cta_click")).map((c) => c[2].cta_id), funnel);
    await page.open(`${base}/on/support.html`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[0] === "init")`));
    await page.js(NO_NAVIGATION);
    await page.js("document.querySelector('[data-cta-id=support-email]').click()");
    assert.deepEqual((await captured("cta_click")).map((c) => c[2]), [{ cta_id: "support-email" }], "no mail address sent");
  });

  const ELEMENTS = "a[href], a[data-subject], button, summary, [role=button]";

  test("every link and button on every page has its own <page>-<slot> id", async () => {
    const pageNames = {
      "index.html": "home",
      "connect-ai.html": "connect_ai",
      "billing/done.html": "billing_done",
    };
    for (const name of [...PAGES, "account.html", "billing/done.html", "bot.html"]) {
      await fresh();
      await page.open(`${base}/on/${name}`);
      assert.ok(await page.until(BANNER), `${name}: banner shown`);
      const found = await page.js(
        `[...document.querySelectorAll(${JSON.stringify(ELEMENTS)})].filter((el) => !el.hasAttribute("data-try")).map((el) => [el.dataset.ctaId || "", el.outerHTML.slice(0, 120)])`
      );
      const pageName = pageNames[name] || name.replace(".html", "");
      assert.ok(found.length > 10, `${name}: elements found`);
      for (const [id, html] of found) {
        assert.match(id, new RegExp(`^${pageName}-[a-z0-9_]+$`), `${name}: ${html}`);
      }
      const ids = found.map((f) => f[0]);
      assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `${name}: no id twice`);
    }
  });

  test("every link and button that a script writes has an id", () => {
    // billing.js builds them with el(); home.js writes them as text.
    const billing = fs.readFileSync(path.join(SITE, "billing.js"), "utf8");
    const made = billing.split("\n").flatMap((line, i, lines) =>
      /\bel\("(a|button)",/.test(line) ? [lines.slice(i, i + 8).join(" ").split("})")[0]] : []
    );
    assert.ok(made.length >= 9, `${made.length} found`);
    for (const call of made) assert.match(call, /"data-cta-id"/, call.slice(0, 100));
    for (const name of ["_src/home/v7.js", "_src/home/voice.js", "home-v4.js", "_src/home/v3.js", "_src/home/core.js", "home.js"]) {
      for (const [tag] of fs.readFileSync(path.join(SITE, name), "utf8").matchAll(/<(a|button)[ >][^']*'?[^>]*>/g)) {
        assert.match(tag, /data-cta-id=/, `${name}: ${tag}`);
      }
    }
    assert.match(fs.readFileSync(path.join(SITE, "legal.js"), "utf8"), /setAttribute\("data-cta-id"/);
  });

  test("one click on any link or button sends exactly one event, named by what it is", async () => {
    await page.send("Network.enable");
    await page.send("Network.setBlockedURLs", { urls: ["*cdn.jsdelivr.net*", "*supabase.co*"] });
    try {
      for (const name of [...PAGES, "account.html", "billing/done.html", "bot.html"]) {
        await fresh();
        await allowOn(`${base}/on/${name}`);
        await page.js(NO_NAVIGATION);
        const wrong = await page.js(`(() => {
          const out = [];
          const ours = ["download_click", "outbound_click", "cta_click"];
          const sent = () => window.__ph.calls.filter((c) => c[0] === "capture" && ours.includes(c[1]));
          for (const el of document.querySelectorAll(${JSON.stringify(ELEMENTS)})) {
            // A demo replaces some of its buttons once one is clicked; a removed one can't be clicked.
            // The buttons that only try the home page send nothing; the test below holds them to that.
            if (!el.isConnected || el.disabled || el.hasAttribute("data-try") || el.closest("[data-analytics-banner]")) continue;
            if (el.tagName === "A" && !el.getAttribute("href")) continue;
            const id = el.dataset.ctaId;
            const before = sent().length;
            el.click();
            const got = sent().slice(before);
            const url = el.tagName === "A" ? new URL(el.getAttribute("href"), location.href) : null;
            const web = url && /^https?:$/.test(url.protocol);
            const want = web && /\\/releases\\/latest\\/download\\//.test(url.pathname) ? "download_click"
              : web && url.hostname !== location.hostname ? "outbound_click" : "cta_click";
            if (got.length !== 1 || got[0][1] !== want || got[0][2].cta_id !== id) {
              out.push([id, want, got.map((c) => c[1])]);
            }
          }
          return out;
        })()`);
        assert.deepEqual(wrong, [], name);
      }
    } finally {
      await page.send("Network.setBlockedURLs", { urls: [] });
      await page.send("Network.disable");
    }
  });

  test("the buttons that only try the home page send no click event, in the page and inside its scenes", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    await page.js(NO_NAVIGATION);
    const tried = await page.js(`(() => {
      const sent = () => window.__ph.calls.filter((c) => c[0] === "capture" && /_click$/.test(c[1])).length;
      const before = sent();
      // the language choices are options, not buttons: they send nothing either
      const own = [...document.querySelectorAll("button[data-try]:not([data-scene] *), .lm [data-l]")];
      const inside = [...document.querySelectorAll("[data-scene] button[data-try]")];
      for (const el of [...own, ...inside]) if (el.isConnected && !el.disabled) el.click();
      return { own: own.length, inside: inside.length, sent: sent() - before };
    })()`);
    assert.ok(tried.own >= 7 && tried.inside >= 30, JSON.stringify(tried));
    assert.equal(tried.sent, 0);
  });

  test("a middle click counts on a link and not on a button", async () => {
    await fresh();
    await allowOn(`${base}/on/pricing.html`);
    const middle = (id) =>
      `document.querySelector('[data-cta-id=${id}]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }))`;
    await page.js(middle("pricing-header_download"));
    assert.deepEqual((await captured("cta_click")).map((c) => c[2].cta_id), ["pricing-header_download"]);
  });

  test("on the pricing page one click sends one event with its id, and no section is reported", async () => {
    await fresh();
    await allowOn(`${base}/on/pricing.html`);
    await page.js(NO_NAVIGATION);
    const clicked = [
      "pricing-pro_checkout",
      "pricing-pro_note_download",
      "pricing-max_checkout",
      "pricing-max_note_write",
      "pricing-write_bullet_points",
      "pricing-data_cloud",
    ];
    for (const id of clicked) await page.js(`document.querySelector('[data-cta-id=${id}]').click()`);
    assert.deepEqual((await captured("cta_click")).map((c) => c[2].cta_id), clicked);
    // privacy.html names section views only for the home page
    for (const id of ["plans", "included", "compare", "data"]) {
      await page.js(`document.getElementById('${id}').scrollIntoView({ block: 'start', behavior: 'instant' })`);
      await page.wait(150);
    }
    assert.deepEqual(await captured("section_view"), []);
    assert.deepEqual(page.problems, []);
  });

  test("an invoice link sends its host and never its address", async () => {
    await fresh();
    await allowOn(`${base}/on/account.html`);
    await page.js(NO_NAVIGATION);
    await page.js(`document.body.insertAdjacentHTML("beforeend",
      '<a href="https://invoice.stripe.com/i/acct_1/secretinvoice" data-cta-id="account-a">a</a>' +
      '<a href="https://pay.example.com/i/secretinvoice" data-cta-id="account-b" data-cta-private>b</a>')`);
    await page.js("document.querySelectorAll('[data-cta-id=account-a], [data-cta-id=account-b]').forEach((a) => a.click())");
    assert.deepEqual(
      (await captured("outbound_click")).map((c) => c[2]),
      [
        { cta_id: "account-a", link_host: "invoice.stripe.com" },
        { cta_id: "account-b", link_host: "pay.example.com" },
      ]
    );
    assert.doesNotMatch(JSON.stringify(await page.js(CALLS)), /secretinvoice/);
  });

  test("section_view: each home section is reported once, when it comes into view", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    const ids = await page.js("[...document.querySelectorAll('main section[data-section-view]')].map((s) => s.id)");
    assert.deepEqual(ids, ["top", "jobs", "agents", "iphone", "price", "close"]);
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "section_view")`), "the first section");
    const seen = async () => (await captured("section_view")).map((c) => c[2].section_id);
    assert.deepEqual(await seen(), ["top"], "nothing below the first screen yet");
    for (const id of ids) {
      await page.js(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ behavior: "instant" })`);
      await page.wait(150);
    }
    await page.js("window.scrollTo(0, 0)");
    await page.wait(150);
    assert.deepEqual((await seen()).sort(), [...ids].sort(), "each once");
  });

  test("recording and heatmaps are off on the pricing, account and checkout pages, however they are addressed", async () => {
    for (const address of [
      "pricing",
      "pricing.html",
      "pricing?plan=pro",
      "pric%69ng",
      "account",
      "account.html#x",
      "billing/done",
      "billing/done.html",
    ]) {
      await fresh();
      await allowOn(`${base}/on/${address}`);
      const [init] = await calls("init");
      assert.equal(init[2].disable_session_recording, true, `${address}: recording`);
      assert.equal(init[2].capture_heatmaps, false, `${address}: heatmaps`);
      assert.equal(init[2].disable_scroll_properties, true, `${address}: scroll depth`);
    }
    for (const address of ["", "index.html", "download.html", "privacy.html#site-analytics", "meetings.html"]) {
      await fresh();
      await allowOn(`${base}/on/${address}`);
      const [init] = await calls("init");
      assert.equal(init[2].disable_session_recording, false, `${address}: recording`);
      assert.equal(init[2].capture_heatmaps, true, `${address}: heatmaps`);
      assert.equal(init[2].disable_scroll_properties, false, `${address}: scroll depth`);
    }
  });

  test("an address changed in the page to an excluded one stops recording and drops what names it", async () => {
    const filter = (event) => `window.__ph.config.before_send(${JSON.stringify(event)})`;
    const heatmap = (urls) => ({ event: "$$heatmap", properties: { $heatmap_data: Object.fromEntries(urls.map((u) => [u, []])) } });
    for (const change of [
      "history.pushState({}, '', 'pricing')",
      "history.replaceState({}, '', 'billing/done')",
      "history.pushState({}, '', 'account'); history.pushState({}, '', 'index.html')",
    ]) {
      await fresh();
      await allowOn(`${base}/on/index.html`);
      assert.notEqual(await page.js(filter({ event: "$snapshot", properties: {} })), null);
      assert.deepEqual(await calls("stopSessionRecording"), []);
      await page.js(change);
      assert.ok((await calls("stopSessionRecording")).length >= 1, change);
      assert.ok((await calls("set_config")).some((c) => c[1].capture_heatmaps === false), change);
      assert.ok((await calls("set_config")).some((c) => c[1].disable_scroll_properties === true), `${change}: scroll depth`);
      assert.equal(await page.js(filter({ event: "$snapshot", properties: {} })), null, `${change}: no snapshot`);
    }
    await fresh();
    await allowOn(`${base}/on/index.html`);
    const kept = await page.js(filter(heatmap([`${base}/on/index.html`, `${base}/on/pricing`])));
    assert.deepEqual(Object.keys(kept.properties.$heatmap_data), [`${base}/on/index.html`]);
    assert.equal(await page.js(filter(heatmap([`${base}/on/account.html`]))), null);
    // Back to the page it came from by the Back button: still off.
    await page.js("history.pushState({}, '', 'pricing')");
    await page.js("history.back()");
    await page.wait(150);
    assert.equal(await page.js(filter({ event: "$snapshot", properties: {} })), null, "stays off for this page");
  });

  test("first touch: the first campaign tags and referring site go with downloads and checkouts, for 90 days", async () => {
    const stored = () => page.js("JSON.parse(localStorage.getItem('ownflow_first_touch'))");
    const openFrom = async (url, referrer) => {
      const loaded = page.next("Page.loadEventFired");
      await page.send("Page.navigate", { url, referrer, referrerPolicy: "unsafeUrl" });
      await loaded;
      await page.wait(150);
    };
    const download = async () => {
      await page.js(NO_NAVIGATION);
      await page.js("document.querySelector('[data-cta-id=download-dmg]').click()");
      return (await captured("download_click")).at(-1)[2];
    };
    await fresh();
    await openFrom(`${base}/on/download.html?utm_source=hacker_news&utm_campaign=launch-2026-12`, "https://news.ycombinator.com/");
    assert.equal(await stored(), null, "nothing kept before an answer");
    await page.js(`${ALLOW}.click()`);
    assert.ok(await posthogStarted());
    const first = await stored();
    assert.deepEqual(first.utm, { utm_source: "hacker_news", utm_campaign: "launch-2026-12" });
    assert.equal(first.referrer_host, "news.ycombinator.com");

    // A later visit with other tags keeps the first ones.
    await openFrom(`${base}/on/download.html?utm_source=linkedin`, "https://www.linkedin.com/");
    assert.ok(await posthogStarted());
    assert.deepEqual(await stored(), first);
    const sent = await download();
    assert.equal(sent.first_utm_source, "hacker_news");
    assert.equal(sent.first_utm_campaign, "launch-2026-12");
    assert.equal(sent.first_referrer_host, "news.ycombinator.com");
    await page.js("window.ownflowAnalytics.capture('checkout_started', { plan_id: 'pro' })");
    assert.equal((await captured("checkout_started"))[0][2].first_utm_source, "hacker_news");
    await page.js("window.ownflowAnalytics.capture('checkout_done', { plan_id: 'pro' })");
    assert.equal((await captured("checkout_done"))[0][2].first_utm_source, undefined);
    await page.js("document.querySelector('[data-cta-id=download-header_download]').click()");
    assert.equal((await captured("cta_click"))[0][2].first_utm_source, undefined, "other clicks go without it");

    // Older than 90 days: dropped, and the next source is kept in its place.
    await page.js(
      `localStorage.setItem('ownflow_first_touch', JSON.stringify({ utm: { utm_source: 'old' }, referrer_host: '', saved_at: new Date(Date.now() - 91 * 86400000).toISOString() }))`
    );
    await openFrom(`${base}/on/download.html?utm_source=reddit`, "");
    assert.ok(await posthogStarted());
    assert.equal((await stored()).utm.utm_source, "reddit");

    // Withdrawal removes it.
    await page.js(`${FOOTER_BUTTON}.click()`);
    const reloaded = page.next("Page.loadEventFired");
    await page.js(`${DENY}.click()`);
    await reloaded;
    await page.wait(150);
    assert.equal(await stored(), null);
  });

  test("first touch: a payment or sign-in host is not a source, and a direct visit stores nothing", async () => {
    for (const referrer of ["https://checkout.stripe.com/", "https://accounts.google.com/", "https://abc.supabase.co/", ""]) {
      await fresh();
      await storeChoice("granted");
      const loaded = page.next("Page.loadEventFired");
      await page.send("Page.navigate", { url: `${base}/on/download.html`, referrer, referrerPolicy: "unsafeUrl" });
      await loaded;
      assert.ok(await posthogStarted());
      assert.equal(await page.js("localStorage.getItem('ownflow_first_touch')"), null, referrer);
    }
  });

  test("our own visits: ?ownflow_internal=1 marks every event, only after Allow", async () => {
    await fresh();
    await page.open(`${base}/on/index.html?ownflow_internal=1`);
    assert.ok(await page.until(BANNER));
    assert.deepEqual((await storage()).local, [], "nothing kept before an answer");
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`));
    await page.open(`${base}/on/download.html`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`));
    await page.js(NO_NAVIGATION);
    await page.js("document.querySelector('[data-cta-id=download-dmg]').click()");
    const events = await calls("capture");
    assert.ok(events.length >= 2);
    for (const event of events) assert.equal(event[2].internal_visitor, true, event[1]);

    await fresh();
    await allowOn(`${base}/on/index.html`);
    assert.ok(await page.until(`${CALLS}.some((c) => c[1] === "$pageview")`));
    for (const event of await calls("capture")) assert.equal(event[2].internal_visitor, undefined, event[1]);
  });

  test("personal values leave the address: email, session id, invite and token, and any email address", async () => {
    await fresh();
    await page.open(
      `${base}/on/support.html?email=a%40b.com&utm_source=a&session_id=cs_test_1&invite=xyz&token=t1&plan=someone@example.org&utm_term=me%40x.io&utm_medium=keep`
    );
    assert.equal(await page.js("location.search"), "?utm_source=a&utm_medium=keep");
    await page.open(`${base}/on/support.html#someone@example.org`);
    assert.equal(await page.js("location.hash"), "");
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
    assert.equal(await page.js(`document.activeElement === ${BANNER}.querySelector('h2')`), true, "focus moves to the question");
    // PostHog hands over what its recorder holds while it stops. The name of
    // the window carries what became of it over the reload.
    await page.js(`(() => {
      window.posthog.stopSessionRecording = () => {
        window.posthog.capture('handed_over', {});
        window.name = window.__ph.calls.some((c) => c[1] === 'handed_over') ? 'sent' : 'dropped';
      };
    })()`);
    const reloaded = page.next("Page.loadEventFired");
    srv.log.length = 0;
    await page.js(`${DENY}.click()`);
    await reloaded;
    await page.wait(250);
    assert.equal(await page.js("window.name"), "dropped", "nothing is captured once stopping");
    assert.deepEqual((await storage()).local, ["ownflow_analytics_consent"]);
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(posthogRequests(), []);
  });

  // ---- the real library ------------------------------------------------------

  const COOKIE_WRITES = `(() => {
    window.__cookie_writes = [];
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
    Object.defineProperty(Document.prototype, 'cookie', {
      get() { return cookie.get.call(this); },
      set(value) { window.__cookie_writes.push(value); cookie.set.call(this, value); },
    });
  })()`;
  // PostHog drops events from bots: a HeadlessChrome user agent, or
  // navigator.webdriver. The page says so itself as well, because Chrome drops
  // the DevTools override while a page unloads, which is when $pageleave is sent.
  const NOT_A_BOT = `(() => {
    const agent = navigator.userAgent.replace("HeadlessChrome", "Chrome");
    for (const [name, value] of [["userAgent", agent], ["userAgentData", undefined], ["webdriver", false]]) {
      Object.defineProperty(Navigator.prototype, name, { get: () => value });
    }
  })()`;

  async function asAVisitor() {
    const { userAgent } = await page.send("Browser.getVersion");
    await page.send("Emulation.setUserAgentOverride", { userAgent: userAgent.replace("HeadlessChrome", "Chrome") });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: NOT_A_BOT });
  }

  // Sent by the library, decoded. Snapshots are also unpacked.
  const snapshots = () => srv.events.filter((e) => e.event === "$snapshot");
  const recorded = () => JSON.stringify(unpack(snapshots().map((e) => e.properties.$snapshot_data)));
  const rrweb = () => unpack(snapshots().flatMap((e) => [e.properties.$snapshot_data].flat()));
  const heatmapAddresses = () => srv.events.flatMap((e) => Object.keys(e.properties.$heatmap_data || {}));

  async function realBrowser(body) {
    await asAVisitor();
    await withSignal(COOKIE_WRITES, body);
  }

  async function freshHost() {
    await fresh();
    await page.send("Storage.clearDataForOrigin", { origin: hostBase, storageTypes: "all" });
  }

  async function eventually(check, timeout = 12000) {
    const end = Date.now() + timeout;
    while (Date.now() < end && !check()) await page.wait(100);
    return check();
  }

  // Real pointer and key input, so the library sees what a visitor does. It
  // uploads no recording until the visitor has done something on the page.
  async function visit() {
    await page.js(NO_NAVIGATION);
    for (const [x, y] of [[120, 200], [300, 260], [420, 320], [200, 380]]) {
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await page.wait(120);
    }
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 200, y: 380, button: "left", clickCount: 1 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 200, y: 380, button: "left", clickCount: 1 });
    await page.js("window.scrollTo(0, 600)");
    await page.wait(200);
  }

  const noCookie = async (label) => {
    assert.equal(await page.js("document.cookie"), "", `${label}: no cookie`);
    assert.deepEqual(await page.js("window.__cookie_writes"), [], `${label}: no cookie was written`);
    const { cookies } = await page.send("Network.getAllCookies");
    assert.deepEqual(cookies.map((c) => c.name), [], `${label}: the browser holds none`);
  };


  realTest("real PostHog: the home page is recorded with inputs masked, and only events and the recording are sent", async () => {
    await freshHost();
    await realBrowser(async () => {
      await page.open(`${hostBase}/host/index.html`);
      assert.ok(await page.until(BANNER));
      await page.js(`${ALLOW}.click()`);
      assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), "recording started");
      await visit();
      assert.ok(await eventually(() => snapshots().length > 0), `a recording was sent; ${posthogRequests().map((r) => r.path)}`);
      // The site has no field today. One is added, so masking is proved for the day it does.
      await page.js(`document.body.insertAdjacentHTML("afterbegin",
        '<input id="probe" style="position:fixed;top:0;left:0;z-index:99"><textarea id="probe2" style="position:fixed;top:40px;left:0;z-index:99"></textarea>')`);
      for (const [id, text] of [["probe", "typedsecretinput"], ["probe2", "typedsecretarea"]]) {
        await page.js(`document.getElementById('${id}').focus()`);
        for (const char of text) await page.send("Input.insertText", { text: char });
      }
      await page.js(`console.log("consolesecret"); console.error("consolesecreterror")`);
      // A canvas that keeps changing: input masking would not cover it.
      await page.js(`(() => {
        document.body.insertAdjacentHTML("afterbegin", '<canvas id="probe3" width="80" height="40" style="position:fixed;top:80px;left:0;z-index:99"></canvas>');
        const draw = document.getElementById("probe3").getContext("2d");
        let n = 0;
        setInterval(() => { draw.fillStyle = n % 2 ? "red" : "blue"; draw.fillRect(0, 0, 40 + (n++ % 40), 40); }, 100);
      })()`);
      await page.js(`fetch("support.json?probe=networksecret", { headers: { "x-probe": "headersecret" } }).then((r) => r.text())`);
      await visit();
      page.problems.length = 0;
      await eventually(() => heatmapAddresses().length > 0 && recorded().includes("probe2"));
      // Leaving the page sends what is buffered, page speed included.
      await page.open(`${hostBase}/host/support.html`);
      await eventually(() => srv.events.some((e) => e.event === "$web_vitals"));

      // Errors, and a click that changes nothing, on a page that stands still.
      // The project's settings ask for both to be reported.
      // A box that holds no text: a click that moves the caret counts as answered.
      await page.js(`document.body.insertAdjacentHTML("afterbegin",
        '<div style="position:fixed;top:300px;left:0;width:60px;height:40px;user-select:none;z-index:99"></div>'); 0`);
      const still = { x: 20, y: 320 };
      // Twice: the first click in a new page also gives it the focus, which
      // counts as an answer too. More than a second apart, or they are one.
      for (const pause of [1500, 0]) {
        await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...still, button: "left", clickCount: 1 });
        await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...still, button: "left", clickCount: 1 });
        await page.wait(pause);
      }
      await page.js(`setTimeout(() => { throw new Error("thrownsecret"); }); Promise.reject(new Error("rejectedsecret")); 0`);
      // Past the dead-click wait and the library's send interval.
      await page.wait(8000);
      page.problems.length = 0;

      const data = recorded();
      assert.match(data, /Download for Mac/, "the page's text is in the recording");
      for (const secret of ["typedsecretinput", "typedsecretarea", "consolesecret", "networksecret", "headersecret"]) {
        assert.ok(!data.includes(secret), `the recording holds ${secret}`);
        assert.ok(!JSON.stringify(srv.events).includes(secret), `an event holds ${secret}`);
      }
      assert.match(data, /\*{10}/, "typed text is masked");
      // rrweb source 9 is a canvas frame.
      assert.equal(rrweb().filter((e) => e.type === 3 && e.data?.source === 9).length, 0, "canvas frames");
      assert.ok(!data.includes("rr_dataURL"), "a canvas picture is in the recording");
      // rrweb type 6 is a plugin event: the console and network recorders.
      assert.deepEqual(rrweb().filter((e) => e.type === 6).map((e) => e.data?.plugin), []);
      assert.ok(heatmapAddresses().some((u) => u.startsWith(`${hostBase}/host/index.html`)), "heatmap of the home page");
      assert.ok(srv.events.some((e) => e.event === "$web_vitals"), "page speed");
      const vitals = srv.events.find((e) => e.event === "$web_vitals").properties;
      assert.ok(Object.keys(vitals).some((k) => /^\$web_vitals_(LCP|FCP|CLS|INP)_value$/.test(k)), Object.keys(vitals).join());
      assert.ok(srv.events.some((e) => e.event === "section_view"), "section_view");

      // Only these: the library, the project's settings, events and the recording.
      // No feature flags, surveys, logs or script loaded later.
      const paths = [...new Set(posthogRequests().map((r) => r.path))].sort();
      assert.deepEqual(
        paths.filter((p) => !["/ph/i/v0/e/", "/ph/e/", "/ph/s/"].includes(p)),
        [`/host/${LIBRARY}`, `/ph/array/${KEY}/config`],
        paths.join(", ")
      );
      const names = [...new Set(srv.events.map((e) => e.event))].sort();
      assert.deepEqual(
        names.filter((n) => !["$pageview", "$pageleave", "$snapshot", "$$heatmap", "$web_vitals", "section_view", "cta_click", "outbound_click"].includes(n)),
        [],
        names.join(", ")
      );
      // The masked address names (token among them) leave the project key alone.
      assert.deepEqual([...new Set(srv.events.map((e) => e.properties.token))], [KEY]);
      await noCookie("recording");
      console.log("real PostHog paths:", paths.join(", "));
      console.log("real PostHog events:", names.join(", "));

      // Withdrawal: nothing more is sent and only the answer stays.
      await page.js(`${FOOTER_BUTTON}.click()`);
      const reloaded = page.next("Page.loadEventFired");
      await page.js(`${DENY}.click()`);
      await reloaded;
      await page.wait(1000);
      srv.log.length = 0;
      await visit();
      await page.wait(6000);
      assert.deepEqual(await storage(), { local: ["ownflow_analytics_consent"], session: [], cookie: "" });
      assert.deepEqual(posthogRequests(), []);
    });
  });

  realTest("real PostHog: no script is fetched from PostHog, whatever the project's settings ask for", async () => {
    await freshHost();
    await realBrowser(async () => {
      await page.send("Network.enable");
      const scripts = [];
      page.listeners.add((msg) => {
        if (msg.method === "Network.requestWillBeSent" && msg.params.type === "Script") scripts.push(msg.params.request.url);
      });
      await page.open(`${hostBase}/host/index.html`);
      assert.ok(await page.until(BANNER));
      await page.js(`${ALLOW}.click()`);
      assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), "recording started");
      await visit();
      // The recorder and the page speed code came inside the library: both work.
      assert.ok(await eventually(() => snapshots().length > 0), "a recording was sent");
      await page.open(`${hostBase}/host/support.html`);
      assert.ok(await eventually(() => srv.events.some((e) => e.event === "$web_vitals")), "page speed");
      // Past the library's own waits, when it would fetch an extension.
      await page.wait(4000);
      assert.ok(scripts.includes(`${hostBase}/host/${LIBRARY}`), scripts.join(", "));
      assert.deepEqual(scripts.filter((url) => !url.startsWith(`${hostBase}/host/`)), [], "scripts from elsewhere");
      assert.deepEqual(srv.log.filter((r) => r.path.startsWith("/ph/") && r.path.endsWith(".js")).map((r) => r.path), []);
    });
  });

  realTest("real PostHog: leaving a scrolled pricing page sends no scroll or content depth", async () => {
    await freshHost();
    await realBrowser(async () => {
      const depth = /"\$prev_pageview_(last|max)_(scroll|content)/;
      const left = (path) => () =>
        srv.events.find((e) => e.event === "$pageleave" && e.properties.$current_url === `${hostBase}/host/${path}`);
      const scroll = async () => {
        for (let i = 0; i < 4; i++) {
          await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 200, y: 300, deltaX: 0, deltaY: 300 });
          await page.wait(200);
        }
        assert.ok(await page.js("window.scrollY > 0"), "the page scrolled");
      };
      await page.open(`${hostBase}/host/support.html`);
      assert.ok(await page.until(BANNER));
      await page.js(`${ALLOW}.click()`);
      assert.ok(await page.until("window.posthog && window.posthog.__loaded"), "PostHog loaded");
      // Elsewhere the depth is sent, so this test would see it.
      await scroll();
      await page.open(`${hostBase}/host/pricing.html`);
      assert.ok(await eventually(left("support.html")), "support was left");
      assert.match(JSON.stringify(left("support.html")()), depth);

      srv.events.length = 0;
      await page.wait(1000);
      await scroll();
      await page.open(`${hostBase}/host/terms.html`);
      assert.ok(await eventually(left("pricing.html")), `pricing was left; ${srv.events.map((e) => e.event)}`);
      await page.wait(4000);
      assert.doesNotMatch(JSON.stringify(srv.events), depth);
      assert.deepEqual(heatmapAddresses().filter((u) => u.includes("/pricing")), []);
    });
  });

  realTest("real PostHog: no recording and no heatmap of the pricing, account and checkout pages", async () => {
    for (const address of ["pricing", "account.html", "billing/done"]) {
      await freshHost();
      await realBrowser(async () => {
        // Arrive from a recorded page, so a session is already running.
        await page.open(`${hostBase}/host/index.html`);
        assert.ok(await page.until(BANNER));
        await page.js(`${ALLOW}.click()`);
        assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), `${address}: started`);
        await visit();
        assert.ok(await eventually(() => snapshots().length > 0), `${address}: the home page records`);
        await page.open(`${hostBase}/host/${address}`);
        await page.wait(500);
        srv.events.length = 0;
        srv.log.length = 0;
        await page.js(`document.body.insertAdjacentHTML("afterbegin", "<p>visitor@example.org pagesecret</p>")`);
        await visit();
        // Longer than the recorder's and the heatmap's send intervals.
        await page.wait(7000);
        await page.open(`${hostBase}/host/terms.html`);
        await page.wait(1500);
        assert.ok(!recorded().includes("pagesecret"), `${address}: recorded`);
        const bad = heatmapAddresses().filter((u) => u.includes(`/host/${address.split(".")[0]}`));
        assert.deepEqual(bad, [], `${address}: heatmap`);
        assert.ok(!snapshots().some((e) => String(e.properties.$current_url || "").includes(address.split(".")[0])), address);
        assert.ok(!JSON.stringify(srv.events).includes("pagesecret"), `${address}: in an event`);
        await noCookie(address);
      });
    }
  });

  realTest("real PostHog: an address changed in the page to /pricing ends the recording", async () => {
    for (const change of ["history.pushState({}, '', 'pricing')", "history.replaceState({}, '', 'billing/done')"]) {
      await freshHost();
      await realBrowser(async () => {
        await page.open(`${hostBase}/host/index.html`);
        assert.ok(await page.until(BANNER));
        await page.js(`${ALLOW}.click()`);
        assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), `${change}: started`);
        await visit();
        assert.ok(await eventually(() => snapshots().length > 0), `${change}: recording`);
        await page.js(change);
        await page.wait(500);
        srv.events.length = 0;
        await page.js(`document.body.insertAdjacentHTML("afterbegin", "<p>aftersecret</p>")`);
        await visit();
        await page.wait(7000);
        assert.ok(!recorded().includes("aftersecret"), `${change}: recorded after the change`);
        assert.deepEqual(heatmapAddresses().filter((u) => /pricing|billing/.test(u)), [], `${change}: heatmap`);
      });
    }
  });

  // Allows on the home page and waits until a recording is going out.
  async function recordHomePage() {
    await page.open(`${hostBase}/host/index.html`);
    assert.ok(await page.until(BANNER));
    await page.js(`${ALLOW}.click()`);
    assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), "recording started");
    await visit();
    assert.ok(await eventually(() => snapshots().length > 0), "a recording was sent");
  }

  async function deny() {
    await page.js(`${FOOTER_BUTTON}.click()`);
    const reloaded = page.next("Page.loadEventFired");
    await page.js(`${DENY}.click()`);
    await reloaded;
  }

  realTest("real PostHog: a page restored by Back after Don't allow sends nothing and keeps nothing", async () => {
    await freshHost();
    await realBrowser(async () => {
      await recordHomePage();
      await page.open(`${hostBase}/host/terms.html`);
      await deny();
      await page.wait(1000);
      srv.log.length = 0;
      srv.events.length = 0;
      const navigations = [];
      page.listeners.add((m) => {
        if (m.method === "Page.frameNavigated") navigations.push(m.params.type);
      });
      await page.js("history.back()");
      await page.wait(2000);
      assert.ok(navigations.includes("BackForwardCacheRestore"), `the home page came from the cache: ${navigations}`);
      await visit();
      // Longer than the recorder's and the heatmap's send intervals.
      await page.wait(7000);
      assert.deepEqual(srv.events.map((e) => e.event), []);
      assert.deepEqual(posthogRequests().map((r) => r.path), []);
      assert.deepEqual(await storage(), { local: ["ownflow_analytics_consent"], session: [], cookie: "" });
    });
  });

  realTest("real PostHog: Don't allow in another tab stops this one, and nothing queued is sent", async () => {
    await freshHost();
    const first = page;
    let second;
    try {
      await realBrowser(async () => {
        await recordHomePage();
      });
      second = await chrome.newTab();
      page = second;
      await realBrowser(async () => {
        await page.open(`${hostBase}/host/terms.html`);
        assert.ok(await page.until("window.posthog && window.posthog.sessionRecordingStarted()", 8000), "second tab records");
        await visit();
        // The banner is opened in the first tab, what both tabs had to send goes
        // out, then one event is left in the second tab's queue.
        page = first;
        await page.js(`${FOOTER_BUTTON}.click()`);
        await page.wait(6000);
        await second.js("window.posthog.capture('queued_before_deny'); 0");
        srv.log.length = 0;
        srv.events.length = 0;
        const reloaded = page.next("Page.loadEventFired");
        await page.js(`${DENY}.click()`);
        await reloaded;
        page = second;
        await page.wait(1500);
        await visit();
        await page.wait(7000);
        assert.deepEqual(srv.events.map((e) => e.event), []);
        assert.deepEqual(posthogRequests().map((r) => r.path), []);
        assert.deepEqual(await storage(), { local: ["ownflow_analytics_consent"], session: [], cookie: "" });
      });
    } finally {
      page = first;
      await second?.close();
    }
  });

  realTest("real PostHog: a reader's id and click ids reach neither PostHog nor its storage", async () => {
    await freshHost();
    await realBrowser(async () => {
      const loaded = page.next("Page.loadEventFired");
      await page.send("Page.navigate", {
        url: `${hostBase}/host/download.html?utm_source=a&gclid=junkclick&fbclid=junkfb&mc_eid=junkreader&ref=junkref#junkpair=1`,
        referrer: "https://news.example.com/read?mc_eid=junkreferrer",
        referrerPolicy: "unsafeUrl",
      });
      await loaded;
      assert.ok(await page.until(BANNER));
      await page.js(`${ALLOW}.click()`);
      assert.ok(await page.until("window.posthog && window.posthog.__loaded"), "PostHog loaded");
      await visit();
      assert.ok(await eventually(() => heatmapAddresses().some((u) => u.includes("download.html"))), "a heatmap was sent");
      const stored = await page.js("JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)])");
      assert.match(stored, /news\.example\.com\/read/, "PostHog stored the referrer to check");
      for (const [label, text] of [
        ["events", JSON.stringify(srv.events) + recorded()],
        ["storage", stored],
        ["requests", posthogRequests().map((r) => `${r.path} ${r.referer}`).join("\n")],
      ]) {
        assert.ok(!/junk/.test(text), `${label}: ${text.match(/.{0,60}junk.{0,20}/)?.[0]}`);
      }
    });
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
        const asked = srv.log.filter((r) => r.path === `/on/${LIBRARY}`);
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
    for (const fragment of ["#site-analytics", "#top", "#my-error-section", "#access_token_notes", "#retention"]) {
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

  test("sign-in: the names that stay keep their spelling and order, and every other name goes", async () => {
    await fresh();
    await page.open(
      `${base}/on/support.html?utm_source=a&ref=b%20c&c%6Fde=${CODE}&utm_content=a+b&code=${CODE}&state=${STATE}&utm_term=x%2By&flag&type=magiclink`
    );
    assert.equal(await page.js("location.search"), "?utm_source=a&utm_content=a+b&utm_term=x%2By");
    assert.equal(await page.js("location.pathname"), "/on/support.html");
    await page.open(`${base}/on/support.html?code=${CODE}&code=${STATE}`);
    assert.equal(await page.js("location.search"), "", "all copies of a name go, and the empty query leaves no ?");
    assert.equal(await page.js(ADDRESS), `${base}/on/support.html`);
  });

  test("address: a reader's id, click ids and pairs in the fragment go; what the site reads stays", async () => {
    await fresh();
    await page.open(
      `${base}/on/support.html?utm_source=a&gclid=g1&fbclid=f1&msclkid=m1&mc_eid=r1&_hsenc=h1&mkt_tok=t1&ref=r2&plan=pro&src=cleanup_try&currency=eur&still=1&utm_id=7&ownflow_internal=1`
    );
    assert.equal(await page.js("location.search"), "?utm_source=a&plan=pro&src=cleanup_try&currency=eur&still=1&utm_id=7&ownflow_internal=1");
    for (const [fragment, kept] of [["#mc_eid=r1", ""], ["#a=b", ""], ["#/reader/1", ""], ["#retention", "#retention"]]) {
      await fresh();
      await page.open(`${base}/on/privacy.html${fragment}`);
      assert.equal(await page.js("location.hash"), kept, fragment);
    }
  });

  test("address: src stays only as a short snake_case id, as the Mac app's upgrade link sends it", async () => {
    await fresh();
    for (const value of ["cleanup_try", "welcome_hour_used", "a".repeat(40)]) {
      await page.open(`${base}/on/support.html?plan=pro&src=${value}`);
      assert.equal(await page.js("location.search"), `?plan=pro&src=${value}`);
    }
    for (const pair of [
      `src=${"a".repeat(41)}`,
      "src=Paywall",
      "src=a-b",
      "src=a.b",
      "src=john%40example.com",
      "src=%6a%6f",
      "src=a+b",
      "src=a=b",
      "src=",
      "src",
      "Src=cleanup_try",
    ]) {
      await page.open(`${base}/on/support.html?plan=pro&${pair}`);
      assert.equal(await page.js("location.search"), "?plan=pro", pair);
    }
    // It reaches PostHog with the page address.
    await allowOn(`${base}/on/support.html?plan=pro&src=cleanup_try`);
    await page.js("window.posthog.capture('probe', { $current_url: location.href })");
    assert.equal((await captured("probe"))[0][2].$current_url, `${base}/on/support.html?plan=pro&src=cleanup_try`);
  });

  test("no scroll depth leaves for a pricing page, carried onto a later event included", async () => {
    await fresh();
    await allowOn(`${base}/on/support.html`);
    const depth = {
      $prev_pageview_max_scroll: 900,
      $prev_pageview_max_scroll_percentage: 0.9,
      $prev_pageview_last_scroll: 900,
      $prev_pageview_last_scroll_percentage: 0.9,
      $prev_pageview_max_content: 1500,
      $prev_pageview_max_content_percentage: 1,
      $prev_pageview_last_content: 1500,
      $prev_pageview_last_content_percentage: 1,
      $prev_pageview_duration: 4,
    };
    const sent = async (name, previous) => {
      await page.js(`window.posthog.capture('${name}', ${JSON.stringify({ ...depth, $prev_pageview_pathname: previous })})`);
      return Object.keys((await captured(name))[0][2]).filter((k) => k.startsWith("$prev_pageview_"));
    };
    assert.equal((await sent("from_support", "/on/support.html")).length, 10, "kept elsewhere");
    assert.deepEqual(await sent("from_pricing", "/on/pricing.html"), ["$prev_pageview_duration", "$prev_pageview_pathname"]);
    await page.js("history.pushState(null, '', '/on/pricing')");
    assert.deepEqual(await sent("on_pricing", "/on/support.html"), ["$prev_pageview_duration", "$prev_pageview_pathname"]);
  });

  test("a library that does not match the hash does not run", async () => {
    await fresh();
    serveTampered = true;
    try {
      await page.open(`${base}/on/download.html`);
      assert.ok(await page.until(BANNER));
      await page.js(`${ALLOW}.click()`);
      assert.ok(await eventually(() => posthogRequests().length > 0), "the library was requested");
      await page.wait(500);
      assert.equal(await page.js("typeof window.posthog"), "undefined");
    } finally {
      serveTampered = false;
    }
  });

  test("banner: says the choice can be changed later, and on a small phone leaves Sign up free uncovered", async () => {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 667, deviceScaleFactor: 1, mobile: true });
    const { userAgent } = await page.send("Browser.getVersion");
    await page.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone) Safari" });
    try {
      await fresh();
      await page.open(`${base}/on/index.html`);
      assert.ok(await page.until(BANNER));
      await page.js("document.fonts.ready.then(() => 0)");
      assert.match(await page.js(`${BANNER}.textContent`), /Change it anytime under Analytics\./);
      // The sentence names the footer's button.
      assert.equal(await page.js(`${FOOTER_BUTTON}.textContent`), "Analytics");
      // On a phone the hero offers "Sign up free" in place of Download for Mac, which is hidden there. The banner
      // stands in the page after the keyboard section, so the hero's button is never under it: not on the first
      // screen, and not after the visitor has been further down and come back.
      assert.deepEqual(
        await page.js(`[${BANNER}.previousElementSibling.id, getComputedStyle(${BANNER}).position]`),
        ["iphone", "static"]
      );
      const free = () => page.js(`(() => {
        const button = document.querySelector('[data-cta-id=home-hero_sign_up]');
        const r = button.getBoundingClientRect();
        return [r.top + 3, r.top + r.height / 2, r.bottom - 3]
          .every((y) => button.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      })()`);
      assert.equal(await free(), true);
      await page.js("window.scrollTo({ top: document.getElementById('agents').getBoundingClientRect().top + scrollY, behavior: 'instant' })");
      await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
      assert.equal(await free(), true);
    } finally {
      await page.send("Emulation.setUserAgentOverride", { userAgent });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("address: every name a script of the site reads is one that stays", () => {
    const source = fs.readFileSync(path.join(SITE, "analytics.js"), "utf8");
    const kept = JSON.parse(source.match(/const KEPT_QUERY_NAMES = (\[[^\]]*\]);/)[1]);
    // billing.js reads these before analytics.js takes them out of the address.
    const signIn = ["code", "error", "error_description"];
    const read = new Set();
    for (const name of ["analytics.js", "billing.js", "site.js", "contact.js", "legal.js", "_src/home/v7.js", "_src/home/story-kit.js", "home-v7.js", "home-v6.js", "home-v5.js", "_src/home/v3.js", "_src/home/core.js"]) {
      const script = fs.readFileSync(path.join(SITE, name), "utf8");
      for (const [, param] of script.matchAll(/(?:searchParams\.get|URLSearchParams\([^)]*\)\.get|OF\.param)\(\s*["']([^"']+)["']/g)) {
        read.add(param);
      }
    }
    assert.ok(read.has("plan") && read.has("still") && read.has("ownflow_internal"), [...read].join(", "));
    for (const param of read) assert.ok(signIn.includes(param) || kept.includes(param), `${param} is read and does not stay`);
  });

  test("an address inside an event is cleaned too, such as page speed's record of the navigation", async () => {
    await fresh();
    await allowOn(`${base}/on/download.html`);
    const opened = `${base}/on/download.html?utm_source=a&code=${CODE}&mc_eid=r1#pair=1`;
    const clean = `${base}/on/download.html?utm_source=a`;
    await page.js(`window.posthog.capture('$web_vitals', {
      $current_url: '${opened}',
      $web_vitals_LCP_event: { navigationURL: '${opened}', $current_url: '${opened}', value: 3 },
      entries: ['${opened}', 'https://news.example.com/a?b=1'],
      $heatmap_data: { '${opened}': [{ x: 1 }] },
    })`);
    const [sent] = await captured("$web_vitals");
    assert.deepEqual(sent[2], {
      $current_url: clean,
      $web_vitals_LCP_event: { navigationURL: clean, $current_url: clean, value: 3 },
      entries: [clean, "https://news.example.com/a?b=1"],
      $heatmap_data: { [clean]: [{ x: 1 }] },
    });
  });

  test("the referring address loses its query before PostHog can read it", async () => {
    for (const [referrer, expected] of [
      ["https://news.example.com/item?id=1&mc_eid=r1", "https://news.example.com/item"],
      [`${base}/on/support.html?utm_source=a&mc_eid=r1`, `${base}/on/support.html?utm_source=a`],
    ]) {
      await fresh();
      await storeChoice("granted");
      const loaded = page.next("Page.loadEventFired");
      await page.send("Page.navigate", { url: `${base}/on/download.html`, referrer, referrerPolicy: "unsafeUrl" });
      await loaded;
      assert.ok(await posthogStarted());
      assert.equal(await page.js("document.referrer"), expected);
    }
  });

  // Chrome also tells a restored page about the storage change. A browser may
  // not, so the restore has a listener of its own. A change made by the page
  // itself raises no storage event, which leaves only that one.
  test("a page shown again from the back/forward cache reads the choice again", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    const shown = (persisted) => page.js(`window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: ${persisted} })); 0`);
    await page.js("window.name = ''; localStorage.removeItem('ownflow_analytics_consent')");
    await shown(false);
    await page.wait(300);
    assert.equal(await page.js("typeof window.posthog"), "object", "a first show is left alone");
    let reloaded = false;
    page.next("Page.loadEventFired").then(() => (reloaded = true));
    await shown(true);
    await eventually(() => reloaded, 4000);
    assert.ok(reloaded, "the page reloads");
    await page.wait(150);
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual((await storage()).local, []);
    assert.ok(await page.until(BANNER), "asked again");
  });

  test("Do Not Track or Global Privacy Control turned on after Allow deletes what was stored", async () => {
    for (const source of [GPC_ON, DNT_ON]) {
      await fresh();
      await storeChoice("granted");
      await page.js(
        `localStorage.setItem('ph_${KEY}_posthog', '{}'); localStorage.setItem('ownflow_first_touch', '{}');
         localStorage.setItem('ownflow_internal', '1'); sessionStorage.setItem('ph_${KEY}_window_id', '1')`
      );
      srv.log.length = 0;
      await withSignal(source, async () => {
        await page.open(`${base}/on/index.html`);
        assert.deepEqual(await storage(), { local: ["ownflow_analytics_consent"], session: [], cookie: "" }, source);
        assert.deepEqual(posthogRequests(), [], source);
      });
    }
  });

  test("a real click on each pointer control of the home page, on whatever is under the pointer, sends exactly one event", async () => {
    // el.click() in the test above is not a visitor's click: a click lands on the icon inside a button, and a handler that
    // swaps the icon leaves that node off the page before analytics.js looks for the button around it.
    const { userAgent } = await page.send("Browser.getVersion");
    try {
      for (const size of [{ width: 1440, height: 900, mobile: false }, { width: 390, height: 844, mobile: true }]) {
        await page.send("Emulation.setUserAgentOverride", { userAgent: size.mobile ? "Mozilla/5.0 (iPhone) Safari" : userAgent });
        await fresh();
        await page.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1 });
        await allowOn(`${base}/on/index.html`);
        await page.js(NO_NAVIGATION);
        const ids = await page.js(`[...document.querySelectorAll('header a, main a, main button:not([data-try]), main summary, footer a')]
          .filter((e) => e.offsetWidth).map((e) => e.dataset.ctaId)`);
        assert.equal(ids.includes("home-header_download"), false);
        assert.ok(ids.includes(size.mobile ? "home-hero_sign_up" : "home-hero_download"));
        assert.equal(ids.length, size.mobile ? 26 : 28, `${size.width}: ${ids.length} controls`);
        const sent = () => page.js(`window.__ph.calls.filter((c) => c[0] === "capture" && /_click$/.test(c[1])).map((c) => c[2].cta_id)`);
        // The two pause controls appear on keyboard focus. The waves handle pointer presses.
        const keyboard = await page.js(`[...document.querySelectorAll("main .stop")]
          .filter(e => getComputedStyle(e).pointerEvents === "none").map(e => e.dataset.ctaId)`);
        assert.deepEqual(keyboard, ["home-hero_pause", "home-close_pause"]);
        for (const id of ids.filter(id => !keyboard.includes(id))) {
          const at = `document.querySelector('[data-cta-id=${id}]')`;
          await page.js(`${at}.scrollIntoView({ block: "center", behavior: "instant" })`);
          await page.wait(80);
          const spot = await page.js(`(() => { const e = ${at}, r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            return { x, y, reached: e.contains(document.elementFromPoint(x, y)) } })()`);
          assert.ok(spot.reached, `${size.width} ${id}: something covers it`);
          const before = (await sent()).length;
          const press = { x: spot.x, y: spot.y, button: "left", clickCount: 1 };
          await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...press });
          await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...press });
          assert.deepEqual((await sent()).slice(before), [id], `${size.width} ${id}`);
          if (id === "home-jobs_done") await page.js("document.querySelector('#agents dialog').close()");
        }
      }
    } finally {
      await page.send("Emulation.setUserAgentOverride", { userAgent });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("Enter and Space on a control of the home page send one event each", async () => {
    await fresh();
    await allowOn(`${base}/on/index.html`);
    await page.js(NO_NAVIGATION);
    const sent = async () => (await captured("cta_click")).map((c) => c[2].cta_id);
    const press = async (id, key) => {
      await page.js(`document.querySelector('[data-cta-id=${id}]').focus()`);
      await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
    };
    const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" };
    const space = { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " };
    await press("home-hero_pause", enter);
    await press("home-hero_pause", space);
    await press("home-close_pause", enter);
    await press("home-close_pause", space);
    await press("home-faq_consent", enter);
    await press("home-faq_consent", space);
    await press("home-plan_compare", enter);
    assert.deepEqual(await sent(), ["home-hero_pause", "home-hero_pause", "home-close_pause", "home-close_pause", "home-faq_consent", "home-faq_consent", "home-plan_compare"]);
  });

  test("both legal pages say what the browser keeps, the banner sums it up, and recordings have their row", () => {
    const read = (name) => fs.readFileSync(path.join(SITE, name), "utf8");
    const phrase = "random IDs and details of your visit (the page you arrived on, the site that sent you and campaign tags)";
    for (const name of ["privacy.html", "legal.html"]) assert.ok(read(name).includes(phrase), name);
    assert.ok(
      read("legal.html").includes(
        "identificadores aleatorios y datos de tu visita (la página a la que llegaste, el sitio que te envió y las etiquetas de campaña)"
      ),
      "legal.html in Spanish"
    );
    // The banner's own sentence, as designed: the same things in short, with the whole text behind its Privacy link.
    for (const sentence of [
      "This browser stores random IDs, visit details and how you found us.",
      "Este navegador guarda identificadores aleatorios, datos de tu visita y cómo nos encontraste.",
    ]) assert.ok(read("analytics.js").includes(sentence), sentence);
    assert.match(
      read("privacy.html"),
      /Site recordings, if you allowed them<\/span><\/th>\s*<td><span class="cell-label">Kept for<\/span><span class="cell-value">30 days\./
    );
  });

  test("a Chrome profile still being written to is removed on a later try", async (t) => {
    let tries = 0;
    t.mock.method(fs, "rmSync", () => {
      tries += 1;
      if (tries < 3) throw Object.assign(new Error("directory not empty"), { code: "ENOTEMPTY" });
    });
    await removeProfile("/nowhere/profile");
    assert.equal(tries, 3);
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
    await page.js("document.querySelector('a[href=\"pricing\"]').click()");
    await loaded;
    await page.wait(150);
    assert.equal(await page.js("location.pathname"), "/on/pricing");
    assert.equal(await page.js("document.referrer"), `${base}/on/`);
  });

  realTest("real PostHog: a page that opened with sign-in values sends none of them and stores none", async () => {
    await fresh();
    await asAVisitor();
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
    // Leaving the page sends what is still held, page speed among it. That takes
    // the address from the browser's record of the navigation, which has the code.
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 5, y: 300, button: "left", clickCount: 1 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 5, y: 300, button: "left", clickCount: 1 });
    await page.wait(300);
    await page.open(`${base}/on/support.html`);
    const vitals = () =>
      srv.events.some((e) => e.event === "$web_vitals" && JSON.stringify(e.properties).includes("/download.html"));
    assert.ok(await eventually(vitals), `page speed of the first page; events ${srv.events.map((e) => e.event)}`);
    assert.ok(await eventually(() => srv.events.some((e) => e.event === "$pageleave")), "the first page was left");
    await page.wait(1000);
    assertNoSignInValues(JSON.stringify(srv.events), "every event, after leaving the page");
    assertNoSignInValues(
      posthogRequests().map((r) => `${r.path} ${r.query} ${r.referer}`).join("\n"),
      "requests to PostHog after leaving the page"
    );
    console.log("real PostHog pageview address:", pageview.properties.$current_url);
    console.log("real PostHog storage keys checked:", Object.keys(stored).join(", "));
  });

  realTest("real PostHog: events reach the API host, nothing else is contacted", async () => {
    await fresh();
    await asAVisitor();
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

// Needs no Chrome. A change to the file without the hash, or the other way
// round, would leave the live site with no analytics and nothing to show it.
test("the library is this site's own copy of one release, with its licence and a matching hash", () => {
  const file = fs.readFileSync(path.join(SITE, LIBRARY));
  assert.equal(LIBRARY_INTEGRITY, sha384(file));
  const version = /posthog-js-(\d+\.\d+\.\d+)\//.exec(LIBRARY)[1];
  assert.ok(file.includes(`LIB_VERSION="${version}"`), `${LIBRARY} is not version ${version}`);
  const licence = fs.readFileSync(path.join(SITE, path.dirname(LIBRARY), "LICENSE"), "utf8");
  assert.match(licence, /Apache License/);
  assert.match(licence, /MIT License/);
  // The minified file keeps no notices of what it bundles, so they sit beside it.
  const notices = fs.readFileSync(path.join(SITE, path.dirname(LIBRARY), "THIRD-PARTY-NOTICES"), "utf8");
  assert.ok(notices.includes(`posthog-js ${version}`), "the notices are for another release");
  for (const name of ["rrweb", "fflate", "preact", "base64-arraybuffer", "DOMPurify", "web-vitals"]) {
    assert.match(notices, new RegExp(`^${name}\\b`, "m"), name);
  }
  for (const holder of ["SmartX", "Arjun Barrett", "Jason Miller", "Niklas von Hertzen", "Cure53", "Google LLC"]) {
    assert.ok(notices.includes(holder), holder);
  }
  // Jekyll does not publish folders that start with "_" or ".".
  assert.deepEqual(LIBRARY.split("/").filter((part) => /^[_.]/.test(part)), []);
});

// Needs no Chrome. The rule of ticket 3.78 is written down where the next person edits a page.
test("README: states that no page sends the browser on to a URL taken from its query or fragment", () => {
  const readme = fs.readFileSync(path.join(SITE, "README.md"), "utf8");
  const lines = readme.split("\n").filter((line) => /No page sends the browser on to a URL taken from its query or fragment/.test(line));
  assert.equal(lines.length, 1, "exactly one line states the rule");
});
