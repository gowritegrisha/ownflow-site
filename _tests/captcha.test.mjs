// Tests for the sign-up security check page (captcha.html, .css and .js). Run from
// the repo root:
//
//   node --test _tests/captcha.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH overrides the macOS
// default). Without Chrome the browser cases are skipped, and a run that skips
// them is not a pass.
//
// Three parts:
// - Static checks of the three files and of the rest of the site.
// - The message contract, with captcha.js run in Node against a fake window. This
//   is where the exact target origin "tauri://localhost" is checked: Chrome can't
//   serve a parent page on that origin.
// - The page in headless Chrome, served from 127.0.0.1 with extensionless paths
//   like GitHub Pages. Turnstile's api.js is replaced by a fake that solves at
//   once, then expires, solves again, fails and times out. Only 127.0.0.1 and
//   localhost are reachable; any other request is failed and reported. For the
//   framed cases the server swaps two constants in the served captcha.js: the
//   Mac parent becomes http://localhost:<port>, a real origin the test can serve,
//   and the empty site key becomes Cloudflare's always-pass test key.
//
// OWNFLOW_REAL_TURNSTILE=1 adds one case that loads Cloudflare's real api.js
// with that test key, to show the page's CSP lets the real widget run, and with
// the forced-interactive test key, to measure the visible widget in the Mac
// app's 300 x 65 frame. It needs the network, and is skipped otherwise.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAC_PARENT = "tauri://localhost";
const IPHONE_HANDLER = "ownflow_captcha";
const TURNSTILE_API = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=ownflowCaptchaReady";
const CSP =
  "default-src 'none'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'";
// Cloudflare's documented test site key that always passes, on any hostname.
const TEST_KEY = "1x00000000000000000000AA";
// Cloudflare's documented test site key that always shows the interactive challenge.
const TEST_KEY_INTERACTIVE = "3x00000000000000000000FF";
const SOURCE_LINES = {
  parent: 'var MAC_PARENT = "tauri://localhost";',
  // whatever key the file holds, or none
  key: /var SITE_KEY = "[^"]*";/,
};
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};
// Distinct values, so a search for them can't match by chance.
const TOKEN_A = "token_a_6c1e9f";
const TOKEN_B = "token_b_0d7a24";
const REAL_TURNSTILE = process.env.OWNFLOW_REAL_TURNSTILE === "1";

function read(rel, root = SITE) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

// captcha.js with test values in place of the shipped constants. A key of "" empties the slot.
function source({ parent = null, key = null } = {}) {
  let js = read("captcha.js");
  if (parent) js = js.replace(SOURCE_LINES.parent, `var MAC_PARENT = ${JSON.stringify(parent)};`);
  if (key !== null) {
    assert.match(js, SOURCE_LINES.key);
    js = js.replace(SOURCE_LINES.key, `var SITE_KEY = ${JSON.stringify(key)};`);
  }
  return js;
}

// ---- static checks ---------------------------------------------------------

