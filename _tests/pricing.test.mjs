// The pricing page: static rules on the committed files, and its behaviour in headless Chrome.
// The page is built by _src/home/build.py from _src/pricing; _src/home/tools/check-pricing.mjs checks how it looks in
// Chrome and WebKit. Jekyll does not publish folders that start with "_", so this file is not on the site.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const BUILT = ["pricing.html", "pricing-v2.css", "pricing-v2.js"];
const html = read("pricing.html");
const css = read("pricing-v2.css");
const js = read("pricing-v2.js");
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";
const SECTIONS = ["plans", "included", "max", "compare", "data"];
// every link, button and summary of the page, in the order it has in the markup; the last three are in the notes
const CTA_IDS = [
  "skip_link", "header_logo", "header_jobs", "header_pricing", "header_log_in", "header_download", "header_send_link",
  "currency_eur", "currency_usd", "replay", "free_download", "free_send_link", "pro_checkout",
  "write_fix", "write_shorter", "write_formal", "write_friendly", "write_warmer", "write_bullet_points",
  "compare", "terms_link", "privacy_link", "data_local", "data_cloud",
  "footer_pricing", "footer_support", "footer_changelog", "footer_log_in", "footer_privacy", "footer_terms", "footer_legal",
].map((slot) => `pricing-${slot}`);
const NOTE_IDS = ["pricing-pro_note_download"];
const NOTHING_CHARGED = "Payments aren’t open yet, so nothing is charged.";

const markup = html.replace(/<script\b[\s\S]*?<\/script>/g, "");
const tags = [...markup.matchAll(/<(a|button|summary|section|link|img)\b([^>]*)>/g)].map((m) => ({
  name: m[1],
  attrs: Object.fromEntries([...m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? ""])),
}));
const visible = (text) =>
  text
    .replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(/ ([.,:?])/g, "$1")
    .trim();
const clauses = (text) =>
  text
    .split(/(?<=[.!?:])\s+|;\s+|,\s+/)
    .map((s) => s.replace(/[.!?:,]$/, "").trim())
    .filter(Boolean);

