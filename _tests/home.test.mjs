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
const BUILT = ["index.html", "home-v4.css", "home-v4.js"];
// the previous page's files, which stay for pages that visitors have cached and for a quick rollback
const PREVIOUS = ["home.css", "home.js"];
const html = read("index.html");
const css = read("home-v4.css");
const js = read("home-v4.js");
const SOURCES = fs
  .readdirSync(path.join(ROOT, "_src/home"))
  .filter((name) => /\.(html|js)$/.test(name))
  .map((name) => `_src/home/${name}`);
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";
// the seconds the race gives to speaking, set once in build.py
const SAY_SECONDS = Number(read("_src/home/build.py").match(/^SAY_SECONDS = (\d+)$/m)[1]);
const SAY_CLOCK = `0:${String(SAY_SECONDS).padStart(2, "0")}`;

// every start tag with its attributes, comments and scripts' text left out
const tags = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^<>"'])*)>/gi)].map(
  ([, name, rest]) => ({
    name: name.toLowerCase(),
    attrs: Object.fromEntries([...rest.matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*"([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""])),
  })
);
const meta = (key, value) => tags.find((t) => t.name === "meta" && t.attrs[key] === value)?.attrs.content;
// the links whose text is exactly this, an icon inside the link not counted
const linksSaying = (label) =>
  [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter((m) => m[2].replace(/<[^>]*>/g, "").trim() === label)
    .map((m) => m[1]);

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

  test("the previous home.css and home.js stay in place, and are still what their sources build", () => {
    for (const name of PREVIOUS) assert.ok(fs.statSync(path.join(ROOT, name)).size > 10000, name);
    // build.py no longer writes them; the sources are what they were built from
    assert.equal(read("home.css"), read("_src/home/v3.css"), "home.css is v3.css");
    assert.equal(read("home.js"), read("_src/home/core.js") + read("_src/home/v3.js"), "home.js is core.js and v3.js");
    assert.doesNotMatch(html, /home\.(css|js)\b/, "the page uses the versioned files");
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
    // the page has 25 in its markup, and the script adds one more (the race button); this only guards the pattern that finds them
    assert.ok(controls.length > 20);
    for (const t of controls) assert.match(t.attrs["data-cta-id"] ?? "", /^home-[a-z0-9_]+$/, JSON.stringify(t.attrs));
    const ids = controls.map((t) => t.attrs["data-cta-id"]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], "no id twice");
    // the order they have on this page: the header's Calls link, then Download in the header, the hero and the close,
    // then Pricing and Connect your AI in the footer. The names and the targets are the ones every earlier page used.
    const funnel = [
      ["home-meetings_link", "#meetings"],
      ["home-header_download", "download.html"],
      ["home-hero_download", "download.html"],
      ["home-close_download", "download.html"],
      ["home-pricing_link", "pricing.html"],
      ["home-connect_ai_link", "connect-ai.html"],
    ];
    const names = funnel.map(([id]) => id);
    assert.deepEqual(
      controls.filter((t) => names.includes(t.attrs["data-cta-id"])).map((t) => [t.attrs["data-cta-id"], t.attrs.href]),
      funnel
    );
  });

  test("download first: the buttons, Log in and the footer", () => {
    assert.deepEqual(linksSaying("Download"), ["download.html"]);
    assert.deepEqual(linksSaying("Download for Mac, free"), ["download.html", "download.html"]);
    assert.deepEqual(linksSaying("Download for Mac"), ["download.html"]);
    // in the header (hidden below 900 px) and in the footer, where a phone visitor finds it
    assert.deepEqual(linksSaying("Log in"), ["account.html", "account.html"]);
    assert.deepEqual(linksSaying("See what’s in Pro"), ["pricing.html"]);
    for (const [label, target] of [
      ["Changelog", RELEASES],
      ["Pricing", "pricing.html"],
      ["Support", "support.html"],
      ["Privacy", "privacy.html"],
      ["Terms", "terms.html"],
      ["Legal notice", "legal.html"],
      ["Connect your AI", "connect-ai.html"],
    ])
      assert.ok(linksSaying(label).includes(target), `${label} -> ${target}`);
    assert.deepEqual(linksSaying("Blog"), []);
    // "Send myself the Mac link" opens a mail with the download page's address, and collects nothing
    assert.deepEqual(
      linksSaying("Send myself the Mac link"),
      Array(3).fill("mailto:?subject=Ownflow%20for%20Mac&body=https%3A%2F%2Fownflow.ai%2Fdownload.html")
    );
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
    assert.equal(title, "Ownflow. Write at the speed you talk");
    const description = meta("name", "description");
    assert.ok(description.length > 60);
    assert.equal(tags.find((t) => t.name === "link" && t.attrs.rel === "canonical").attrs.href, SITE);
    for (const value of [meta("property", "og:title"), meta("name", "twitter:title")]) assert.equal(value, title);
    for (const value of [meta("property", "og:description"), meta("name", "twitter:description")]) assert.equal(value, description);
    assert.equal(meta("property", "og:image"), `${SITE}og-day.png`);
    assert.equal(meta("name", "twitter:image"), `${SITE}og-day.png`);
    // the share picture is a file of its own, 1200 x 630, so the other pages keep og.png
    const png = fs.readFileSync(path.join(ROOT, "og-day.png"));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.equal(meta("property", "og:url"), SITE);
    assert.equal(meta("property", "og:image:width"), "1200");
    assert.equal(meta("property", "og:image:height"), "630");
    assert.equal(meta("property", "og:image:alt"), "Ownflow. Write at the speed you talk");
    // every sentence of the description is also on the page: its clauses are in the text a visitor reads
    const text = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .toLowerCase();
    for (const clause of description.toLowerCase().split(/[.,]\s*/).filter(Boolean)) assert.ok(text.includes(clause), `"${clause}" is not on the page`);
    assert.ok(!/call/i.test(description), "the description does not mention calls");
    assert.equal(meta("name", "twitter:card"), "summary_large_image");
  });

  test("structured data offers Free and Pro only, with no FAQ", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b["@type"]), ["SoftwareApplication", "Organization"]);
    const [app] = blocks;
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Free", "0", "EUR"], ["Pro", "15", "EUR"]]);
    assert.equal(app.image, `${SITE}og-day.png`, "the structured data names the same share picture as the page's tags");
    assert.match(app.downloadUrl, /\/releases\/latest\/download\/Ownflow-arm64\.dmg$/);
    assert.doesNotMatch(JSON.stringify(blocks), /Business"|trial|coming soon|\b30\b/i);
  });

  test("the seconds of speaking in the race come from one number in build.py", () => {
    assert.match(html, new RegExp(`aria-label="Said out loud, it takes ${SAY_SECONDS} seconds\\."`));
    assert.match(html, new RegExp(`<time id="t1">${SAY_CLOCK}</time>`));
    assert.match(html, new RegExp(`<time id="t2">${SAY_CLOCK}</time>`));
    assert.match(js, new RegExp(`FAST = ${SAY_SECONDS},`));
    for (const name of ["landing-v4.src.html", "v4.js"]) assert.doesNotMatch(read(`_src/home/${name}`), /0:08|FAST = \d|Said out loud, it takes \d/, name);
  });

  test("the three files weigh 70,000 bytes or less, gzipped", () => {
    const bytes = BUILT.reduce((sum, name) => sum + gzipSync(fs.readFileSync(path.join(ROOT, name)), { level: 9 }).length, 0);
    assert.ok(bytes <= 70000, `${bytes} bytes`);
  });
});

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };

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

  // The checks above store "denied" before they look at the page. These start with nothing stored, as a first visit does.
  test("a first visit: the banner waits for the first section, and Tab, a screen reader, an anchor and the footer get it", async () => {
    const { page } = chrome;
    const clear = async () => {
      await page.open(`${base}/`);
      await page.js("localStorage.clear(); sessionStorage.clear()");
      await page.open("about:blank"); // so that the next address is a new page, also when it differs only by its #anchor
    };
    const banner = () =>
      page.js(`(() => {
        const b = document.querySelector("[data-analytics-banner]");
        const style = getComputedStyle(b);
        return { opacity: style.opacity, wait: b.classList.contains("analytics-banner-wait"), visibility: style.visibility, display: style.display,
          hidden: b.closest("[aria-hidden]") !== null, afterSkip: b.previousElementSibling?.classList.contains("skip") === true,
          stored: Object.keys(localStorage).length };
      })()`);
    try {
      for (const [width, height] of [[1440, 900], [390, 664]]) {
        await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
        await clear();
        await page.open(`${base}/`);
        assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"), "banner");
        await page.wait(600);
        let state = await banner();
        assert.equal(state.opacity, "0", `${width}: the race runs uncovered`);
        assert.equal(state.stored, 0, "nothing is stored while it waits");
        // a screen reader finds it: in the tree, before main, right after the skip link
        assert.ok(state.visibility === "visible" && state.display !== "none" && !state.hidden && state.afterSkip, `${width}: in the accessibility tree`);
        // the first section scrolls off the screen: the banner shows
        await page.js("window.scrollTo(0, document.getElementById('top').getBoundingClientRect().bottom + scrollY + 40)");
        assert.ok(await page.until("getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1'"), `${width}: shown after the first section`);
        // and the first section is not enough on its own: part of it still on screen keeps it away
        await page.js("window.scrollTo(0, 0)");
        await page.wait(300);
        assert.equal((await banner()).opacity, "1", "it stays once shown");
        // a page opened at an anchor below the first section asks at once, also with the 90 px the anchors scroll under the top
        for (const hash of ["#dictation", "#meetings", "#price", "#close"]) {
          await clear();
          await page.open(`${base}/${hash}`);
          assert.ok(
            await page.until("document.querySelector('[data-analytics-banner]') && getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1'"),
            `${width}: shown at once at ${hash}`
          );
        }
      }
    } finally {
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
    // Tab: real key presses go to the skip link, then into the banner, which shows when it has focus and which has both buttons
    await clear();
    await page.open(`${base}/`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"));
    assert.equal((await banner()).opacity, "0");
    const tab = async () => {
      const key = { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 };
      await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
    };
    await tab();
    assert.equal(await page.js("document.activeElement.classList.contains('skip')"), true, "the first Tab stop is the skip link");
    await tab();
    assert.equal(await page.js("document.activeElement.closest('[data-analytics-banner]') !== null"), true, "the second Tab stop is in the banner");
    assert.equal((await banner()).opacity, "1", "focus inside shows it");
    const reached = new Set();
    for (let i = 0; i < 6; i++) {
      reached.add(await page.js("document.activeElement.getAttribute('data-analytics-choice') || ''"));
      await tab();
    }
    assert.ok(reached.has("granted") && reached.has("denied"), `both buttons take Tab (${[...reached].join(", ")})`);
    // the footer's Analytics button shows a waiting banner and moves focus into it
    await clear();
    await page.open(`${base}/`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"));
    assert.equal((await banner()).opacity, "0");
    await page.js("document.querySelector('.analytics-footer-button').click()");
    assert.equal((await banner()).opacity, "1");
    assert.equal(await page.js("document.activeElement.closest('[data-analytics-banner]') !== null"), true);
    // other pages ask at once
    await clear();
    await page.open(`${base}/download.html`);
    assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"));
    const other = await banner();
    assert.equal(other.opacity, "1");
    assert.equal(other.wait, false);
    await page.js("localStorage.clear(); sessionStorage.clear()");
  });

  // The race starts 0.7 s after the script runs. A press before that has to stop it for good, not be undone when the timer fires.
  test("a press in the first moments stops the race and it stays stopped", async () => {
    const { page } = chrome;
    await page.open("about:blank");
    await page.open(`${base}/`);
    const at = await page.js("document.querySelector('#race').click(), performance.now()");
    assert.ok(at < 650, `pressed ${Math.round(at)} ms after the page began, before the race started (0.7 s after the script)`);
    await page.wait(2500);
    const state = await page.js(`({
      clocks: document.getElementById("t1").textContent + " " + document.getElementById("t2").textContent,
      button: document.getElementById("race").textContent,
      typedAll: document.getElementById("b1").textContent === document.getElementById("b2").textContent,
    })`);
    assert.equal(state.clocks, `0:23 ${SAY_CLOCK}`, "the race stands at its end");
    assert.equal(state.button, "Run it again");
    assert.equal(state.typedAll, true, "both emails are written out");
    // and the button still does its job: it starts the race again
    await page.js("document.querySelector('#race').click()");
    await page.wait(1500);
    assert.equal(await page.js("document.getElementById('race').textContent"), "Skip the typing");
    assert.notEqual(await page.js("document.getElementById('t1').textContent"), "0:23");
  });

  // Without JavaScript, with reduced motion and with ?still=1 the page is its finished picture: the race stands at
  // second 8, every scene shows its last frame, and nothing waits for the script to be revealed.
  test("without JavaScript the page shows the finished picture, the same as ?still=1", async () => {
    const { page } = chrome;
    const read = () =>
      page.js(`({
        js: document.documentElement.classList.contains("js"),
        clocks: document.getElementById("t1").textContent + " " + document.getElementById("t2").textContent,
        typed: document.getElementById("b1").textContent,
        said: document.getElementById("b2").textContent,
        status: document.getElementById("f2").textContent,
        button: !!document.getElementById("race"),
        hidden: [...document.querySelectorAll(".q")].filter((el) => getComputedStyle(el).opacity !== "1").length,
        tongue: [...document.querySelectorAll("#s_lang p")].filter((el) => getComputedStyle(el).display !== "none").map((el) => el.textContent),
        lanes: [...document.querySelectorAll(".lane svg")].map((el) => getComputedStyle(el).clipPath),
      })`);
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    let plain;
    try {
      await page.open(`${base}/`);
      plain = await read();
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
    assert.equal(plain.js, false);
    assert.equal(plain.clocks, `${SAY_CLOCK} ${SAY_CLOCK}`, "the race at second 8");
    assert.ok(plain.said.endsWith("check the numbers."), "the spoken email is finished");
    assert.ok(plain.typed.length > 20 && plain.typed.length < plain.said.length && plain.said.startsWith(plain.typed.trim()), "the typed one is part way");
    assert.equal(plain.status, "Ready to send");
    assert.equal(plain.button, false, "no button that would do nothing");
    assert.equal(plain.hidden, 0, "the call, the draft and the phone are all shown");
    assert.deepEqual(plain.tongue, ["See you Thursday.English, in Gmail"], "the languages scene ends on English");
    assert.ok(plain.lanes.every((clip) => !/100%/.test(clip)), "the voice tracks are drawn");
    await page.open(`${base}/?still=1`);
    assert.ok(await page.until("document.readyState === 'complete'"));
    await page.wait(1200);
    assert.deepEqual(await read(), plain, "?still=1 shows the same picture");
  });
});