// Every problem with the page's files, as text. [] means the page is as specified.
function staticProblems(root = SITE) {
  const problems = [];
  const html = read("captcha.html", root);
  const source_js = read("captcha.js", root);
  // The code without its comments, which describe the rules in words.
  const js = source_js.replace(/\/\*[\s\S]*?\*\//g, "");
  const head = (/<head>([\s\S]*?)<\/head>/.exec(html) || [])[1] || "";
  const tags = head.replace(/<!--[\s\S]*?-->/g, "").match(/<[a-z][^>]*>/gi) || [];
  if (tags[0] !== '<meta charset="utf-8">') problems.push("the charset is not the first tag");
  if (tags[1] !== `<meta http-equiv="Content-Security-Policy" content="${CSP}">`) {
    problems.push("the CSP meta is not the second tag, or its policy changed");
  }
  if (!/<meta name="robots" content="noindex, nofollow">/.test(head)) problems.push("no noindex");
  if (!/<meta name="referrer" content="strict-origin">/.test(head)) problems.push("the referrer policy changed");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const srcs = scripts.map((m) => (/\bsrc="([^"]*)"/.exec(m[1]) || [])[1] || "(inline)");
  if (JSON.stringify(srcs) !== JSON.stringify(["captcha.js"])) problems.push(`scripts in the page: ${srcs.join(", ")}`);
  if (scripts.some((m) => m[2].trim())) problems.push("an inline script");
  if (/analytics\.js|billing\.js|posthog|supabase|site\.js/i.test(html)) problems.push("the page names another site script");
  const links = [...html.matchAll(/<link\b[^>]*\bhref="([^"]*)"/gi)].map((m) => m[1]);
  if (JSON.stringify(links) !== JSON.stringify(["favicon.svg", "captcha.css"])) problems.push(`links: ${links.join(", ")}`);
  // The script: its constants, one way to load Turnstile, one way out for the token.
  if (!js.includes(SOURCE_LINES.parent)) problems.push("MAC_PARENT is not tauri://localhost");
  if (!js.includes(`var IPHONE_HANDLER = "${IPHONE_HANDLER}";`)) problems.push("IPHONE_HANDLER changed");
  const urls = [...js.matchAll(/"([a-z]+:\/\/[^"]*)"/g)].map((m) => m[1]);
  if (JSON.stringify(urls) !== JSON.stringify([MAC_PARENT, "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload="])) {
    problems.push(`URLs in captcha.js: ${urls.join(", ")}`);
  }
  const posts = js.match(/\b\w+\.postMessage\([^)]*\)/g) || [];
  if (JSON.stringify(posts) !== JSON.stringify(["handler.postMessage(message)", "parent.postMessage(message, MAC_PARENT)"])) {
    problems.push(`postMessage calls: ${posts.join(" | ")}`);
  }
  if (/["']\*["']/.test(js)) problems.push('captcha.js has a "*" string');
  for (const [name, pattern] of [
    ["storage", /localStorage|sessionStorage|indexedDB|document\.cookie|caches\./],
    ["console", /console\./],
    ["network", /fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/],
    ["navigation", /location\.(href|assign|replace|search|hash)\s*[=(]|history\.|window\.open\s*\(/],
    ["DOM text", /innerHTML|outerHTML|textContent|insertAdjacent|setAttribute/],
    ["message listener", /addEventListener\(\s*["']message/],
  ]) {
    if (pattern.test(js)) problems.push(`captcha.js uses ${name}`);
  }
  return problems;
}

describe("captcha page: static checks", () => {
  test("the page, its CSP, its two scripts and its noindex are as specified", () => {
    assert.deepEqual(staticProblems(), []);
  });

  test("a copy that also loads analytics.js, posts to \"*\" or stores the token fails the checks", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-captcha-copy-"));
    try {
      const mutate = (file, from, to) => {
        for (const f of ["captcha.html", "captcha.js"]) fs.writeFileSync(path.join(tmp, f), read(f));
        const text = read(file);
        assert.ok(text.includes(from), `${from} is in ${file}`);
        fs.writeFileSync(path.join(tmp, file), text.replace(from, to));
        return staticProblems(tmp);
      };
      assert.notDeepEqual(mutate("captcha.html", '<script src="captcha.js"></script>', '<script src="captcha.js"></script>\n  <script src="analytics.js"></script>'), []);
      assert.notDeepEqual(mutate("captcha.js", "parent.postMessage(message, MAC_PARENT)", 'parent.postMessage(message, "*")'), []);
      assert.notDeepEqual(mutate("captcha.js", "function hand(token) {", "function hand(token) {\n    sessionStorage.setItem(\"t\", token);"), []);
      assert.notDeepEqual(mutate("captcha.html", "connect-src 'none'", "connect-src *"), []);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("no other page links to the captcha page, and the sitemap leaves it out", () => {
    const pages = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(html|js|xml|txt)$/.test(entry.name) && !/^captcha\./.test(entry.name)) pages.push(full);
      }
    };
    walk(SITE);
    assert.ok(pages.length > 10, "the walk found the site's pages");
    // billing.js sends Supabase a captchaToken, so there the word is allowed and a link to the page is not.
    const link = /["'`/]captcha(\.html)?["'`?#]/i;
    const naming = pages
      .filter((p) => (path.relative(SITE, p) === "billing.js" ? link : /captcha/i).test(fs.readFileSync(p, "utf8")))
      .map((p) => path.relative(SITE, p));
    assert.deepEqual(naming, []);
  });
});

// ---- the message contract, in Node -------------------------------------------

// Runs captcha.js against a fake window. Returns what it did.
function run({ framing = "top", ancestors = [], handler = false, key = TEST_KEY } = {}) {
  const out = { posts: [], handled: [], scripts: [], renders: [] };
  const element = { id: "captcha" };
  const document = {
    head: { appendChild: (el) => out.scripts.push(el) },
    createElement: (tag) => ({ tag }),
    getElementById: (id) => (id === "captcha" ? element : null),
  };
  const win = {};
  const parent = { postMessage: (message, target) => out.posts.push({ message, target }) };
  win.window = win;
  win.self = win;
  win.document = document;
  win.location = { ancestorOrigins: ancestors };
  if (framing === "top") {
    win.top = win;
    win.parent = win;
  } else if (framing === "child") {
    win.top = parent;
    win.parent = parent;
  } else if (framing === "grandchild") {
    win.top = { postMessage: () => out.posts.push({ wrong: "top" }) };
    win.parent = parent;
  }
  if (framing === "no-ancestor-origins") {
    win.top = parent;
    win.parent = parent;
    win.location = {};
  }
  if (handler) {
    win.webkit = { messageHandlers: { [IPHONE_HANDLER]: { postMessage: (message) => out.handled.push(message) } } };
  }
  win.turnstile = { render: (el, opts) => out.renders.push({ el, opts }) };
  vm.runInNewContext(source({ key }), win, { filename: "captcha.js" });
  out.ready = () => {
    assert.equal(out.scripts.length, 1);
    assert.equal(typeof win.ownflowCaptchaReady, "function");
    win.ownflowCaptchaReady();
    assert.equal(out.renders.length, 1);
    assert.equal(out.renders[0].el, element);
    return out.renders[0].opts;
  };
  return out;
}

describe("captcha page: message contract", () => {
  test("framed by tauri://localhost: loads Turnstile, then posts only { token } to tauri://localhost", () => {
    const out = run({ framing: "child", ancestors: [MAC_PARENT] });
    assert.deepEqual(out.scripts.map((s) => ({ tag: s.tag, src: s.src })), [{ tag: "script", src: TURNSTILE_API }]);
    const opts = out.ready();
    assert.equal(opts.sitekey, TEST_KEY);
    assert.equal(opts.action, "app_email");
    assert.equal(opts.appearance, "interaction-only");
    assert.equal(opts.size, "normal");
    assert.equal(opts["response-field"], false);
    opts.callback(TOKEN_A);
    assert.equal(out.posts.length, 1);
    assert.equal(out.posts[0].target, MAC_PARENT);
    assert.deepEqual(Object.keys(out.posts[0].message), ["token"]);
    assert.equal(out.posts[0].message.token, TOKEN_A);
    assert.deepEqual(out.handled, []);
  });

  test("expiry, failure, timeout and an unsupported browser each post an empty token", () => {
    const out = run({ framing: "child", ancestors: [MAC_PARENT] });
    const opts = out.ready();
    opts.callback(TOKEN_A);
    opts["expired-callback"]();
    opts.callback(TOKEN_B);
    assert.equal(opts["error-callback"](300010), true, "the error is handled, so Turnstile logs nothing");
    opts["timeout-callback"]();
    opts["unsupported-callback"]();
    assert.deepEqual(
      out.posts.map((p) => [p.message.token, p.target]),
      [TOKEN_A, "", TOKEN_B, "", "", ""].map((t) => [t, MAC_PARENT])
    );
    for (const p of out.posts) assert.deepEqual(Object.keys(p.message), ["token"]);
  });

  test("a token that isn't a string of at most 2048 characters goes as an empty token", () => {
    const out = run({ framing: "child", ancestors: [MAC_PARENT] });
    const opts = out.ready();
    const longest = "t".repeat(2048);
    opts.callback(longest);
    opts.callback("t".repeat(2049));
    opts.callback(undefined);
    opts.callback({ token: TOKEN_A });
    assert.deepEqual(out.posts.map((p) => p.message.token), [longest, "", "", ""]);
  });

  test("top-level with an ownflow_captcha handler: the handler gets { token }, and nothing is posted to a window", () => {
    const out = run({ framing: "top", handler: true });
    const opts = out.ready();
    opts.callback(TOKEN_A);
    opts["expired-callback"]();
    // Copied out of the script's realm, so deepEqual compares values only.
    assert.deepEqual(out.handled.map((m) => ({ ...m })), [{ token: TOKEN_A }, { token: "" }]);
    for (const m of out.handled) assert.deepEqual(Object.keys(m), ["token"]);
    assert.deepEqual(out.posts, []);
  });

  for (const [name, setup] of [
    ["top-level with no handler (a browser tab)", { framing: "top" }],
    ["framed by another origin", { framing: "child", ancestors: ["https://example.com"] }],
    ["framed by http://localhost (a dev build)", { framing: "child", ancestors: ["http://localhost:1420"] }],
    ["framed by an origin that only starts like the Mac app's", { framing: "child", ancestors: ["tauri://localhost.example.com"] }],
    ["framed twice, the outer page the Mac app's", { framing: "grandchild", ancestors: ["https://example.com", MAC_PARENT] }],
    ["framed twice, the inner page the Mac app's", { framing: "grandchild", ancestors: [MAC_PARENT, "https://example.com"] }],
    ["framed in a browser with no ancestorOrigins", { framing: "no-ancestor-origins" }],
    ["framed by another origin, with the iPhone handler present", { framing: "child", ancestors: ["https://example.com"], handler: true }],
    ["framed by the Mac app's page, with an empty site key", { framing: "child", ancestors: [MAC_PARENT], key: "" }],
    ["top-level with the handler, with an empty site key", { framing: "top", handler: true, key: "" }],
  ]) {
    test(`${name}: no Turnstile script, no widget, no message`, () => {
      const out = run(setup);
      assert.deepEqual(out.scripts, []);
      assert.deepEqual(out.renders, []);
      assert.deepEqual(out.posts, []);
      assert.deepEqual(out.handled, []);
    });
  }
});

// ---- in Chrome ---------------------------------------------------------------

// The fake Turnstile: records what it was asked to render, then runs every callback once.
const FAKE_TURNSTILE = `(() => {
  const onload = new URL(document.currentScript.src).searchParams.get("onload");
  window.turnstile = {
    render(el, opts) {
      window.__fake_render = (window.__fake_render || []).concat([{
        el: el.id, sitekey: opts.sitekey, appearance: opts.appearance, size: opts.size,
        response_field: opts["response-field"],
      }]);
      setTimeout(() => {
        opts.callback(${JSON.stringify(TOKEN_A)});
        opts["expired-callback"]();
        opts.callback(${JSON.stringify(TOKEN_B)});
        opts["error-callback"](300010);
        opts["timeout-callback"]();
      }, 0);
      return "fake_widget";
    },
  };
  window[onload]();
})();`;
const SEQUENCE = [TOKEN_A, "", TOKEN_B, "", ""];

// Runs in every document before its own scripts: records CSP violations, and in the
// iPhone case adds the app's message handler.
const HARNESS = `(() => {
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI));
})();`;
const IPHONE = `(() => {
  if (window.top !== window) return;
  window.__handled = [];
  window.webkit = { messageHandlers: { ${IPHONE_HANDLER}: { postMessage: (m) => window.__handled.push(JSON.parse(JSON.stringify(m))) } } };
})();`;

function startServer() {
  const srv = { config: { parent: null, key: TEST_KEY } };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/__parent") {
      // A page that frames src and records every message it receives.
      const src = url.searchParams.get("src") || "";
      res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" });
      res.end(
        `<!doctype html><meta charset="utf-8"><title>parent</title><link rel="icon" href="data:,">` +
          `<script>window.__got = []; addEventListener("message", (e) => __got.push({ origin: e.origin, keys: Object.keys(e.data || {}), token: e.data && e.data.token }));</script>` +
          `<iframe src="${src.replace(/"/g, "&quot;")}" width="300" height="65"></iframe>`
      );
      return;
    }
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    let file = path.join(SITE, rel);
    if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const body = rel === "captcha.js" ? source(srv.config) : fs.readFileSync(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      srv.server = server;
      srv.port = server.address().port;
      resolve(srv);
    })
  );
}

describe("captcha page in Chrome", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}, so this run is not a pass` }, () => {
  let chrome;
  let page;
  let srv;
  let base;
  let other;
  let real = false;
  const requests = [];
  const offsite = [];
  const sessions = new Set();

  function sendTo(sessionId, method, params = {}) {
    const id = ++page.id;
    page.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => page.waiting.set(id, { resolve, reject }));
  }

  async function prepare(sessionId) {
    const send = (method, params) => (sessionId ? sendTo(sessionId, method, params) : page.send(method, params));
    await send("Network.enable");
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    await send("Page.enable").catch(() => {});
    await send("Page.addScriptToEvaluateOnNewDocument", { source: HARNESS }).catch(() => {});
    await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  }

  before(async () => {
    srv = await startServer();
    base = `http://127.0.0.1:${srv.port}`;
    other = `http://localhost:${srv.port}`;
    chrome = await launchChrome("ownflow-captcha-chrome-");
    page = chrome.page;
    page.ws.addEventListener("close", () => {
      for (const { reject } of page.waiting.values()) reject(new Error("Chrome closed the DevTools connection"));
      page.waiting.clear();
    });
    page.listeners.add(async (msg) => {
      const reply = (method, params) => (msg.sessionId ? sendTo(msg.sessionId, method, params) : page.send(method, params));
      if (msg.method === "Target.attachedToTarget") {
        // A frame on another site runs in its own process: watch it the same way.
        const sessionId = msg.params.sessionId;
        sessions.add(sessionId);
        await prepare(sessionId).catch(() => {});
        await sendTo(sessionId, "Runtime.runIfWaitingForDebugger").catch(() => {});
      } else if (msg.method === "Network.requestWillBeSent") {
        requests.push({ url: msg.params.request.url, type: msg.params.type, session: msg.sessionId || null });
      } else if (msg.method === "Fetch.requestPaused") {
        const { requestId, request } = msg.params;
        if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(request.url)) {
          reply("Fetch.continueRequest", { requestId }).catch(() => {});
        } else if (request.url.startsWith("https://challenges.cloudflare.com/") && real) {
          reply("Fetch.continueRequest", { requestId }).catch(() => {});
        } else if (request.url === TURNSTILE_API) {
          reply("Fetch.fulfillRequest", {
            requestId,
            responseCode: 200,
            responseHeaders: [{ name: "Content-Type", value: "text/javascript" }],
            body: Buffer.from(FAKE_TURNSTILE).toString("base64"),
          }).catch(() => {});
        } else {
          offsite.push(request.url);
          reply("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
        }
      }
    });
    await prepare(null);
  });

  after(async () => {
    srv?.server.closeAllConnections();
    srv?.server.close();
    if (!chrome) return;
    await page.open("about:blank").catch(() => {});
    await chrome.close().catch(() => {});
  });

  async function fresh(config) {
    await page.open("about:blank");
    srv.config = { parent: null, key: TEST_KEY, ...config };
    requests.length = 0;
    offsite.length = 0;
    sessions.clear();
    page.problems.length = 0;
  }

  // The value of expression inside the framed captcha page, which runs in its own process.
  async function inCaptchaFrame(expression) {
    for (const sessionId of sessions) {
      const reply = await sendTo(sessionId, "Runtime.evaluate", {
        expression: `location.href === ${JSON.stringify(`${base}/captcha`)} ? { value: (${expression}) } : null`,
        returnByValue: true,
      }).catch(() => null);
      const result = reply?.result?.value;
      if (result) return result.value;
    }
    throw new Error("no session runs the framed captcha page");
  }

  const turnstileRequests = () => requests.filter((r) => r.url.startsWith("https://challenges.cloudflare.com/"));
  const parentOf = (src, origin = other) => `${origin}/__parent?src=${encodeURIComponent(src)}`;

  // What the page's own origin holds after a run.
  async function stored() {
    const { cookies } = await page.send("Network.getCookies", { urls: [base, other] });
    return { cookies: cookies.length };
  }

  test("framed by the allowed parent: the parent gets only { token } messages, from the page's origin", async () => {
    await fresh({ parent: other });
    await page.open(parentOf(`${base}/captcha`));
    assert.ok(await page.until("window.__got.length >= 5"), "five messages arrived");
    await page.wait(200);
    const got = await page.js("window.__got");
    assert.deepEqual(got, SEQUENCE.map((token) => ({ origin: base, keys: ["token"], token })));
    assert.deepEqual(turnstileRequests().map((r) => r.url), [TURNSTILE_API]);
    assert.ok(sessions.size >= 1, "the page ran in its own process, watched");
    assert.deepEqual(offsite, []);
    assert.deepEqual(page.problems, []);
  });

  test("framed by its own origin, by another origin, or twice: no Turnstile request, no widget, no message", async () => {
    for (const [name, config, url] of [
      ["same origin", { parent: other }, parentOf(`${base}/captcha`, base)],
      ["the shipped Mac parent, served from localhost", { parent: null }, parentOf(`${base}/captcha`)],
      ["twice, allowed parent outside", { parent: other }, parentOf(parentOf(`${base}/captcha`, base))],
      ["the shipped page as is", { parent: null, key: null }, parentOf(`${base}/captcha`)],
    ]) {
      await fresh(config);
      await page.open(url);
      await page.wait(400);
      assert.deepEqual(await page.js("window.__got"), [], name);
      assert.deepEqual(turnstileRequests(), [], name);
      assert.deepEqual(offsite, [], name);
      assert.deepEqual(page.problems, [], name);
    }
  });

  test("opened directly in a tab: only the page's own files load, nothing from Cloudflare, no widget", async () => {
    await fresh({ parent: other });
    await page.open(`${base}/captcha`);
    await page.wait(300);
    const paths = new Set(requests.map((r) => new URL(r.url).origin === base && new URL(r.url).pathname));
    for (const p of ["/captcha", "/captcha.css", "/captcha.js"]) assert.ok(paths.has(p), `${p} loaded`);
    assert.deepEqual([...paths].filter((p) => !["/captcha", "/captcha.css", "/captcha.js", "/favicon.svg"].includes(p)), []);
    assert.equal(await page.js("document.getElementById('captcha').childElementCount"), 0);
    assert.equal(await page.js("typeof window.ownflowCaptchaReady"), "undefined");
    assert.deepEqual(await page.js("window.__csp"), []);
    assert.deepEqual(page.problems, []);
  });

  test("iPhone (top-level with the handler): the handler gets { token }; two scripts; no storage, no analytics, noindex", async () => {
    await fresh({});
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: IPHONE });
    try {
      await page.open(`${base}/captcha`);
      assert.ok(await page.until("window.__handled && window.__handled.length >= 5"), "five messages arrived");
      await page.wait(200);
      assert.deepEqual(await page.js("window.__handled"), SEQUENCE.map((token) => ({ token })));
      assert.deepEqual(await page.js("window.__fake_render"), [
        { el: "captcha", sitekey: TEST_KEY, appearance: "interaction-only", size: "normal", response_field: false },
      ]);
      const scripts = requests.filter((r) => r.type === "Script").map((r) => r.url);
      assert.deepEqual(scripts, [`${base}/captcha.js`, TURNSTILE_API]);
      const page_state = await page.js(`({
        local: localStorage.length, session: sessionStorage.length, cookie: document.cookie,
        url: location.href, referrer: document.referrer,
        token_in_dom: document.documentElement.outerHTML.includes(${JSON.stringify(TOKEN_A)}),
        robots: document.querySelector('meta[name="robots"]').content,
        analytics: typeof window.ownflowAnalytics, posthog: typeof window.posthog,
        csp: window.__csp,
      })`);
      assert.deepEqual(page_state, {
        local: 0, session: 0, cookie: "", url: `${base}/captcha`, referrer: "",
        token_in_dom: false, robots: "noindex, nofollow", analytics: "undefined", posthog: "undefined", csp: [],
      });
      assert.deepEqual(await stored(), { cookies: 0 });
      assert.ok(!requests.some((r) => /analytics|posthog/i.test(r.url)), "no analytics request");
      assert.deepEqual(offsite, []);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  });

  test(
    "real Turnstile (OWNFLOW_REAL_TURNSTILE=1): Cloudflare's api.js and widget run under the page's CSP and hand a token, top-level and framed; the visible widget fits a 300 x 65 frame",
    { skip: REAL_TURNSTILE ? false : "set OWNFLOW_REAL_TURNSTILE=1 to load Cloudflare's real api.js" },
    async () => {
      await fresh({});
      real = true;
      let { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: IPHONE });
      try {
        await page.open(`${base}/captcha`);
        assert.ok(await page.until("window.__handled && window.__handled.some((m) => m.token)", 30000), "a token arrived");
        const handled = await page.js("window.__handled");
        for (const m of handled) assert.deepEqual(Object.keys(m), ["token"]);
        assert.deepEqual(await page.js("window.__csp"), [], "no CSP violation in the page");
        assert.deepEqual(await page.js("({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie })"), { local: 0, session: 0, cookie: "" });
        assert.deepEqual(offsite, []);
        await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
        identifier = null;
        // Framed, as the Mac app shows it.
        await fresh({ parent: other });
        await page.open(parentOf(`${base}/captcha`));
        assert.ok(await page.until("window.__got.some((m) => m.token)", 30000), "a token reached the framing page");
        for (const m of await page.js("window.__got")) assert.deepEqual([m.origin, m.keys], [base, ["token"]]);
        assert.deepEqual(await inCaptchaFrame("window.__csp"), [], "no CSP violation in the framed page");
        assert.deepEqual(offsite, []);
        // The visible, interactive widget in the Mac app's 300 x 65 frame: 65 px, no overflow.
        await fresh({ parent: other, key: TEST_KEY_INTERACTIVE });
        await page.open(parentOf(`${base}/captcha`));
        const visible = "document.querySelector('#captcha iframe') && document.getElementById('captcha').getBoundingClientRect().height > 0";
        const end = Date.now() + 30000;
        while (!(await inCaptchaFrame(`!!(${visible})`).catch(() => false)) && Date.now() < end) await page.wait(100);
        await page.wait(1000);
        const size = await inCaptchaFrame(`({
          widget: Math.round(document.getElementById("captcha").getBoundingClientRect().height),
          scroll_height: document.documentElement.scrollHeight,
          scroll_width: document.documentElement.scrollWidth,
          csp: window.__csp,
        })`);
        assert.deepEqual(size, { widget: 65, scroll_height: 65, scroll_width: 300, csp: [] });
        assert.deepEqual(offsite, []);
      } finally {
        real = false;
        if (identifier) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    }
  );
});