describe("the pricing page's files", () => {
  test("the committed files are what the sources build", () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-pricing-build-"));
    try {
      execFileSync("python3", ["-I", path.join(ROOT, "_src/home/build.py"), out], { stdio: "pipe" });
      for (const name of BUILT) assert.equal(fs.readFileSync(path.join(out, name), "utf8"), read(name), `${name}: rebuild it`);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  });

  test("nothing is loaded from another host, and no data: address is used", () => {
    for (const text of [markup, css, js]) assert.doesNotMatch(text, /data:(?:image|font)/);
    for (const t of tags) {
      const address = t.attrs.href ?? t.attrs.src ?? "";
      if (t.name === "a" && /^(https?:)?\/\//.test(address)) assert.equal(address, RELEASES, "the only link to another host");
      else if (t.name !== "a" && t.attrs.rel !== "canonical") assert.doesNotMatch(address, /^(https?:)?\/\//, address);
    }
    assert.doesNotMatch(css, /url\(\s*["']?(https?:)?\/\//);
    assert.doesNotMatch(js, /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon/);
  });

  test("every local link and picture points at a file in the repo or an id of its page", () => {
    const ids = (file) => new Set([...read(file).matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]));
    for (const t of tags) {
      const address = t.attrs.href ?? t.attrs.src;
      if (!address || /^(https?:|mailto:)/.test(address)) continue;
      const [file, anchor] = address.split("#");
      const target = file || "pricing.html";
      assert.ok(fs.existsSync(path.join(ROOT, target)), address);
      if (anchor) assert.ok(ids(target).has(anchor), address);
    }
  });

  test("payments are off: no checkout hook and no billing script, and the one paid button leads to the download", () => {
    assert.doesNotMatch(html, /data-checkout|data-price-of/);
    assert.doesNotMatch(html, /<script[^>]+billing\.js/);
    const buttons = tags.filter((t) => "data-buy" in t.attrs);
    assert.deepEqual(buttons.map((t) => [t.name, t.attrs["data-buy"], t.attrs.href, t.attrs["data-cta-id"]]),
      [["a", "pro", "download.html", "pricing-pro_checkout"]]);
    const max = /<article class="stop max">[\s\S]*?<\/article>/.exec(html)[0];
    assert.doesNotMatch(max, /<a\b|<button\b/, "nothing on Max sells");
    assert.match(max, /<div class="nmr"><h2 class="nm">Max<\/h2><p class="later">Coming later<\/p><\/div><p class="pr">/, "the label stands beside the name");
    assert.equal(max.match(/Coming later/g).length, 1);
  });

  test("heatmaps and recordings stay off here", () => {
    assert.match(html, /<body data-billing-page="pricing">/);
    assert.match(read("analytics.js"), /NO_RECORDING_PATH = \/\(\^\|\\\/\)\(pricing\|/);
  });

  test("every link, button and summary has its pricing-<slot> id, none twice, and the two old styles are gone", () => {
    const controls = tags.filter((t) => ["a", "button", "summary"].includes(t.name));
    assert.deepEqual(controls.map((t) => t.attrs["data-cta-id"]), CTA_IDS);
    for (const id of NOTE_IDS) assert.ok(js.includes(id.slice("pricing-".length).replace(/^(pro|max)_/, "")), id);
    assert.doesNotMatch(html + js, /write_fixed|write_friendlier|menu_|faq_|pro_download|header_dictation|header_meetings|header_privacy/);
  });

  // privacy.html names section views only for the home page, so this page reports none
  test("five sections, none counted", () => {
    const sections = tags.filter((t) => t.name === "section");
    assert.deepEqual(sections.map((t) => t.attrs.id), SECTIONS);
    assert.doesNotMatch(html, /data-section-view/);
  });

  test("Free, Pro and Max, with the amounts of the home page", () => {
    const amounts = [...html.matchAll(/<h2 class="nm">(\w+)<\/h2>(?:<p class="later">[^<]*<\/p><\/div>)?<p class="pr"><small data-u>€<\/small>(\d+)/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(amounts, [["Free", "0"], ["Pro", "18"], ["Max", "69"]]);
    const home = [...read("index.html").matchAll(/<h3>(\w+)<\/h3><p>[^<]*<\/p><\/div><b>€(\d+)/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(amounts, home);
  });

  test("what a buyer has to know is on the page", () => {
    const text = visible(markup);
    for (const line of [
      "Euro prices include VAT. Dollar prices are plus US sales tax where it applies.",
      "Any time. You keep the plan to the end of the paid month.",
      "Your notes stay open. Transcripts older than 30 days open again with Pro. We keep both for 12 months after Pro ends.",
      "Ask within 14 days and the first payment comes back in full.",
      "A call never stops part-way. New hours come with the next month.",
      "We sell in the EU and the US.",
      "Read the terms and the privacy notice.",
    ])
      assert.ok(text.includes(line), line);
  });

  test("structured data offers Free and Pro, the paid one not as in stock, and only lines of the page", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b["@type"]), ["SoftwareApplication"]);
    const [app] = blocks;
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Free", "0", "EUR"], ["Pro", "18", "EUR"]]);
    assert.doesNotMatch(JSON.stringify(blocks), /InStock|availability|trial|iPhone|iOS/);
    const page = visible(markup);
    for (const offer of app.offers)
      for (const clause of clauses(offer.description)) assert.ok(page.includes(clause), `structured data says "${clause}", the page does not`);
  });

  test("title, description, canonical and the share picture", () => {
    const meta = (name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
    assert.match(html, /<title>Ownflow pricing: Free, Pro and Max<\/title>/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}pricing.html">`));
    assert.equal(meta("og:url"), `${SITE}pricing.html`);
    assert.equal(meta("og:image"), `${SITE}og-word.png`);
    assert.equal(meta("twitter:image"), `${SITE}og-word.png`);
    for (const name of ["og:description", "twitter:description"]) assert.equal(meta(name), meta("description"), name);
    assert.match(read("sitemap.xml"), /<loc>https:\/\/ownflow\.ai\/pricing\.html<\/loc>\s*<lastmod>2026-12-23<\/lastmod>/);
  });

  test("llms.txt and llms-full.txt name the three plans, in lines of the page", () => {
    const bullet = read("llms.txt").match(/^- \[Pricing\]\(https:\/\/ownflow\.ai\/pricing\.html\): (.*)$/m)[1];
    assert.match(bullet, /Free.*Pro at €18 or \$18 a month.*Max, at €69 or \$69 a month, is coming later\./);
    assert.match(bullet, /nothing is charged/);

    const full = read("llms-full.txt");
    const start = full.indexOf("Source: https://ownflow.ai/pricing.html");
    assert.ok(start > 0, "llms-full.txt has a pricing section");
    const section = full.slice(start, full.indexOf("\n---\n", start));
    assert.deepEqual([...section.matchAll(/^## (.+)$/gm)].map((m) => m[1]), ["Free", "Pro", "Max", "Before you pay"]);
    // each line is on the page, its picture or one of the two notes
    const page = visible(markup.replace(/<small data-u>€<\/small>/g, "€").replace(/<em>a month<\/em>/g, " a month")) + " " + NOTHING_CHARGED;
    const extra = section
      .split("\n")
      .slice(1)
      .map((line) => line.replace(/^#+ /, "").replace(/^- /, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim())
      .filter((line) => line && !page.includes(line));
    assert.deepEqual(extra, [], "every line of llms-full.txt's pricing section is on the page");
  });
});

describe("the pricing page in a browser", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let server;
  let base;
  let chrome;
  let page;
  const requests = [];
  const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png" };

  before(async () => {
    server = http.createServer((req, res) => {
      let name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
      if (!path.extname(name) && fs.existsSync(path.join(ROOT, `${name}.html`))) name += ".html";
      const file = path.join(ROOT, path.normalize(`/${name}`));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-pricing-chrome-");
    page = chrome.page;
    page.listeners.add((msg) => {
      if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
    });
    await page.send("Network.enable");
  });

  after(async () => {
    await chrome?.close();
    server?.closeAllConnections();
    server?.close();
  });

  const size = (width, height) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
  // A new visit with nothing stored.
  const visit = async (url = "/pricing", { width = 1440, height = 900, timezone = "Europe/Madrid" } = {}) => {
    await page.open("about:blank");
    await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
    await page.send("Emulation.setTimezoneOverride", { timezoneId: timezone });
    await size(width, height);
    requests.length = 0;
    page.problems.length = 0;
    await page.open(`${base}${url}`);
  };
  // The banner answered, so that nothing sits over the page.
  const answered = async (url, options) => {
    await visit(url, options);
    await page.js("document.querySelector('[data-analytics-choice=denied]').click()");
  };
  const stored = () => page.js("[Object.keys(localStorage), Object.keys(sessionStorage)]");
  const foreign = () => requests.filter((url) => !url.startsWith(`${base}/`) && !url.startsWith("data:") && url !== "about:blank");
  const press = async (selector) => {
    const at = await page.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
    const spot = { ...at, button: "left", clickCount: 1 };
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...spot });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...spot });
  };
  const key = async (name, code) => {
    const event = { key: name, code: name, windowsVirtualKeyCode: code, ...(name === "Enter" ? { text: "\r" } : {}) };
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...event });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  };
  const note = (plan) => page.js(`document.querySelector('[data-buy-note=${plan}]').textContent`);

  test("a reader loads nothing from another host and stores nothing, and the paid button only answers", async () => {
    await visit("/pricing");
    for (const plan of ["pro"]) {
      await press(`[data-buy=${plan}]`);
      assert.ok((await note(plan)).startsWith(NOTHING_CHARGED), `${plan}: by mouse`);
    }
    await visit("/pricing");
    for (const plan of ["pro"]) {
      await page.js(`document.querySelector('[data-buy=${plan}]').focus()`);
      await key("Enter", 13);
      assert.ok((await note(plan)).startsWith(NOTHING_CHARGED), `${plan}: by keyboard`);
    }
    assert.equal(await page.js("location.pathname + location.search"), "/pricing", "the page stays");
    assert.deepEqual(await page.js("[...document.querySelectorAll('.fine a')].map((a) => a.dataset.ctaId)"), NOTE_IDS);
    assert.deepEqual(await stored(), [[], []]);
    assert.deepEqual(foreign(), []);
    assert.ok(!requests.some((url) => /billing\.js|supabase/.test(url)), "no billing script and no sign-in library");
    assert.equal(await page.js("typeof window.supabase"), "undefined");
    assert.deepEqual(page.problems, []);
  });

  test("a checkout begun at 15 before is never offered again", async () => {
    await visit("/pricing");
    await page.js(`sessionStorage.setItem('ownflow_pending_checkout', JSON.stringify({ plan_id: 'pro', currency: 'eur' }));
      localStorage.setItem('sb-vppwhrhiegiqijxupxvn-auth-token', JSON.stringify({ access_token: 'x', user: { email: 'name@example.com' } }))`);
    requests.length = 0;
    for (const url of ["/pricing", "/pricing?code=good&plan=pro"]) {
      await page.open(`${base}${url}`);
      await page.wait(300);
      assert.doesNotMatch(await page.js("document.body.textContent"), /Continue to checkout|Signed in as|€15|\$15/, url);
      assert.deepEqual(foreign(), [], url);
    }
    assert.ok(!(await page.js("location.search")).includes("code"), "the sign-in code still leaves the address");
    await page.js("localStorage.clear(); sessionStorage.clear()");
  });

  test("euros in Madrid, dollars in New York, the switch, and the choice kept", async () => {
    const shown = () =>
      page.js(`({ signs: [...document.querySelectorAll('[data-u]')].map((e) => e.textContent).join(''),
        tax: [...document.querySelectorAll('[data-tax-line]')].map((e) => e.textContent),
        pressed: document.querySelector('[data-currency][aria-pressed=true]').dataset.currency })`);
    const euro = { signs: "€€€", tax: ["VAT included"], pressed: "eur" };
    const dollar = { signs: "$$$", tax: ["Plus sales tax where due"], pressed: "usd" };
    await answered("/pricing", { timezone: "Europe/Madrid" });
    assert.deepEqual(await shown(), euro);
    await answered("/pricing", { timezone: "America/New_York" });
    assert.deepEqual(await shown(), dollar);
    await answered("/pricing?currency=eur", { timezone: "America/New_York" });
    assert.deepEqual(await shown(), euro, "?currency=");
    await press("[data-currency=usd]");
    assert.deepEqual(await shown(), dollar);
    assert.equal(await page.js("localStorage.getItem('ownflow_currency')"), "usd", "under the name billing.js used");
    await page.open(`${base}/pricing`);
    assert.deepEqual(await shown(), dollar, "choice kept");
  });

  test("the Mac app's ?plan= brings that plan's card into view", async () => {
    for (const [query, card] of [["plan=pro", "pro"], ["plan=business", "pro"], ["plan=max", "max"]]) {
      for (const [width, height] of [[390, 844], [1440, 900]]) {
        await answered(`/pricing?${query}`, { width, height });
        assert.ok(
          await page.until(`(() => { const r = document.querySelector('.stop.${card}').getBoundingClientRect(); return r.top >= 0 && r.top < 80 })()`),
          `${width}: ${query}`
        );
      }
    }
    await answered("/pricing?plan=other");
    assert.equal(await page.js("scrollY"), 0);
  });

  test("the six styles change the text of the card, and the privacy switch works by mouse and arrow keys", async () => {
    await answered("/pricing");
    const seen = new Set();
    for (const style of ["fix", "shorter", "formal", "friendly", "warmer", "bullet_points"]) {
      await press(`[data-m=${style}]`);
      assert.equal(await page.js("document.querySelectorAll('[data-m][aria-pressed=true]').length"), 1);
      seen.add(await page.js("document.getElementById('wt').textContent"));
    }
    assert.equal(seen.size, 6);
    assert.equal(await page.js("document.getElementById('wt').innerText.split('\\n').length"), 2, "two bullet points, two lines");
    const cloud = () => page.js("[document.querySelector('.pv').classList.contains('cloud'), document.querySelector('.sw [aria-checked=true]').dataset.w]");
    await press("[data-w=cloud]");
    assert.deepEqual(await cloud(), [true, "cloud"]);
    await key("ArrowLeft", 37);
    assert.deepEqual(await cloud(), [false, "local"]);
    await key("ArrowRight", 39);
    assert.deepEqual(await cloud(), [true, "cloud"]);
    assert.deepEqual(page.problems, []);
  });

  test("no sideways scroll and a free header in short and narrow windows", async () => {
    for (const [width, height] of [[844, 390], [720, 450], [640, 400], [390, 844], [320, 640]]) {
      await answered("/pricing", { width, height });
      const fit = await page.js(`(() => { const bottom = Math.max(...[...document.querySelectorAll('.site-header a')].filter((a) => a.getClientRects().length).map((a) => a.getBoundingClientRect().bottom));
        return { across: document.documentElement.scrollWidth - innerWidth, header: bottom <= document.querySelector('h1').getBoundingClientRect().top } })()`);
      assert.deepEqual(fit, { across: 0, header: true }, `${width}x${height}`);
    }
  });

  test("a paid price copies with a space before 'a month'", async () => {
    await answered("/pricing");
    const copied = (plan) =>
      page.js(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.stop.${plan} .pr'));
        getSelection().removeAllRanges(); getSelection().addRange(r); return getSelection().toString() })()`);
    assert.deepEqual([await copied("pro"), await copied("max")], ["€18 a month", "€69 a month"]);
    await press("[data-currency=usd]");
    assert.equal(await copied("max"), "$69 a month");
  });

  // "The sound of your dictation" is large white text over the light part of the picture, so it needs 3:1 (WCAG 1.4.3).
  test("with the cloud shown, the line about the sound of dictation keeps 3:1 against the picture", async () => {
    const LINE = ".here .only";
    // where the words are, and the viewport with their letters made invisible
    const behind = async () => {
      assert.equal(await page.js(`getComputedStyle(document.querySelector('${LINE}')).color`), "rgb(255, 255, 255)", "white words");
      const boxes = await page.js(`(() => { const e = document.querySelector('${LINE}'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.style.color = 'transparent';
        const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].map((b) => [b.left, b.top, b.width, b.height].map(Math.round)) })()`);
      assert.ok(boxes.length, "the line is shown");
      await page.wait(100);
      const { data } = await page.send("Page.captureScreenshot", { format: "png" });
      return { boxes, data };
    };
    // white against the lightest pixel behind the words
    const ratio = ({ boxes, data }) =>
      page.js(`new Promise((done, fail) => { const img = new Image(); img.onerror = () => fail(new Error('no picture')); img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const linear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        let lightest = 0;
        for (const box of ${JSON.stringify(boxes)}) { const d = x.getImageData(...box).data;
          for (let i = 0; i < d.length; i += 4) lightest = Math.max(lightest, 0.2126 * linear(d[i]) + 0.7152 * linear(d[i + 1]) + 0.0722 * linear(d[i + 2])) }
        done(1.05 / (lightest + 0.05)) }; img.src = 'data:image/png;base64,${data}' })`);

    const low = [];
    const measure = async (name, shot) => {
      const r = await ratio(shot);
      if (!(r >= 3)) low.push(`${name}: ${r.toFixed(2)}`);
    };
    for (const [width, height] of [[1440, 900], [1280, 700], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
      await answered("/pricing", { width, height });
      await press("[data-w=cloud]");
      await page.wait(700); // the cloud's column has opened
      await measure(`${width}x${height}`, await behind());
    }
    // without the script the line and the cloud's column both stand from the start
    await answered("/pricing");
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    let plain;
    try {
      await page.open(`${base}/pricing`);
      plain = await behind();
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
    await page.open(`${base}/pricing`);
    await measure("without JavaScript", plain);
    assert.deepEqual(low, []);
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("with reduced motion or ?still=1 nothing moves and the Mac window keeps its text", async () => {
    const reduced = (on) => page.send("Emulation.setEmulatedMedia", { features: on ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] });
    const rest = () =>
      page.js(`({ running: document.getAnimations().filter((a) => a.playState === 'running').length,
        hidden: [...document.querySelectorAll('#dict .w')].filter((e) => getComputedStyle(e).opacity !== '1').length })`);
    try {
      await reduced(true);
      await answered("/pricing");
      assert.deepEqual(await rest(), { running: 0, hidden: 0 }, "reduced motion");
    } finally {
      await reduced(false);
    }
    await answered("/pricing?still=1");
    assert.deepEqual(await rest(), { running: 0, hidden: 0 }, "?still=1");
  });

  test("a first visit: the banner waits until the plans are above the screen, with ?plan= too", async () => {
    const shows = () => page.js("getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity !== '0'");
    const to = (id) => page.js(`window.scrollTo({ top: document.getElementById('${id}').getBoundingClientRect().top + scrollY, behavior: 'instant' })`);
    for (const [width, height] of [[1440, 900], [390, 844], [390, 664]]) {
      for (const query of ["", "?plan=pro", "?plan=max"]) {
        const at = `${width}x${height}${query}`;
        await visit(`/pricing${query}`, { width, height });
        assert.ok(await page.until("document.querySelector('[data-analytics-banner]')"), at);
        await page.wait(300);
        assert.equal(await shows(), false, `${at}: waits`);
        // ?plan=pro on a phone stops partway down the plans, and the banner still waits there
        if (query === "?plan=pro" && width === 390)
          assert.ok(await page.js("scrollY > 0 && document.getElementById('plans').getBoundingClientRect().bottom > 1"), at);
        await to("included");
        assert.ok(await page.until("getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1'"), `${at}: asks below the plans`);
        await to("plans");
        assert.ok(await page.until("getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '0'"), `${at}: steps aside again`);
        assert.deepEqual(await stored(), [[], []], at);
      }
    }
    // the footer's button shows a waiting banner for good: the visitor asked for it
    await visit("/pricing");
    await page.js("document.querySelector('.analytics-footer-button').click()");
    await to("plans");
    await page.wait(100);
    assert.equal(await shows(), true);
  });

  const withoutScript = () =>
    page.js(`(() => { const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      return { js: document.documentElement.classList.contains('js'),
        buy: [...document.querySelectorAll('[data-buy]')].map((a) => a.getAttribute('href')),
        cloud: shown(document.querySelector('.up li')), local: [...document.querySelectorAll('.here li')].filter(shown).map((li) => li.textContent),
        switches: [...document.querySelectorAll('.cur, .sw')].filter(shown).length } })()`);
  const plain = { js: false, buy: ["download.html"], cloud: true, local: ["The sound of your dictation"], switches: 0 };

  test("without JavaScript the paid button downloads, and every line about the cloud is shown", async () => {
    await visit("/pricing");
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      for (const [width, height] of [[1440, 900], [390, 844]]) {
        await size(width, height);
        await page.open(`${base}/pricing`);
        assert.deepEqual(await withoutScript(), plain, String(width));
      }
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
  });

  test("if pricing-v2.js does not load, the page reads the same way", async () => {
    await page.send("Network.setBlockedURLs", { urls: ["*pricing-v2.js*"] });
    try {
      await answered("/pricing");
      assert.deepEqual(await withoutScript(), plain);
    } finally {
      await page.send("Network.setBlockedURLs", { urls: [] });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });
});
