// Tests for the sign-in hand-off page (auth/callback.html, .css and .js): static
// checks of its files, then headless Chrome. Run from the repo root:
//
//   node --test _tests/auth-callback.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH overrides the macOS
// default). Without Chrome the browser cases are skipped, and a run that skips
// them is not a pass: the page's rules hold only when every case ran.
//
// Each of the page's nine rules (README, "Sign-in hand-off page") has one or
// more cases named "rule N". How the browser cases work:
// - The site is served from 127.0.0.1 with extensionless paths like GitHub
//   Pages (/auth/callback serves auth/callback.html) and caching off.
// - The page opens ownflow:// at DOMContentLoaded. Chrome records it as
//   Page.frameRequestedNavigation and aborts it, so the page stays on its
//   origin, never fires load, and no app is opened. load() waits for the main
//   frame to stop loading and readyState "complete" instead.
// - A script added before the page's own holds every timer of a second or
//   more. The cases fire them in delay order, so the 4 s hint and the 5 min
//   forget run at once. It also records, for each history.replaceState call,
//   how far the document had loaded.
// - Clicks are real mouse events, so the browser sees a user gesture.
// - Only 127.0.0.1 and localhost are reachable: any other request is failed
//   and reported, so nothing leaves the Mac.
// - audit(root) opens a Google hand-off from root and lists every request
//   outside the page's own files, CSP violation, stored item, cookie and
//   console error. The real page gives []. A copy that also loads
//   ../analytics.js must not.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// BETA_REDIRECT in apps/desktop/src-tauri/src/session/pkce.rs (voice-app).
const APP_CALLBACK = "ownflow://auth/callback";
// How Chrome's console may name an open of url that it refused: the whole URL, or, from
// Chrome 159, only its scheme. So the message alone does not say which URL was refused.
const refusalStarts = (url) => [url, new URL(url).protocol].map((named) => `Not allowed to launch '${named}' because a user gesture is required.`);
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";
// Everything the page may load: itself, its script, its stylesheet, the font and the icon.
const PAGE_FILES = ["/auth/callback", "/auth/callback.js", "/auth/callback.css", "/fonts/onest.woff2", "/favicon.svg"];
// Distinct values, so a search of the page for them can't match by chance.
const CODE = "pkce_code_4f1d2a7e";
const STATE = "state_93be1c05";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const UA = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  // An iPad asking for the desktop site says "Macintosh"; only its touch points differ.
  ipad_desktop:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

// Each state's copy, as decided on 7 Dec (sign-in-hand-off.md in voice-app, "States").
// action: [label, element, filled].
const COPY = {
  "handed-off": {
    h1: "Almost done.",
    sub: "Ownflow is finishing up on your Mac.\nYou can close this tab.",
    action: ["Open Ownflow", "BUTTON", false],
    mark: "done",
  },
  "handed-off-link": {
    h1: "Back to Ownflow.",
    sub: "Your link opened in Ownflow on your Mac.\nYou can close this tab.",
    action: ["Open Ownflow", "BUTTON", false],
    mark: "done",
  },
  expired: {
    h1: "This sign-in link has expired.",
    sub: "A sign-in link works once, for a few minutes. Go back to Ownflow and sign in again.",
    action: ["Open Ownflow", "BUTTON", true],
    mark: "warn",
  },
  "not-finished": {
    h1: "Sign-in didn’t finish.",
    sub: "Go back to Ownflow and try again.",
    action: ["Open Ownflow", "BUTTON", true],
    mark: "warn",
  },
  "no-app": {
    h1: "Finish on your Mac.",
    sub: "This sign-in started in Ownflow on a Mac, and only that Mac can finish it. Don’t have Ownflow yet? Download it, then sign in from the app.",
    action: ["Download Ownflow for Mac", "A", true],
    mark: "idle",
  },
  "nothing-here": {
    h1: "Nothing to finish here.",
    sub: "To sign in, open Ownflow on your Mac.",
    action: ["Download Ownflow", "A", false],
    mark: "idle",
  },
};
const HINT = "Ownflow didn’t open? Use the button. If it isn’t on this Mac yet, download Ownflow.";
const NOSCRIPT = [
  "Turn on JavaScript to finish.",
  "This page hands your sign-in back to Ownflow, and it needs JavaScript to do that. Turn it on and reload, or go back to Ownflow and try again.",
];
// The page can't tell which provider sent the browser here, and Ownflow signs in with
// more than one, so the copy names none (Supabase Auth's provider list, plus Microsoft).
const PROVIDERS =
  /\b(Google|Apple|GitHub|GitLab|Bitbucket|Microsoft|Azure|Facebook|Twitter|LinkedIn|Discord|Slack|Spotify|Twitch|Notion|Figma|Zoom|Kakao|Keycloak|WorkOS)\b/gi;

// ---- static checks ---------------------------------------------------------

function read(root, rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

// Every tag in <head>, in order, as written.
function headTags(html) {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html);
  return head ? head[1].replace(/<!--[\s\S]*?-->/g, "").match(/<[a-z][^>]*>/gi) || [] : [];
}

// The value of the first `var NAME = ...;` in callback.js, parsed as JSON.
function constant(js, name) {
  const match = new RegExp(`var ${name} = ([^;]*);`).exec(js);
  if (!match) return undefined;
  // Object keys are written bare in callback.js: quote them for JSON.
  const text = match[1].startsWith("{") ? match[1].replace(/([a-z_]+):/g, '"$1":') : match[1];
  try {
    return JSON.parse(text);
  } catch (e) {
    return match[1];
  }
}

