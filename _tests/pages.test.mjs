// The inner pages in their shared look: the wrong-address page, the links to support questions, and the two shapes of
// the analytics question. Jekyll does not publish folders that start with "_", so this file is not on the site.
//
//   node --test _tests/pages.test.mjs

import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HAVE_CHROME, launchChrome } from "./chrome.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const PAGES = ["404", "account", "billing/done", "bot", "connect-ai", "download", "dpa", "legal", "meetings", "notice", "privacy", "support", "terms"];

describe("the files", () => {
  test("every inner page uses pages.css and the new link picture, and none of the old stylesheets", () => {
    for (const name of PAGES) {
      const html = read(`${name}.html`);
      assert.match(html, /<html lang="en" data-pages>/, name);
      assert.match(html, /href="(\.\.\/|\/)?pages\.css"/, name);
      assert.doesNotMatch(html, /tokens\.css|site\.css|og\.png|lockup-paper/, name);
    }
    assert.ok(!fs.existsSync(path.join(ROOT, "og.png")));
  });

  test("the wrong-address page is not indexed, and every address in it starts at the root", () => {
    const html = read("404.html");
    assert.match(html, /<meta name="robots" content="noindex">/);
    for (const [, address] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      assert.match(address, /^(\/|#|https:|mailto:)/, address);
    }
  });
});

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };

describe("in a browser", { skip: HAVE_CHROME ? false : "Google Chrome is not here" }, () => {
  let server, chrome, page, base;

  before(async () => {
    // Answers the way GitHub Pages does: the short address is the .html file, and anything else is 404.html.
    server = http.createServer((req, res) => {
      const name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
      let file = path.join(ROOT, path.extname(name) ? name : `${name}.html`);
      let status = 200;
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
        file = path.join(ROOT, "404.html");
        status = 404;
      }
      res.writeHead(status, { "content-type": TYPES[path.extname(file)] || "text/plain" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-site-pages-");
    page = chrome.page;
    await page.send("Network.enable");
    await page.send("Network.setBlockedURLs", { urls: ["*posthog*"] });
  });

  after(async () => {
    await chrome?.close();
    server?.close();
  });

  test("a wrong address at any depth shows our page, styled, with a way home", async () => {
    for (const address of ["/nothing", "/a/b/c", "/billing/nothing"]) {
      await page.open(base + address);
      assert.equal(await page.js("document.querySelector('h1').textContent"), "This page isn’t here", address);
      assert.equal(await page.js("getComputedStyle(document.querySelector('.site-header')).position"), "absolute", address);
      assert.equal(await page.js("document.querySelector('[data-cta-id=\"404-home\"]').href"), `${base}/`, address);
    }
  });

  test("a link to a closed support question opens it, on arrival and on the same page", async () => {
    const open = (id) => page.js(`document.getElementById("${id}").closest("details").open`);
    await page.open(`${base}/support`);
    assert.equal(await open("install"), false);
    await page.open(`${base}/nothing`);
    await page.open(`${base}/support#updates`);
    assert.equal(await open("updates"), true);
    await page.js("location.hash = '#uninstall'");
    await page.until("document.getElementById('uninstall').closest('details').open");
    assert.equal(await open("uninstall"), true);
    assert.equal(await open("updates"), false, "one at a time");
  });

  test("the analytics question is one line, and Details holds the rest", async () => {
    await page.open(`${base}/terms`);
    await page.js("localStorage.clear()");
    await page.open(`${base}/terms`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"));
    const banner = "document.querySelector('[data-analytics-banner]')";
    const texts = (selector) => page.js(`[...${banner}.querySelectorAll('${selector}')].filter((n) => n.checkVisibility()).map((n) => n.textContent)`);
    assert.deepEqual(await texts("h2, p, a"), ["Allow site analytics?", "Visits on some pages may be recorded."]);
    assert.deepEqual(await texts("button"), ["Details", "Allow", "Don’t allow"]);
    await page.js(`${banner}.querySelector('[aria-expanded="false"]').click()`);
    const open = await texts("h2, p, a");
    assert.equal(open.length, 5);
    assert.match(open[1], /^If you allow it, PostHog in the EU receives /);
    assert.equal(open[4], "Privacy");
    assert.equal(await page.js(`${banner}.querySelector('[aria-controls]').getAttribute('aria-expanded')`), "true");
  });

  test("the question takes under 30% of a 393 by 760 screen", async () => {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 393, height: 760, deviceScaleFactor: 1, mobile: true });
    await page.open(`${base}/download`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"));
    const share = await page.js("document.querySelector('[data-analytics-banner]').getBoundingClientRect().height / 760");
    assert.ok(share < 0.3, String(share));
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("a phone copies the Mac address and a narrow Mac downloads", async () => {
    const visible = selector => page.js(`[...document.querySelectorAll('${selector}')].filter(e => e.offsetWidth).map(e => e.innerText)`);
    const ua = await page.js("navigator.userAgent");
    try {
      await page.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone) Safari" });
      await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await page.open(`${base}/download`);
      assert.deepEqual(await visible("header .btn, main .btn"), ["Copy Mac link"]);
      assert.deepEqual(await visible("h1"), ["Get Ownflow for Mac"]);
      const click = "document.querySelector('.mac-link button').click()";
      await page.js("Object.defineProperty(navigator, 'clipboard', {value: {writeText: text => window.copied = text}})");
      await page.js(click);
      assert.equal(await page.js("window.copied"), "https://ownflow.ai/download");
      assert.deepEqual(await visible(".mac-link [role=status]"), ["Download link copied."]);
      await page.js("navigator.clipboard.writeText = async () => { throw Error() }");
      await page.js(click);
      assert.equal(await page.js("getSelection().toString()"), "https://ownflow.ai/download");
      assert.match((await visible(".mac-link [role=status]"))[0], /Nothing was copied/);
      await page.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Macintosh)" });
      await page.send("Emulation.setDeviceMetricsOverride", { width: 400, height: 844, deviceScaleFactor: 1, mobile: false });
      await page.open(`${base}/download`);
      assert.equal((await visible("main .btn-download")).length, 1);
      assert.deepEqual(await visible(".mac-link button"), []);
    } finally {
      await page.send("Emulation.setUserAgentOverride", { userAgent: ua });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });
});
