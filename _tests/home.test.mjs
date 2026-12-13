// The home page: static rules on the committed files, and consent in headless Chrome.
// The page is built by _src/home/build.py; _src/home/tools/check-home.mjs checks how it looks and behaves.
// Jekyll does not publish folders that start with "_", so this file is not on the site.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const BUILT = ["index.html", "home.css", "home.js"];
const html = read("index.html");
const css = read("home.css");
const js = read("home.js");
const SOURCES = fs
  .readdirSync(path.join(ROOT, "_src/home"))
  .filter((name) => /\.(html|js)$/.test(name))
  .map((name) => `_src/home/${name}`);
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";

// every start tag with its attributes, comments and scripts' text left out
const tags = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^<>"'])*)>/gi)].map(
  ([, name, rest]) => ({
    name: name.toLowerCase(),
    attrs: Object.fromEntries([...rest.matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*"([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""])),
  })
);
const meta = (key, value) => tags.find((t) => t.name === "meta" && t.attrs[key] === value)?.attrs.content;
// the links whose text is exactly this
const linksSaying = (label) =>
  [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([^<]*)<\/a>/g)].filter((m) => m[2].trim() === label).map((m) => m[1]);

describe("the home page's files", () => {
  test("the committed files are what the sources build", () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-home-build-"));
    try {
      execFileSync("python3", ["-I", path.join(ROOT, "_src/home/build.py"), out], { stdio: "pipe" });
      for (const name of BUILT) assert.equal(fs.readFileSync(path.join(out, name), "utf8"), read(name), `${name}: rebuild it`);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  });

  test("no draft mark, no logo tile and no Google Fonts", () => {
    const marks = /Draft, |drawings with scripted|This drawing|landing v3|claude:search|lg-slot|data-logo|fonts\.googleapis|fonts\.gstatic/;
    for (const name of BUILT) assert.doesNotMatch(read(name), marks, name);
  });

  test("nothing claims that a call's audio is never kept", () => {
    for (const name of [...SOURCES, "index.html", "home.js"]) assert.doesNotMatch(read(name), /keeps? no audio/i, name);
  });

  test("no form, and no email or password field", () => {
    assert.doesNotMatch(html, /<form|type="email"|type="password"/);
    assert.equal(tags.filter((t) => ["form", "input", "textarea", "select"].includes(t.name)).length, 0);
  });

  test("nothing is loaded from another host", () => {
    for (const t of tags) {
      if (t.attrs.src !== undefined) assert.doesNotMatch(t.attrs.src, /^(https?:)?\/\/|^data:/, `<${t.name} src>`);
      if (t.name === "link" && t.attrs.rel !== "canonical") assert.doesNotMatch(t.attrs.href, /^(https?:)?\/\//, `<link ${t.attrs.rel}>`);
      const href = t.attrs.href;
      if (t.name === "a" && /^(https?:)?\/\//.test(href)) assert.ok(href.startsWith(SITE) || href === RELEASES, href);
    }
    assert.doesNotMatch(css, /url\(\s*["']?(https?:)?\/\/|@import/);
    assert.doesNotMatch(js, /\b(fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|document\.cookie|getUserMedia)/);
  });

  test("every local link points at a file in the repo or an id on the page", () => {
    const ids = new Set(tags.map((t) => t.attrs.id).filter(Boolean));
    const targets = tags
      .flatMap((t) => [t.attrs.href, t.attrs.src])
      .filter((v) => v !== undefined && !/^(https?:|mailto:)/.test(v));
    assert.ok(targets.length > 20);
    for (const target of targets) {
      assert.ok(target !== "" && target !== "#" && !target.startsWith("/"), `"${target}": a real, relative target`);
      const [file, anchor] = target.split("#");
      if (file) assert.ok(fs.existsSync(path.join(ROOT, file)), `${target}: no such file`);
      else assert.ok(ids.has(anchor), `${target}: no such id`);
    }
    for (const [, file] of css.matchAll(/url\(([^)#'"]+\.woff2)\)|url\(['"]([^'"#]+\.woff2)['"]\)/g))
      if (file) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
    assert.match(css, /url\(fonts\/onest\.woff2\)/);
  });

  test("every link and button has a home-<slot> id, and the six funnel ids stay in order, each on its target", () => {
    const controls = tags.filter((t) => ["a", "button", "summary"].includes(t.name) || t.attrs.role === "button");
    assert.ok(controls.length > 50);
    for (const t of controls) assert.match(t.attrs["data-cta-id"] ?? "", /^home-[a-z0-9_]+$/, JSON.stringify(t.attrs));
    const ids = controls.map((t) => t.attrs["data-cta-id"]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], "no id twice");
    const funnel = [
      ["home-header_download", "download.html"],
      ["home-hero_download", "download.html"],
      ["home-meetings_link", "#meetings"],
      ["home-connect_ai_link", "connect-ai.html"],
      ["home-close_download", "download.html"],
      ["home-pricing_link", "pricing.html"],
    ];
    const names = funnel.map(([id]) => id);
    assert.deepEqual(
      controls.filter((t) => names.includes(t.attrs["data-cta-id"])).map((t) => [t.attrs["data-cta-id"], t.attrs.href]),
      funnel
    );
  });

  test("download first: the buttons, Log in and the footer", () => {
    assert.deepEqual(linksSaying("Download for Mac"), ["download.html", "download.html", "download.html"]);
    assert.deepEqual(linksSaying("Log in"), ["account.html", "account.html"]);
    for (const [label, target] of [
      ["Changelog", RELEASES],
      ["Support", "support.html"],
      ["Privacy", "privacy.html"],
      ["Terms", "terms.html"],
      ["Legal notice", "legal.html"],
      ["privacy notice", "privacy.html"],
      ["Set up your AI", "connect-ai.html"],
    ])
      assert.ok(linksSaying(label).includes(target), `${label} -> ${target}`);
    assert.deepEqual(linksSaying("Blog"), []);
    assert.match(js, /https:\/\/ownflow\.ai\/download\.html/);
  });

  test("the footer's only ul is the Legal list, where analytics.js adds its button", () => {
    const footer = html.match(/<footer class="site-footer[\s\S]*<\/footer>/)?.[0];
    assert.ok(footer, "a .site-footer");
    assert.match(footer, /<nav[\s\S]*<ul>[\s\S]*<\/nav>/);
    assert.equal(footer.match(/<ul\b/g).length, 1);
    assert.match(footer, /<h4>Legal<\/h4><ul>/);
  });

  test("title, description, canonical and the share image", () => {
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.equal(title, "Ownflow: type by voice, and get notes from every call");
    const description = meta("name", "description");
    assert.ok(description.length > 60);
    assert.equal(tags.find((t) => t.name === "link" && t.attrs.rel === "canonical").attrs.href, SITE);
    for (const value of [meta("property", "og:title"), meta("name", "twitter:title")]) assert.equal(value, title);
    for (const value of [meta("property", "og:description"), meta("name", "twitter:description")]) assert.equal(value, description);
    assert.equal(meta("property", "og:image"), `${SITE}og.png`);
    assert.equal(meta("property", "og:url"), SITE);
    assert.equal(meta("property", "og:image:width"), "1200");
    assert.equal(meta("property", "og:image:height"), "630");
    assert.ok(meta("property", "og:image:alt"));
    assert.equal(meta("name", "twitter:card"), "summary_large_image");
  });

  test("structured data offers Free and Pro only, with no FAQ", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b["@type"]), ["SoftwareApplication", "Organization"]);
    const [app] = blocks;
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Free", "0", "EUR"], ["Pro", "15", "EUR"]]);
    assert.match(app.downloadUrl, /\/releases\/latest\/download\/Ownflow-arm64\.dmg$/);
    assert.doesNotMatch(JSON.stringify(blocks), /Business"|trial|coming soon|\b30\b/i);
  });

  test("the three files weigh 70,000 bytes or less, gzipped", () => {
    const bytes = BUILT.reduce((sum, name) => sum + gzipSync(fs.readFileSync(path.join(ROOT, name)), { level: 9 }).length, 0);
    assert.ok(bytes <= 70000, `${bytes} bytes`);
  });
});

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

describe("consent on the home page", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let server;
  let base;
  let chrome;
  const requests = [];

  before(async () => {
    server = http.createServer((req, res) => {
      const name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
      const file = path.join(ROOT, path.normalize(`/${name}`));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-home-chrome-");
    chrome.page.listeners.add((msg) => {
      if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
    });
    await chrome.page.send("Network.enable");
  });

  after(async () => {
    await chrome?.close();
    server?.closeAllConnections();
    server?.close();
  });

  test("the banner asks, nothing loads before an answer, and the footer can reopen it", async () => {
    const { page } = chrome;
    const foreign = () => requests.filter((url) => !url.startsWith(`${base}/`) && !url.startsWith("data:"));
    await page.open(`${base}/`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"), "banner");
    await page.js("window.scrollTo(0, document.documentElement.scrollHeight)");
    await page.wait(500);
    assert.ok(requests.length >= 4, "the page's own files were requested");
    assert.deepEqual(foreign(), []);
    assert.equal(await page.js("typeof window.posthog"), "undefined");
    assert.deepEqual(await page.js("Object.keys(localStorage)"), []);
    assert.equal(
      await page.js("document.querySelector('.analytics-footer-button')?.closest('ul').parentElement.querySelector('h4').textContent"),
      "Legal"
    );
    await page.js("document.querySelector('[data-analytics-choice=denied]').click()");
    assert.ok(await page.until("!document.querySelector('[data-analytics-banner]')"), "banner closed");
    await page.js("document.querySelector('.analytics-footer-button').click()");
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"), "banner again");
    assert.deepEqual(foreign(), []);
    assert.deepEqual(page.problems, []);
  });
});