// Rule 1: the code goes only to the constant app callback.
function rule1(root) {
  const js = read(root, "auth/callback.js");
  const problems = [];
  if (constant(js, "APP_CALLBACK") !== APP_CALLBACK) problems.push(`rule 1: APP_CALLBACK is not ${APP_CALLBACK}`);
  if (!/return pairs\.length \? APP_CALLBACK \+ "\?" \+ pairs\.join\("&"\) : null;/.test(js)) {
    problems.push("rule 1: appUrl does not build on APP_CALLBACK");
  }
  const writes = js.match(/location\.href\s*=[^=]/g) || [];
  if (writes.length !== 1 || !/window\.location\.href = target;/.test(js)) {
    problems.push("rule 1: the page navigates other than by window.location.href = target");
  }
  if (/location\.(assign|replace)\s*\(|window\.open\s*\(|location\s*=[^=]|\.action\s*=|\.submit\s*\(/.test(js)) {
    problems.push("rule 1: callback.js has another way to navigate");
  }
  for (const line of js.match(/\btarget = [^;]*;/g) || []) {
    if (!/^target = (null|appUrl\(\{ state: fields\.state \}\)|name === "nothing-here" \|\| name === "no-app" \? null : appUrl\(fields\));$/.test(line)) {
      problems.push(`rule 1: target is set from something other than appUrl: ${line}`);
    }
  }
  return problems;
}

// Rule 2: only code, state and error go to the app, within the app's limits.
function rule2(root) {
  const js = read(root, "auth/callback.js");
  const problems = [];
  if (JSON.stringify(constant(js, "FORWARD")) !== JSON.stringify(["code", "state", "error"])) {
    problems.push("rule 2: FORWARD is not code, state, error");
  }
  // parse_callback in apps/desktop/src-tauri/src/session/callback.rs (voice-app).
  const limits = constant(js, "LIMITS") || {};
  if (limits.code !== 512 || limits.state !== 256 || limits.error !== 64) {
    problems.push("rule 2: LIMITS differ from the app's parser (code 512, state 256, error 64)");
  }
  if (!/return \/\^\[a-z_\]\{1,64\}\$\/\.test\(value\) \? value : "server_error";/.test(js)) {
    problems.push("rule 2: error names are not normalised to snake_case or server_error");
  }
  return problems;
}

// Rule 3: no request of its own, nothing stored, and the CSP first.
const FORBIDDEN = [
  "fetch",
  "XMLHttpRequest",
  "sendBeacon",
  "WebSocket",
  "EventSource",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "document.cookie",
  "caches",
  "serviceWorker",
  "import(",
  "importScripts",
  "createElement",
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "document.write",
  "postMessage",
];
function rule3(root) {
  const html = read(root, "auth/callback.html");
  const js = read(root, "auth/callback.js");
  const css = read(root, "auth/callback.css");
  const problems = [];
  for (const word of FORBIDDEN) if (js.includes(word)) problems.push(`rule 3: callback.js uses ${word}`);
  const tags = headTags(html);
  if (!/^<meta charset="utf-8">$/i.test(tags[0] || "")) problems.push("rule 3: <head> does not start with the charset");
  if (tags[1] !== `<meta http-equiv="Content-Security-Policy" content="${CSP}">`) {
    problems.push("rule 3: the CSP meta is not right after the charset, or differs");
  }
  // What the HTML loads: exactly the script, the stylesheet and the icon.
  const loads = [];
  for (const tag of html.replace(/<!--[\s\S]*?-->/g, "").match(/<(script|link|img|iframe|frame|object|embed|video|audio|source|track|form|base|style)\b[^>]*>/gi) || []) {
    const ref = /\s(?:src|href|data|action)="([^"]*)"/i.exec(tag);
    loads.push(`${tag.split(/[\s>]/)[0].slice(1).toLowerCase()} ${ref ? ref[1] : "(inline)"}`);
  }
  const expected = ["script callback.js", "link ../favicon.svg", "link callback.css"];
  for (const load of loads) if (!expected.includes(load)) problems.push(`rule 3: auth/callback.html loads ${load.split(" ")[1]} (${load.split(" ")[0]})`);
  for (const load of expected) if (!loads.includes(load)) problems.push(`rule 3: auth/callback.html does not load ${load.split(" ")[1]}`);
  if (/\sstyle="/i.test(html) || /\son[a-z]+="/i.test(html)) problems.push("rule 3: auth/callback.html has an inline style or handler");
  // The stylesheet loads one thing: the site's own font.
  const urls = (css.match(/url\(([^)]*)\)/g) || []).map((u) => u.slice(4, -1).replace(/^["']|["']$/g, ""));
  if (JSON.stringify(urls) !== JSON.stringify(["../fonts/onest.woff2"])) problems.push(`rule 3: callback.css loads ${urls.join(", ") || "no font"}`);
  if (/@import/.test(css)) problems.push("rule 3: callback.css has an @import");
  return problems;
}

// Rule 4: no referrer, and the address is read and cleared before the stylesheet.
function rule4(root) {
  const html = read(root, "auth/callback.html");
  const js = read(root, "auth/callback.js");
  const problems = [];
  const tags = headTags(html);
  const referrer = tags.indexOf('<meta name="referrer" content="no-referrer">');
  const firstLoad = tags.findIndex((t) => /^<(script|link)\b/i.test(t));
  if (referrer < 0 || firstLoad < 0 || referrer > firstLoad) problems.push("rule 4: the referrer meta does not come before every request");
  const script = tags.indexOf('<script src="callback.js">');
  const sheet = tags.indexOf('<link rel="stylesheet" href="callback.css">');
  if (script < 0 || sheet < 0 || script > sheet) problems.push("rule 4: callback.js does not run before callback.css");
  if (/<script[^>]*\s(async|defer|type="module")/i.test(html)) problems.push("rule 4: callback.js does not block the parser");
  if (!/window\.history\.replaceState\(null, "", window\.location\.pathname\);/.test(js)) {
    problems.push("rule 4: callback.js does not clear the address with replaceState");
  }
  return problems;
}

// Rule 5: "Open Ownflow" is a button, never a link that could show the code.
function rule5(root) {
  const html = read(root, "auth/callback.html");
  const js = read(root, "auth/callback.js");
  const problems = [];
  const opens = html.match(/<[a-z]+[^>]*data-open-app[^>]*>/g) || [];
  if (opens.length !== 4 || opens.some((t) => !t.startsWith('<button class="btn') || !/type="button"/.test(t))) {
    problems.push("rule 5: an Open Ownflow control is not a button");
  }
  if (/ownflow:/.test(html)) problems.push("rule 5: auth/callback.html names the app's scheme");
  // The page writes only its own headings into the title, and states into data-state.
  const writes = js.replace("window.location.href = target;", "");
  if (/setAttribute\(\s*"(?!data-state")|\.(href|src|action|value|textContent|innerText|nodeValue|data)\s*=[^=]/.test(writes)) {
    problems.push("rule 5: callback.js writes something other than a state into the page");
  }
  if (/console\./.test(js)) problems.push("rule 5: callback.js logs");
  return problems;
}

// Rule 6: the code is forgotten after Supabase's 5 minutes.
function rule6(root) {
  const js = read(root, "auth/callback.js");
  const problems = [];
  if (!/var FORGET_AFTER_MS = 5 \* 60 \* 1000;/.test(js)) problems.push("rule 6: FORGET_AFTER_MS is not 5 minutes");
  if (!/window\.setTimeout\(forget, FORGET_AFTER_MS\);/.test(js)) problems.push("rule 6: forget is not scheduled");
  if (!/query = null;\s*fragment = null;/.test(js)) problems.push("rule 6: the raw query and fragment are kept");
  return problems;
}

// Rule 7: nothing in a frame, and nothing for the page to frame.
function rule7(root) {
  const html = read(root, "auth/callback.html");
  const js = read(root, "auth/callback.js");
  const problems = [];
  const csp = headTags(html).find((t) => /http-equiv="Content-Security-Policy"/i.test(t)) || "";
  if (!/default-src 'none'/.test(csp) || /frame-src|child-src/.test(csp)) problems.push("rule 7: the CSP lets the page frame something");
  if (!/return window\.top !== window\.self;/.test(js)) problems.push("rule 7: callback.js does not check for a frame");
  if (!/if \(framed\(\) \|\| \(!failed && !hasCode\)\) \{\s*name = "nothing-here";/.test(js)) problems.push("rule 7: a framed page is not nothing-here");
  return problems;
}

// Rule 8: nothing for the app off a Mac.
function rule8(root) {
  const js = read(root, "auth/callback.js");
  const problems = [];
  if (!/var target = name === "nothing-here" \|\| name === "no-app" \? null : appUrl\(fields\);/.test(js)) {
    problems.push("rule 8: no-app hands something to the app");
  }
  return problems;
}

// Rule 9: out of search engines and the sitemap.
function rule9(root) {
  const html = read(root, "auth/callback.html");
  const problems = [];
  if (!headTags(html).includes('<meta name="robots" content="noindex, nofollow">')) problems.push("rule 9: no noindex, nofollow");
  if (/\/auth\//.test(read(root, "sitemap.xml"))) problems.push("rule 9: the page is in sitemap.xml");
  return problems;
}

const RULES = [rule1, rule2, rule3, rule4, rule5, rule6, rule7, rule8, rule9];
function checkFiles(root) {
  return RULES.flatMap((rule) => rule(root));
}

// A copy of the site in a temporary folder, with auth/callback.html changed by edit().
function copySite(edit) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-callback-site-"));
  fs.cpSync(SITE, root, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src);
      return src === SITE || !(base.startsWith(".") || base.startsWith("_") || base === "node_modules");
    },
  });
  const file = path.join(root, "auth/callback.html");
  const before = fs.readFileSync(file, "utf8");
  const changed = edit(before);
  assert.notEqual(changed, before, "the copy differs from the page");
  fs.writeFileSync(file, changed);
  return root;
}
const WITH_ANALYTICS = (html) =>
  html.replace('<script src="callback.js"></script>', '<script src="callback.js"></script>\n  <script src="../analytics.js"></script>');

describe("auth/callback: static checks", () => {
  test("rule 1 (files): the code goes only to the constant ownflow://auth/callback, and the page navigates nowhere else", () => {
    assert.deepEqual(rule1(SITE), []);
  });
  test("rule 2 (files): only code, state and error are forwarded, within the app parser's limits", () => {
    assert.deepEqual(rule2(SITE), []);
  });
  test("rule 3 (files): no fetch, beacon, socket, storage or cookie; the CSP right after the charset; only the page's own files", () => {
    assert.deepEqual(rule3(SITE), []);
  });
  test("rule 4 (files): the referrer meta before any request, and callback.js before callback.css", () => {
    assert.deepEqual(rule4(SITE), []);
  });
  test("rule 5 (files): Open Ownflow is a button, and the page never writes a URL into the DOM", () => {
    assert.deepEqual(rule5(SITE), []);
  });
  test("rule 6 (files): the code is forgotten after 5 minutes", () => {
    assert.deepEqual(rule6(SITE), []);
  });
  test("rule 7 (files): a frame shows nothing-here, and the CSP frames nothing", () => {
    assert.deepEqual(rule7(SITE), []);
  });
  test("rule 8 (files): no-app hands nothing to the app", () => {
    assert.deepEqual(rule8(SITE), []);
  });
  test("rule 9 (files): noindex, nofollow, and not in sitemap.xml", () => {
    assert.deepEqual(rule9(SITE), []);
  });
  test("copy (files): auth/callback.html names no sign-in provider, in any state, the title or an attribute", () => {
    const html = read(SITE, "auth/callback.html").replace(/<!--[\s\S]*?-->/g, "");
    assert.deepEqual(html.match(PROVIDERS) || [], []);
  });
  test("rule 3 (files): a copy that also loads ../analytics.js fails the static checks", () => {
    const root = copySite(WITH_ANALYTICS);
    try {
      const problems = checkFiles(root);
      assert.ok(problems.some((p) => /analytics\.js/.test(p)), `expected a problem naming analytics.js, got ${JSON.stringify(problems)}`);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

// ---- server ----------------------------------------------------------------

function startServer() {
  const log = [];
  const holds = new Map();
  const srv = { log, root: SITE };
  // hold(path): the next request for path waits until release().
  srv.hold = (pathname) => {
    let arrived;
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const seen = new Promise((resolve) => (arrived = resolve));
    holds.set(pathname, { gate, arrived });
    return { seen, release };
  };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    log.push({ path: url.pathname, search: url.search, referer: req.headers.referer || null });
    if (url.pathname === "/__frame") {
      // A page on another origin (or this one) that frames the callback.
      const src = url.searchParams.get("src") || "";
      res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" });
      res.end(`<!doctype html><meta charset="utf-8"><title>frame</title><link rel="icon" href="data:,"><iframe src="${src.replace(/"/g, "&quot;")}" width="900" height="700"></iframe>`);
      return;
    }
    const hold = holds.get(url.pathname);
    if (hold) {
      holds.delete(url.pathname);
      hold.arrived();
      await hold.gate;
    }
    const root = srv.root;
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    let file = path.join(root, rel);
    if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      srv.server = server;
      srv.port = server.address().port;
      resolve(srv);
    })
  );
}

// Runs in every document before the page's own script: holds long timers and
// records CSP violations. Page code is unchanged.
const HARNESS = `(() => {
  const realSetTimeout = window.setTimeout.bind(window);
  const held = [];
  window.setTimeout = function (fn, ms, ...args) {
    if (typeof ms === "number" && ms >= 1000) {
      held.push({ fn, ms, args });
      return 100000 + held.length;
    }
    return realSetTimeout(fn, ms, ...args);
  };
  const violations = [];
  document.addEventListener("securitypolicyviolation", (e) => violations.push(e.violatedDirective + " " + e.blockedURI));
  // Each replaceState call, with the document's state at that moment: whether it was
  // still loading, and whether the stylesheet's <link> had been parsed yet.
  const replaces = [];
  const realReplaceState = History.prototype.replaceState;
  History.prototype.replaceState = function (data, unused, url) {
    replaces.push({ url: String(url), ready: document.readyState, sheet: !!document.querySelector('link[rel="stylesheet"]') });
    return realReplaceState.apply(this, arguments);
  };
  Object.defineProperty(window, "__harness", {
    value: {
      replaces: () => replaces.slice(),
      held: () => held.map((t) => t.ms),
      fire() {
        held.sort((a, b) => a.ms - b.ms);
        const next = held.shift();
        if (!next) return null;
        next.fn(...next.args);
        return next.ms;
      },
      violations: () => violations.slice(),
    },
  });
})();`;

const SHOWN = "[...document.querySelectorAll('section[data-state]')].filter((s) => !s.hidden).map((s) => s.getAttribute('data-state'))";
const MARK = "document.querySelector('[data-glyph]').getAttribute('data-state')";
const HINT_SHOWN =
  "[...document.querySelectorAll('section[data-state]:not([hidden]) [data-hint]')].filter((h) => !h.hidden && h.getClientRects().length > 0).length > 0";
const OPEN_BUTTON = "section[data-state]:not([hidden]) .act:not([hidden]) [data-open-app]";
// Where the code could show: the markup, the title, the address, and every attribute.
const PAGE_TEXT =
  "[document.documentElement.outerHTML, document.title, location.href, ...[...document.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.value))].join('\\n')";

const handOff = (extra = "") => `/auth/callback?code=${CODE}&state=${STATE}${extra}`;

describe("auth/callback in Chrome", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}, so this run is not a pass` }, () => {
  let chrome;
  let page;
  let srv;
  let base;
  let mainFrame = null;
  let profile = null;
  const navs = [];
  const requests = [];
  const stopped = [];
  const offsite = [];

  before(async () => {
    srv = await startServer();
    base = `http://127.0.0.1:${srv.port}`;
    const profiles = () => fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith("ownflow-callback-chrome-"));
    const earlier = new Set(profiles());
    chrome = await launchChrome("ownflow-callback-chrome-");
    profile = profiles().find((name) => !earlier.has(name));
    page = chrome.page;
    // If Chrome goes away mid-run, fail what is waiting instead of hanging.
    page.ws.addEventListener("close", () => {
      for (const { reject } of page.waiting.values()) reject(new Error("Chrome closed the DevTools connection"));
      page.waiting.clear();
    });
    page.listeners.add((msg) => {
      if (msg.method === "Page.frameRequestedNavigation") {
        navs.push({ url: msg.params.url, frameId: msg.params.frameId, session: msg.sessionId || null });
      } else if (msg.method === "Page.frameStoppedLoading") {
        stopped.push(msg.params.frameId);
      } else if (msg.method === "Network.requestWillBeSent") {
        const headers = msg.params.request.headers || {};
        const referer = Object.keys(headers).find((k) => k.toLowerCase() === "referer");
        requests.push({ url: msg.params.request.url, referer: referer ? headers[referer] : null });
      } else if (msg.method === "Fetch.requestPaused") {
        const { requestId, request } = msg.params;
        const local = /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(request.url);
        if (!local) offsite.push(request.url);
        send(msg.sessionId, local ? "Fetch.continueRequest" : "Fetch.failRequest", local ? { requestId } : { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      }
    });
    await page.send("Network.enable");
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    // The page keeps focus unless a case takes it away.
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HARNESS });
  });

  after(async () => {
    srv?.server.closeAllConnections();
    srv?.server.close();
    if (!chrome) return;
    // Leave the page first: an "Open Ownflow?" prompt left open keeps Chrome's
    // helpers writing to the profile while close() deletes it.
    await page.open("about:blank").catch(() => {});
    try {
      await chrome.close();
    } catch (e) {
      // ENOTEMPTY: a helper outlived the browser. Delete the profile once it has gone.
      if (!profile) throw e;
      await new Promise((resolve) => setTimeout(resolve, 2000));
      fs.rmSync(path.join(os.tmpdir(), profile), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    }
  });

  // A command to the page, or to an attached frame's session.
  function send(sessionId, method, params = {}) {
    if (!sessionId) return page.send(method, params);
    const id = ++page.id;
    page.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => page.waiting.set(id, { resolve, reject }));
  }

  // clickable: Chrome lets a page open an app's scheme once per user input, and
  // then shows its "Open Ownflow?" prompt, unseen in headless, which takes every
  // click on the page until it closes. A case that clicks the button spends that
  // one open on about:blank first: Chrome then refuses the page's automatic open
  // (openClickable) and lets the click through, as it does once the person has
  // dismissed the prompt.
  async function fresh({ ua = UA.mac, touch = 0, scheme = "dark", motion = "no-preference", width = 1440, height = 900, mobile = false, clickable = false } = {}) {
    await page.open("about:blank");
    // The person clicked at Google before the browser came back.
    for (const type of ["mousePressed", "mouseReleased"]) {
      await page.send("Input.dispatchMouseEvent", { type, x: 5, y: 5, button: "left", clickCount: 1 });
    }
    if (clickable) {
      // Open the scheme from about:blank until Chrome refuses it: then the one
      // open is spent, whenever Chrome got round to deciding.
      const refused = () => page.problems.some((p) => refusalStarts(APP_CALLBACK).some((start) => p.startsWith(start)));
      page.problems.length = 0;
      const end = Date.now() + 10000;
      while (!refused() && Date.now() < end) {
        await page.js(`location.href = ${JSON.stringify(APP_CALLBACK)}`);
        await page.wait(200);
      }
      assert.ok(refused(), `Chrome never refused the open on about:blank: ${JSON.stringify(page.problems)}`);
    }
    await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
    await page.send("Network.clearBrowserCookies");
    await page.send("Emulation.setUserAgentOverride", { userAgent: ua });
    await page.send("Emulation.setTouchEmulationEnabled", touch ? { enabled: true, maxTouchPoints: touch } : { enabled: false });
    await page.send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: scheme },
        { name: "prefers-reduced-motion", value: motion },
      ],
    });
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    navs.length = 0;
    requests.length = 0;
    offsite.length = 0;
    srv.log.length = 0;
    srv.root = SITE;
    page.problems.length = 0;
  }

  // Opens url and waits for it to settle. Chrome never fires load here (see the top).
  async function load(url) {
    stopped.length = 0;
    const { frameId, errorText } = await page.send("Page.navigate", { url: url.startsWith("http") ? url : base + url });
    assert.equal(errorText, undefined, `${url}: ${errorText}`);
    mainFrame = frameId;
    const end = Date.now() + 5000;
    while (!stopped.includes(frameId) && Date.now() < end) await page.wait(20);
    assert.ok(await page.until("document.readyState === 'complete'", 5000), `${url} did not finish loading`);
    await page.wait(150);
  }

  async function reload() {
    stopped.length = 0;
    await page.send("Page.reload");
    const end = Date.now() + 5000;
    while (!stopped.includes(mainFrame) && Date.now() < end) await page.wait(20);
    assert.ok(await page.until("document.readyState === 'complete'", 5000), "reload did not finish");
    await page.wait(150);
  }

  // The ownflow:// navigations so far, from any frame.
  const appNavs = () => navs.filter((n) => !/^https?:/.test(n.url)).map((n) => n.url);

  async function click(selector) {
    const box = await page.js(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`
    );
    assert.ok(box, `${selector} is on the page`);
    const count = navs.length;
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y });
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
    const end = Date.now() + 5000;
    while (navs.length === count && Date.now() < end) await page.wait(20);
    await page.wait(100);
  }

  // Opens path for a case that clicks the button: fresh({ clickable: true }), then
  // the page, until Chrome refuses its automatic open of appUrl and says so in the
  // console. On a busy Mac Chrome sometimes lets that open through, and its unseen
  // prompt would then take the click, so the case starts again (at most 3 times).
  // The page's own behaviour is the same each time. Nothing else may be in the console.
  // Which URL the page asked for comes from the navigation, as the message may not say.
  async function openClickable(pathAndQuery, appUrl) {
    const refusals = refusalStarts(appUrl).map((start) => `${start} ${base}/auth/callback`);
    const refusal = () => page.problems.find((p) => refusals.includes(p));
    for (let attempt = 1; attempt <= 3; attempt++) {
      await fresh({ clickable: true });
      await load(pathAndQuery);
      const end = Date.now() + 5000;
      while (!refusal() && Date.now() < end) await page.wait(20);
      if (refusal()) {
        assert.deepEqual(page.problems, [refusal()]);
        assert.deepEqual(appNavs(), [appUrl], "the one open the page asked for");
        page.problems.length = 0;
        return;
      }
    }
    assert.fail(`Chrome never refused the automatic open: ${JSON.stringify(page.problems)}`);
  }

  const shown = () => page.js(SHOWN);
  const held = () => page.js("window.__harness.held()");
  const fire = () => page.js("window.__harness.fire()");

  // The checks every hand-off case shares: on its origin at the bare path, no
  // code anywhere in the page, nothing off the Mac, no console error.
  async function settled() {
    assert.equal(await page.js("location.href"), `${base}/auth/callback`, "the address is bare and the page stayed on its origin");
    const text = await page.js(PAGE_TEXT);
    assert.ok(!text.includes(CODE), "the code is not in the page");
    assert.ok(!text.includes("ownflow:"), "the app's URL is not in the page");
    assert.deepEqual(offsite, [], "nothing went to another host");
    assert.deepEqual(page.problems, [], "no console error");
  }

  // Opens a Google hand-off from root and lists every way it broke rule 3.
  async function audit(root) {
    await fresh();
    srv.root = root;
    try {
      await load(handOff());
      await page.wait(700);
      const problems = [];
      for (const r of requests) {
        if (r.url.startsWith(`${APP_CALLBACK}?`)) continue; // the hand-off itself: the rule 1 cases check it
        const u = new URL(r.url);
        if (u.origin !== base || !PAGE_FILES.includes(u.pathname)) problems.push(`request outside the page's files: ${u.pathname} (${r.url})`);
        // The font's Referer is the bare stylesheet URL. Nothing may carry the query.
        if (r.referer && (/[?#]/.test(r.referer) || r.referer.includes(CODE) || r.referer.includes(STATE))) {
          problems.push(`Referer ${r.referer} on ${r.url}`);
        }
      }
      for (const v of await page.js("window.__harness.violations()")) problems.push(`CSP violation: ${v}`);
      const stored = await page.js(
        "(async () => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage), cookie: document.cookie, idb: (await indexedDB.databases()).map((d) => d.name), caches: await caches.keys() }))()"
      );
      for (const [where, value] of Object.entries(stored)) if (value.length) problems.push(`stored in ${where}: ${JSON.stringify(value)}`);
      const { cookies } = await page.send("Network.getCookies", { urls: [base] });
      for (const c of cookies) problems.push(`cookie ${c.name}`);
      for (const p of page.problems) problems.push(`console: ${p}`);
      return problems;
    } finally {
      srv.root = SITE;
    }
  }

  // ---- rule 3: what the page loads, stores and sends -------------------------

  test("rule 3: the real page loads only its own files, violates no CSP, stores nothing and logs no error", async () => {
    assert.deepEqual(await audit(SITE), []);
    const asked = srv.log.map((r) => r.path);
    for (const file of ["/auth/callback", "/auth/callback.js", "/auth/callback.css", "/fonts/onest.woff2"]) {
      assert.ok(asked.includes(file), `${file} was loaded`);
    }
  });

  test("rule 3: a copy of the page that also loads ../analytics.js fails the audit", async () => {
    const root = copySite(WITH_ANALYTICS);
    try {
      const problems = await audit(root);
      assert.ok(
        problems.some((p) => p.includes("/analytics.js")),
        `expected a problem naming /analytics.js, got ${JSON.stringify(problems)}`
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  // ---- rule 1: one place for the code ----------------------------------------

  test("rule 1: a Google hand-off on a Mac shows handed-off and opens ownflow://auth/callback once with code and state", async () => {
    await openClickable(handOff(), `${APP_CALLBACK}?code=${CODE}&state=${STATE}`);
    assert.deepEqual(await shown(), ["handed-off"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`]);
    assert.ok(navs.every((n) => n.frameId === mainFrame), "only the page's own frame navigates");
    await settled();
    // The button repeats the same hand-off, after a real click.
    await click(OPEN_BUTTON);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`, `${APP_CALLBACK}?code=${CODE}&state=${STATE}`]);
    await settled();
  });

  test("rule 1: redirect_to, next and url in the query are ignored: the same single hand-off, nothing else followed", async () => {
    const evil = encodeURIComponent("https://evil.example/");
    await openClickable(handOff(`&redirect_to=${evil}&next=${evil}&url=${evil}`), `${APP_CALLBACK}?code=${CODE}&state=${STATE}`);
    assert.deepEqual(await shown(), ["handed-off"]);
    assert.deepEqual(navs.map((n) => n.url), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`]);
    await click(OPEN_BUTTON);
    assert.deepEqual(navs.map((n) => n.url), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`, `${APP_CALLBACK}?code=${CODE}&state=${STATE}`]);
    assert.ok(!requests.some((r) => new URL(r.url).hostname.includes("evil")), "nothing asked of evil.example");
    await settled();
  });

  // ---- rule 2: only code, state and error ------------------------------------

  test("rule 2: error_code and error_description choose the state and stay on the page; not-finished forwards state and error only", async () => {
    await fresh();
    await load(`/auth/callback?error=access_denied&error_code=x&error_description=y&state=${STATE}`);
    assert.deepEqual(await shown(), ["not-finished"]);
    assert.equal(await page.js(MARK), "warn");
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?state=${STATE}&error=access_denied`]);
    assert.deepEqual(await held(), [], "no timers on a failure");
    await settled();
    // An error with a code never forwards the code.
    await fresh();
    await load(`/auth/callback?code=${CODE}&error=access_denied&state=${STATE}`);
    assert.deepEqual(await shown(), ["not-finished"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?state=${STATE}&error=access_denied`]);
    await settled();
  });

  test("rule 2: an error name that isn't lower-case snake_case goes as server_error", async () => {
    await fresh();
    await load(`/auth/callback?error=${encodeURIComponent("Bad Thing")}&state=${STATE}`);
    assert.deepEqual(await shown(), ["not-finished"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?state=${STATE}&error=server_error`]);
    await settled();
  });

  test("rule 2: a token fragment is cleared and never forwarded or in the page; without a code it is nothing-here", async () => {
    const fragment = "#access_token=AT_secret_77&refresh_token=RT_secret_88&token_type=bearer";
    for (const [query, state, expected] of [
      [handOff(), "handed-off", [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`]],
      ["/auth/callback", "nothing-here", []],
    ]) {
      await fresh();
      await load(query + fragment);
      assert.deepEqual(await shown(), [state], query);
      assert.deepEqual(appNavs(), expected, query);
      assert.equal(await page.js("location.hash"), "", "the fragment is cleared");
      const text = await page.js(PAGE_TEXT);
      assert.ok(!/AT_secret_77|RT_secret_88/.test(text), "no token in the page");
      assert.ok(!navs.some((n) => /AT_secret_77|RT_secret_88/.test(n.url)), "no token forwarded");
      const history = await page.send("Page.getNavigationHistory");
      assert.ok(!history.entries.some((e) => /secret|code=/.test(e.url)), "no token or code in history");
      await settled();
    }
  });

  test("rule 2: a fragment error forwards only its name", async () => {
    await fresh();
    await load("/auth/callback#error=access_denied&error_code=bad_oauth_state&error_description=Nope&access_token=AT_secret_77");
    assert.deepEqual(await shown(), ["not-finished"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?error=access_denied`]);
    assert.equal(await page.js("location.hash"), "");
    await settled();
  });

  test("rule 2: a code longer than 512 characters is dropped: nothing-here, no hand-off (512 still hands off)", async () => {
    const long = "c".repeat(513);
    await fresh();
    await load(`/auth/callback?code=${long}&state=${STATE}`);
    assert.deepEqual(await shown(), ["nothing-here"]);
    assert.deepEqual(navs, []);
    assert.ok(!(await page.js(PAGE_TEXT)).includes(long));
    const exact = "c".repeat(512);
    await fresh();
    await load(`/auth/callback?code=${exact}&state=${STATE}`);
    assert.deepEqual(await shown(), ["handed-off"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${exact}&state=${STATE}`]);
  });

  test("rule 2: a forwarded value holding &, = and # is encoded, so the query can't add a key or a fragment to the app's URL", async () => {
    // The state decodes to "s1&error=access_denied#x" and the code to "c/1+2=3". Sent
    // as they are, they would hand the app an error key and a fragment.
    await fresh();
    await load("/auth/callback?code=c%2F1%2B2%3D3&state=s1%26error%3Daccess_denied%23x");
    assert.deepEqual(await shown(), ["handed-off"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=c%2F1%2B2%3D3&state=s1%26error%3Daccess_denied%23x`]);
    const handed = new URL(appNavs()[0]);
    assert.deepEqual([...handed.searchParams.keys()], ["code", "state"]);
    assert.equal(handed.searchParams.get("code"), "c/1+2=3");
    assert.equal(handed.searchParams.get("state"), "s1&error=access_denied#x");
    assert.equal(handed.hash, "");
    await settled();
  });

  test("states: otp_expired, flow_state_expired and flow_state_not_found show expired with the warning mark", async () => {
    for (const code of ["otp_expired", "flow_state_expired", "flow_state_not_found"]) {
      await fresh();
      await load(`/auth/callback?error=access_denied&error_code=${code}&error_description=Email+link+is+invalid+or+has+expired&state=${STATE}`);
      assert.deepEqual(await shown(), ["expired"], code);
      assert.equal(await page.js(MARK), "warn", code);
      assert.deepEqual(appNavs(), [`${APP_CALLBACK}?state=${STATE}&error=access_denied`], code);
      await settled();
    }
  });

  test("states: an email link (a code with no state) shows handed-off-link and forwards the code only", async () => {
    await fresh();
    await load(`/auth/callback?code=${CODE}`);
    assert.deepEqual(await shown(), ["handed-off-link"]);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}`]);
    await settled();
  });

  test("copy: the rendered page names no sign-in provider, hidden states, noscript text, title and attributes included", async () => {
    for (const query of [handOff(), `/auth/callback?error=access_denied&state=${STATE}`]) {
      await fresh();
      await load(query);
      const text = await page.js(
        "[document.documentElement.textContent, document.title, ...[...document.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.value))].join('\\n')"
      );
      assert.ok(text.includes("Ownflow is finishing up on your Mac."), "the hidden states are in the text searched");
      assert.deepEqual(text.match(PROVIDERS) || [], [], query);
      await settled();
    }
  });

  test("states: with JavaScript off the noscript message shows, no state section does, and nothing is handed on", async () => {
    await fresh();
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      await load(handOff());
      const seen = await page.js(`({
        noscript: [...document.querySelectorAll('noscript h1, noscript .sub')].filter((el) => el.getClientRects().length > 0).map((el) => el.innerText),
        shown: ${SHOWN},
        scrollX: document.documentElement.scrollWidth > innerWidth,
        scrollY: document.documentElement.scrollHeight > innerHeight,
      })`);
      assert.deepEqual(seen, { noscript: NOSCRIPT, shown: [], scrollX: false, scrollY: false });
      assert.deepEqual(navs, [], "nothing handed to the app");
      const outside = requests.filter((r) => {
        const u = new URL(r.url);
        return u.origin !== base || !PAGE_FILES.includes(u.pathname);
      });
      assert.deepEqual(outside, [], "only the page's own files load");
      assert.deepEqual(offsite, []);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
      // Without a script the code stays in the address and in this history entry, which
      // later cases search. Leave the page and drop the entry.
      await page.open("about:blank");
      await page.send("Page.resetNavigationHistory");
    }
  });

  test("states: a reload after the hand-off finds a bare address and shows nothing-here", async () => {
    await fresh();
    await load(handOff());
    assert.deepEqual(await shown(), ["handed-off"]);
    await reload();
    assert.deepEqual(await shown(), ["nothing-here"]);
    assert.equal(await page.js(MARK), "idle");
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`], "the reload hands nothing on");
    await settled();
  });

  // ---- rule 4: the address is bare before anything else ---------------------

  test("rule 4: the stylesheet is requested only after callback.js ran, when the address and history entry are already bare, nothing has painted, and no request carries the query", async () => {
    await fresh();
    const script = srv.hold("/auth/callback.js");
    const sheet = srv.hold("/auth/callback.css");
    let sheetWhileScriptHeld;
    let during;
    let entry;
    let fontAsked;
    try {
      stopped.length = 0;
      mainFrame = (await page.send("Page.navigate", { url: base + handOff() })).frameId;
      // While the server holds callback.js, the parser waits on it, and nothing may
      // ask for the stylesheet, not even Chrome's preload scanner.
      await script.seen;
      await page.wait(400);
      sheetWhileScriptHeld =
        srv.log.some((r) => r.path === "/auth/callback.css") || requests.some((r) => r.url.startsWith(`${base}/auth/callback.css`));
      script.release();
      // The server holds the stylesheet from the moment it is asked for, and the
      // address is read once, then. A held stylesheet also blocks the first paint.
      await sheet.seen;
      during = await page.js("({ href: location.href, paints: performance.getEntriesByType('paint').length, sheets: document.styleSheets.length })");
      const history = await page.send("Page.getNavigationHistory");
      entry = history.entries[history.currentIndex].url;
      fontAsked = srv.log.some((r) => r.path === "/fonts/onest.woff2");
    } finally {
      script.release();
      sheet.release();
    }
    assert.equal(sheetWhileScriptHeld, false, "the stylesheet is not requested before callback.js has run");
    assert.deepEqual(during, { href: `${base}/auth/callback`, paints: 0, sheets: 0 }, "bare before the stylesheet arrives");
    assert.equal(entry, `${base}/auth/callback`, "the history entry is bare before the stylesheet arrives");
    assert.equal(fontAsked, false, "the font waits for the stylesheet");
    const end = Date.now() + 5000;
    while (!stopped.includes(mainFrame) && Date.now() < end) await page.wait(20);
    assert.ok(await page.until("document.readyState === 'complete'", 5000));
    await page.wait(300);
    const history = await page.send("Page.getNavigationHistory");
    assert.equal(history.entries[history.currentIndex].url, `${base}/auth/callback`, "the history entry is bare");
    assert.ok(!history.entries.some((e) => e.url.includes(CODE)), "no history entry holds the code");
    const fromPage = srv.log.filter((r) => r.path !== "/auth/callback");
    assert.ok(fromPage.some((r) => r.path === "/fonts/onest.woff2"), "the font loaded after the stylesheet");
    // no-referrer covers the page's own requests. The font is the stylesheet's request,
    // so its Referer is at most the bare stylesheet URL.
    assert.deepEqual(
      fromPage.filter((r) => r.referer && r.referer !== `${base}/auth/callback.css`),
      [],
      "no request reached the server with the page's address as Referer"
    );
    assert.deepEqual(requests.filter((r) => r.referer && (r.referer.includes(CODE) || r.referer.includes(STATE))), [], "no request carries the query");
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`]);
    await settled();
  });

  test("rule 4: the address is cleared once, while the document is still loading and before the stylesheet's <link> is parsed", async () => {
    // The case above can't tell a clear before the stylesheet from one at DOMContentLoaded:
    // the stylesheet doesn't block the parser, so both happen while the server holds it.
    // The harness records the document's state at each replaceState call instead.
    for (const query of [handOff(), `/auth/callback#access_token=AT_secret_77`]) {
      await fresh();
      await load(query);
      assert.deepEqual(await page.js("window.__harness.replaces()"), [{ url: "/auth/callback", ready: "loading", sheet: false }], query);
      await settled();
    }
  });

  // ---- rule 5: never in the DOM ----------------------------------------------

  test("rule 5: the code is never in the page, and Open Ownflow is a button, not a link", async () => {
    await fresh();
    await load(handOff());
    await page.wait(700);
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('[data-open-app]')].map((el) => [el.tagName, el.getAttribute('type'), el.hasAttribute('href')])"),
      [
        ["BUTTON", "button", false],
        ["BUTTON", "button", false],
        ["BUTTON", "button", false],
        ["BUTTON", "button", false],
      ]
    );
    assert.deepEqual(await page.js("[...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => !h.startsWith(location.origin + '/'))"), []);
    assert.equal(await page.js("document.title"), `${COPY["handed-off"].h1} — Ownflow`);
    await settled();
  });

  // ---- rule 6: the code is forgotten after 5 minutes -------------------------

  test("rules 5 and 6: focus kept: the hint at 4 s, expired at 5 min; the button then sends the state only", async () => {
    await openClickable(handOff(), `${APP_CALLBACK}?code=${CODE}&state=${STATE}`);
    await page.wait(700);
    assert.deepEqual(await held(), [4000, 300000]);
    assert.equal(await page.js(HINT_SHOWN), false);
    assert.equal(await fire(), 4000);
    assert.equal(await page.js(HINT_SHOWN), true, "the hint shows after 4 s");
    assert.equal(await page.js("document.querySelector('section[data-state=\"handed-off\"] [data-hint]').innerText"), HINT);
    assert.equal(await fire(), 300000);
    assert.deepEqual(await shown(), ["expired"]);
    assert.equal(await page.js(MARK), "warn");
    await settled();
    await click(OPEN_BUTTON);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`, `${APP_CALLBACK}?state=${STATE}`]);
    await settled();
  });

  test("rule 6: focus lost: still handed-off after 5 min with no hint; the button sends the state only", async () => {
    await openClickable(handOff(), `${APP_CALLBACK}?code=${CODE}&state=${STATE}`);
    await page.wait(700);
    await page.js("window.dispatchEvent(new Event('blur'))");
    assert.deepEqual(await held(), [4000, 300000]);
    assert.equal(await fire(), 4000);
    assert.equal(await page.js(HINT_SHOWN), false, "no hint once the browser lost focus");
    assert.equal(await fire(), 300000);
    assert.deepEqual(await shown(), ["handed-off"]);
    assert.equal(await page.js(MARK), "done");
    assert.equal(await page.js(HINT_SHOWN), false);
    await settled();
    await click(OPEN_BUTTON);
    assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}&state=${STATE}`, `${APP_CALLBACK}?state=${STATE}`]);
    await settled();
  });

  test("rule 6: an email link after 5 min has nothing left to send: no button, with focus kept (expired) or lost (handed-off-link)", async () => {
    for (const [blur, state] of [
      [false, "expired"],
      [true, "handed-off-link"],
    ]) {
      await fresh();
      await load(`/auth/callback?code=${CODE}`);
      await page.wait(700);
      if (blur) await page.js("window.dispatchEvent(new Event('blur'))");
      assert.deepEqual(await held(), [4000, 300000]);
      await fire();
      await fire();
      assert.deepEqual(await shown(), [state]);
      assert.equal(await page.js(`!!document.querySelector(${JSON.stringify(OPEN_BUTTON)})`), false, "no Open Ownflow button");
      assert.equal(await page.js("[...document.querySelectorAll('[data-open-app]')].filter((b) => b.getClientRects().length > 0).length"), 0);
      assert.deepEqual(appNavs(), [`${APP_CALLBACK}?code=${CODE}`]);
      await settled();
    }
  });

  // ---- rule 7: frames --------------------------------------------------------

  test("rule 7: inside a frame, same origin or not, the page shows nothing-here and hands nothing on", async () => {
    const attached = [];
    const onAttach = (msg) => {
      if (msg.method !== "Target.attachedToTarget") return;
      const sessionId = msg.params.sessionId;
      attached.push(sessionId);
      (async () => {
        await send(sessionId, "Page.enable");
        await send(sessionId, "Runtime.enable");
        await send(sessionId, "Log.enable");
        await send(sessionId, "Network.enable");
        await send(sessionId, "Fetch.enable", { patterns: [{ urlPattern: "*" }] });
        await send(sessionId, "Page.addScriptToEvaluateOnNewDocument", { source: HARNESS });
        await send(sessionId, "Runtime.runIfWaitingForDebugger");
      })().catch(() => {});
    };
    page.listeners.add(onAttach);
    await page.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    try {
      for (const host of ["127.0.0.1", "localhost"]) {
        await fresh();
        attached.length = 0;
        const src = `${base}${handOff()}`;
        await load(`http://${host}:${srv.port}/__frame?src=${encodeURIComponent(src)}`);
        await page.wait(800);
        // Read inside the frame. Same origin: an isolated world in the frame. Another
        // origin: the frame's own session, since Chrome runs it in its own process.
        const expression = `({ shown: ${SHOWN}, href: location.href, framed: window.top !== window.self, mark: ${MARK}, code: (${PAGE_TEXT}).includes(${JSON.stringify(CODE)}) })`;
        let reply;
        if (host === "127.0.0.1") {
          assert.equal(attached.length, 0, "a same-origin frame stays in the page's process");
          const tree = await page.send("Page.getFrameTree");
          const child = tree.frameTree.childFrames[0].frame;
          const world = await page.send("Page.createIsolatedWorld", { frameId: child.id, worldName: "callback-test" });
          reply = await page.send("Runtime.evaluate", { expression, contextId: world.executionContextId, returnByValue: true });
        } else {
          assert.equal(attached.length, 1, "the cross-origin frame is attached");
          reply = await send(attached[0], "Runtime.evaluate", { expression, returnByValue: true });
        }
        assert.equal(reply.exceptionDetails, undefined, JSON.stringify(reply.exceptionDetails));
        const frame = reply.result.value;
        assert.deepEqual(frame, { shown: ["nothing-here"], href: `${base}/auth/callback`, framed: true, mark: "idle", code: false }, host);
        assert.deepEqual(appNavs(), [], `${host}: no frame opened the app`);
        assert.deepEqual(offsite, []);
        assert.deepEqual(page.problems, []);
      }
    } finally {
      await page.send("Target.setAutoAttach", { autoAttach: false, waitForDebuggerOnStart: false, flatten: true });
      page.listeners.delete(onAttach);
    }
  });

  // ---- rule 8: off a Mac -----------------------------------------------------

  test("rule 8: off a Mac (iPhone, iPad as desktop, Windows, Android) the page shows no-app and forwards nothing", async () => {
    for (const [name, touch] of [
      ["iphone", 5],
      ["ipad_desktop", 5],
      ["windows", 0],
      ["android", 5],
    ]) {
      for (const query of [handOff(), `/auth/callback?error=access_denied&state=${STATE}`]) {
        await fresh({ ua: UA[name], touch });
        await load(query);
        assert.deepEqual(await shown(), ["no-app"], `${name} ${query}`);
        assert.equal(await page.js(MARK), "idle");
        assert.deepEqual(navs, [], `${name}: nothing handed to the app`);
        assert.deepEqual(await held(), [], `${name}: no timers`);
        await settled();
      }
    }
  });

  // ---- rule 9: out of search engines -----------------------------------------

  test("rule 9: the served page says noindex, nofollow, and the served sitemap.xml doesn't list it", async () => {
    await fresh();
    await load("/auth/callback");
    assert.deepEqual(await page.js("[...document.querySelectorAll('meta[name=robots]')].map((m) => m.content)"), ["noindex, nofollow"]);
    const sitemap = await fetch(`${base}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.match(xml, /<urlset/);
    assert.doesNotMatch(xml, /\/auth\//, "the page is not in the sitemap");
    await settled();
  });

  // ---- how it looks ----------------------------------------------------------

  test("looks: every state at 1440 and 390 px, dark and light: the decided copy, one screen, no sideways scroll, Onest, no red", async () => {
    const PALETTE = {
      dark: { bg: "rgb(31, 31, 29)", fg: "rgb(242, 241, 237)", warn: "rgb(251, 191, 36)" },
      light: { bg: "rgb(243, 242, 238)", fg: "rgb(23, 24, 28)", warn: "rgb(154, 52, 18)" },
    };
    const SIZES = [
      { width: 1440, height: 900, mobile: false, h1: "64px", off: UA.windows },
      { width: 390, height: 844, mobile: true, h1: "38px", off: UA.iphone },
    ];
    const URLS = {
      "handed-off": handOff(),
      "handed-off-link": `/auth/callback?code=${CODE}`,
      expired: `/auth/callback?error=access_denied&error_code=otp_expired&state=${STATE}`,
      "not-finished": `/auth/callback?error=access_denied&state=${STATE}`,
      "no-app": handOff(),
      "nothing-here": "/auth/callback",
    };
    for (const scheme of ["dark", "light"]) {
      for (const size of SIZES) {
        for (const [state, url] of [...Object.entries(URLS), ["hint", handOff()]]) {
          const label = `${state} ${size.width} ${scheme}`;
          const offMac = state === "no-app";
          await fresh({ scheme, width: size.width, height: size.height, mobile: size.mobile, ua: offMac ? size.off : UA.mac, touch: offMac && size.mobile ? 5 : 0 });
          await load(url);
          await page.wait(700);
          if (state === "hint") assert.equal(await fire(), 4000);
          const name = state === "hint" ? "handed-off" : state;
          const copy = COPY[name];
          const seen = await page.js(`(async () => {
            await document.fonts.ready;
            const section = document.querySelector('section[data-state]:not([hidden])');
            const action = section.querySelector('.act .btn');
            const hint = section.querySelector('[data-hint]');
            const root = document.documentElement;
            const red = [...document.querySelectorAll('*')].filter((el) => {
              const s = getComputedStyle(el);
              return [s.color, s.backgroundColor, s.fill, s.stroke].includes('rgb(255, 69, 58)');
            }).length;
            return {
              shown: ${SHOWN},
              h1: section.querySelector('h1').innerText,
              sub: section.querySelector('.sub').innerText,
              action: [action.innerText, action.tagName, !action.classList.contains('ghost')],
              hint: hint && !hint.hidden ? hint.innerText : null,
              title: document.title,
              mark: ${MARK},
              wide: [...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1).map((n) => n.tagName + '.' + n.className),
              scrollX: root.scrollWidth > innerWidth,
              scrollY: root.scrollHeight > innerHeight,
              bg: getComputedStyle(document.body).backgroundColor,
              fg: getComputedStyle(section.querySelector('h1')).color,
              h1Size: getComputedStyle(section.querySelector('h1')).fontSize,
              font: getComputedStyle(section.querySelector('h1')).fontFamily.split(',')[0].replace(/"/g, ''),
              onest: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Onest').map((f) => f.status),
              warn: getComputedStyle(document.querySelector('.g-bang circle')).fill,
              red,
            };
          })()`);
          assert.deepEqual(seen.shown, [name], label);
          assert.equal(seen.h1, copy.h1, label);
          assert.equal(seen.sub, copy.sub, label);
          assert.deepEqual(seen.action, copy.action, label);
          assert.equal(seen.hint, state === "hint" ? HINT : null, label);
          assert.equal(seen.title, `${copy.h1} — Ownflow`, label);
          assert.equal(seen.mark, copy.mark, label);
          assert.deepEqual(seen.wide, [], `${label}: nothing past the right edge`);
          assert.equal(seen.scrollX, false, `${label}: no sideways scroll`);
          assert.equal(seen.scrollY, false, `${label}: fits one screen`);
          assert.equal(seen.bg, PALETTE[scheme].bg, label);
          assert.equal(seen.fg, PALETTE[scheme].fg, label);
          assert.equal(seen.warn, PALETTE[scheme].warn, label);
          assert.equal(seen.h1Size, size.h1, label);
          assert.equal(seen.font, "Onest", label);
          assert.deepEqual(seen.onest, ["loaded"], `${label}: Onest loaded from the site`);
          assert.equal(seen.red, 0, `${label}: no red`);
          await settled();
        }
      }
    }
  });

  test("looks: with Reduce Motion the check shows drawn at once and nothing spins", async () => {
    await fresh({ motion: "reduce" });
    await load(handOff());
    assert.equal(await page.js(MARK), "done", "done at once, with no working ring first");
    assert.deepEqual(
      await page.js("['.g-work', '.g-pulse', '.g-check'].map((s) => { const c = getComputedStyle(document.querySelector(s)); return [c.animationName, c.transitionDuration]; })"),
      [
        ["none", "0s"],
        ["none", "0s"],
        ["none", "0s"],
      ]
    );
    assert.deepEqual(await held(), [4000, 300000]);
    await settled();
  });
});
