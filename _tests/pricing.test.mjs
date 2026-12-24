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
import { swapped, switches } from "./pay-harness.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const BUILT = ["pricing.html", "pricing-v3.css", "pricing-v2.js"];
const html = read("pricing.html");
const css = read("pricing-v3.css");
const js = read("pricing-v2.js");
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";
// by id, or by class where a section has none
const SECTIONS = ["plans", "compare", "included", "cmp", "data"];
// every link, button and summary of the page, in the order it has in the markup; the last three are in the notes
const CTA_IDS = [
  "skip_link", "header_logo", "header_jobs", "header_pricing", "header_log_in", "header_download", "header_send_link",
  "replay", "free_download", "free_send_link", "pro_checkout", "max_checkout",
  "write_fix", "write_shorter", "write_formal", "write_friendly", "write_warmer", "write_bullet_points",
  "terms_link", "privacy_link", "data_local", "data_cloud",
  "footer_pricing", "footer_support", "footer_changelog", "footer_log_in", "footer_privacy", "footer_terms", "footer_legal", "footer_withdraw",
].map((slot) => `pricing-${slot}`);
const NOTE_IDS = ["pricing-pro_note_download", "pricing-max_note_download", "pricing-max_note_write"];
const NOTHING_CHARGED = "Payments aren’t open yet, so nothing is charged.";
// The accepted sentence of the text files about Max, which the page says in two places.
const MAX_IN_TEXT = "Max at €69 a month, tax included, with 20 hours of cloud calls a month.";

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
      // as GitHub Pages answers it: ./ is the home page and /privacy is privacy.html
      const name = file === "" ? "pricing" : file === "./" ? "index" : file;
      const target = path.extname(name) ? name : `${name}.html`;
      assert.ok(fs.existsSync(path.join(ROOT, target)), address);
      if (anchor) assert.ok(ids(target).has(anchor), address);
    }
  });

  test("payments are off: no checkout hook, the one switch read before the page's script, and the paid buttons lead to the download", () => {
    assert.doesNotMatch(html, /data-checkout|data-price-of/);
    // billing.js is here for sales_open alone; buy.test.mjs tries the buttons with it off and on.
    const at = (name) => html.indexOf(`<script src="${name}"`);
    assert.ok(at("billing.js") > 0 && at("billing.js") < at("pricing-v2.js"), "billing.js, then pricing-v2.js");
    for (const plan of ["pro", "max"]) {
      const button = tags.find((t) => t.attrs["data-buy"] === plan);
      assert.deepEqual([button.name, button.attrs.href, button.attrs["data-cta-id"]], ["a", "download", `pricing-${plan}_checkout`]);
    }
    const { supportEmail } = JSON.parse(read("support.json"));
    assert.ok(js.includes(`mailto:${supportEmail}?`), "'write to us' goes to the site's support address");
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
    assert.deepEqual(sections.map((t) => t.attrs.id || t.attrs.class), SECTIONS);
    assert.doesNotMatch(html, /data-section-view/);
  });

  test("Free, Pro and Max, with the amounts of the home page", () => {
    const amounts = [...html.matchAll(/<h2 class="nm">(\w+)<\/h2><p class="pr"><small data-u>€<\/small>(\d+)/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(amounts, [["Free", "0"], ["Pro", "18"], ["Max", "69"]]);
    const home = [...read("index.html").matchAll(/<h3>(\w+)<\/h3><p>[^<]*<\/p><\/div><b>€(\d+)/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(amounts, home);
  });

  test("what a buyer has to know is on the page", () => {
    const text = visible(markup);
    for (const line of [
      "Prices include VAT or US sales tax.",
      "Any time. You keep the plan to the end of the paid month.",
      "Ask within 14 days and the first payment comes back in full.",
      "A call never stops part-way. New hours come with the next month.",
      "We sell in the EU and the US.",
      "Read the terms and the privacy notice.",
    ])
      assert.ok(text.includes(line), line);
  });

  test("calls: written down on the Mac without an account, in the cloud with one", () => {
    const text = visible(markup);
    for (const line of [
      "Dictation and calls on your Mac No limit, no account",
      "Cloud calls with live words – No 6 hours a month 20 hours a month",
      "Calls you keep on your Mac",
      "Sound of calls in the cloud",
      "Calls in the cloud and AI need an account.",
    ])
      assert.ok(text.includes(line), line);
    assert.doesNotMatch(text, /Calls and AI need an account|Calls written down, with an account/);
  });

  test("the comparison stands open under the prices, and each cell says what is live", () => {
    const at = (id) => html.indexOf(`<section class="${id === "plans" ? "sky" : id === "compare" ? "cp" : "has"}" id="${id}">`);
    assert.ok(at("plans") >= 0 && at("plans") < at("compare") && at("compare") < at("included"), "directly under the three prices");
    assert.doesNotMatch(html, /<details|Compare everything|Coming later/);
    const section = html.match(/<section class="cp" id="compare">([\s\S]*?)<\/section>/)[1];
    // no line between the heading and the table: the line that stood there is for a site that sells nothing
    assert.match(section, /<h2>What’s in each plan\.<\/h2><table>/);
    // a tick or a dash says Yes or No to a screen reader; the dash itself is hidden from it
    const words = (cell) => cell.replace(/<span aria-hidden="true">[^<]*<\/span>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const rows = [...section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) => [...row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((cell) => words(cell[2])));
    assert.deepEqual(rows, [
      ["", "Free €0", "Pro €18 a month", "Max €69 a month"],
      ["Dictation and calls on your Mac", "No limit, no account"],
      ["AI notes for your calls", "3 calls, then 1 a day", "Every call", "Every call"],
      ["Next steps and a follow-up draft", "3 calls", "Every call", "Every call"],
      ["Rewrite any text", "10 to try", "Yes", "Yes"],
      ["Your calls in Claude, ChatGPT or Cursor", "Notes, 30 days", "All calls", "All calls"],
      ["Cloud calls with live words", "No", "6 hours a month", "20 hours a month"],
      ["Cleaned-up dictation, help on a cloud call", "No", "Yes", "Yes"],
    ]);
    assert.doesNotMatch(section, /role="/, "a plain table needs none");
    // the Free card names the Mac alone until the iPhone app is public
    assert.ok(html.includes('<p class="wh">Writes down what you say, on your Mac.</p>'));
  });

  test("structured data offers the three plans, none of the paid ones as in stock, and only lines of the page", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b["@type"]), ["SoftwareApplication"]);
    const [app] = blocks;
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Free", "0", "EUR"], ["Pro", "18", "EUR"], ["Max", "69", "EUR"]]);
    assert.doesNotMatch(JSON.stringify(blocks), /InStock|availability|trial|iPhone|iOS/);
    const page = visible(markup);
    for (const offer of app.offers)
      for (const clause of clauses(offer.description)) assert.ok(page.includes(clause), `structured data says "${clause}", the page does not`);
  });

  test("title, description, canonical and the share picture", () => {
    const meta = (name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
    assert.match(html, /<title>Ownflow pricing: Free, Pro and Max<\/title>/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}pricing">`));
    assert.equal(meta("og:url"), `${SITE}pricing`);
    assert.equal(meta("og:image"), `${SITE}og-word.png`);
    assert.equal(meta("twitter:image"), `${SITE}og-word.png`);
    for (const name of ["og:description", "twitter:description"]) assert.equal(meta(name), meta("description"), name);
    assert.match(read("sitemap.xml"), /<loc>https:\/\/ownflow\.ai\/pricing<\/loc>\s*<lastmod>2026-12-24<\/lastmod>/);
  });

  test("llms.txt and llms-full.txt name the three plans, in lines of the page", () => {
    const bullet = read("llms.txt").match(/^- \[Pricing\]\(https:\/\/ownflow\.ai\/pricing\): (.*)$/m)[1];
    assert.match(bullet, /Free.*Pro at €18 a month, tax included, and Max at €69 a month, tax included, with 20 hours of cloud calls a month\./);
    for (const name of ["llms.txt", "llms-full.txt", "pricing.html", "pricing-v2.js"]) assert.doesNotMatch(read(name), /\$\s?\d|\bUSD\b|dollar/i, `${name}: no dollar price`);
    for (const name of ["llms.txt", "llms-full.txt"]) assert.doesNotMatch(read(name), /nothing is charged/i, `${name}: payments are open`);

    const full = read("llms-full.txt");
    const start = full.indexOf("Source: https://ownflow.ai/pricing\n");
    assert.ok(start > 0, "llms-full.txt has a pricing section");
    const section = full.slice(start, full.indexOf("\n---\n", start));
    assert.deepEqual([...section.matchAll(/^## (.+)$/gm)].map((m) => m[1]), ["Free", "Pro", "Max", "Before you pay"]);
    // each line is on the page, its picture or the note about Max
    const page = visible(markup.replace(/<small data-u>€<\/small>/g, "€").replace(/<em>a month<\/em>/g, " a month")) + " " + MAX_IN_TEXT;
    const extra = section
      .split("\n")
      .slice(1)
      .map((line) => line.replace(/^#+ /, "").replace(/^- /, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim())
      .filter((line) => line && !page.includes(line));
    assert.deepEqual(extra, [], "every line of llms-full.txt's pricing section is on the page");
  });
});

// Hex colours of a rule's background, as hue (degrees), saturation and lightness.
const hsl = (hex) => {
  const [r, g, b] = [0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return { h, s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l };
};

describe("the pricing page's look", () => {
  // Night turns into rose and paper: no orange or yellow under the blue, in the sky, the picture frames or the
  // privacy card. Paper is warm too, but too light to read as yellow.
  test("the sky, the picture frames and the privacy card have no orange or yellow in them", () => {
    const rules = [...css.matchAll(/([^{}]*\.(?:sky|ds|here)(?![\w-])[^{}]*)\{[^{}]*?background:([^;{}]*)/g)];
    assert.ok(rules.length >= 5, `${rules.length} rules with a background`);
    const warm = rules.flatMap(([, selector, background]) =>
      [...background.matchAll(/#([0-9a-f]{6})(?:[0-9a-f]{2})?\b/gi)]
        .map((m) => ({ selector: selector.trim(), hex: m[1], ...hsl(m[1]) }))
        .filter((c) => c.h >= 10 && c.h <= 65 && c.s > 0.5 && c.l < 0.9)
        .map((c) => `${c.selector}: #${c.hex}`)
    );
    assert.deepEqual(warm, []);
  });

  // _src/pricing/mark.html is the only copy of the mark, so that changing it changes every place the page shows one
  test("the round mark is one part, the same in all five places, with no glow and no big disc", () => {
    const mark = read("_src/pricing/mark.html").trim();
    assert.equal(html.split(mark).length - 1, 5);
    assert.equal([...html.matchAll(/class="mk"/g)].length, 5);
    // every rule for a mark the page shows; the call scene's (.tl3) is not in the markup
    const glows = [...css.matchAll(/([^{}]*\.mk(?![\w-])[^{}]*)\{[^{}]*box-shadow:(?!none)/g)].map((m) => m[1].trim()).filter((selector) => !selector.includes(".tl3"));
    assert.deepEqual(glows, []);
    assert.doesNotMatch(css, /\.wk[^{}]*\.mk\s*\{[^}]*width:30cqw/);
  });

  // name and price come first, then the sentence, the card and the buttons, in the markup as on a phone
  test("each plan's markup reads in the order a phone shows it", () => {
    const stops = [...html.matchAll(/<article class="stop (\w+)">([\s\S]*?)<\/article>/g)];
    assert.deepEqual(stops.map((m) => m[1]), ["free", "pro", "max"]);
    for (const [, name, body] of stops) {
      const at = ['<h2 class="nm">', '<p class="pr">', '<p class="wh">', '<div class="sc">', 'class="go', 'class="fine"'].map((s) => body.indexOf(s));
      assert.ok(at.every((n) => n >= 0), `${name}: ${at}`);
      assert.deepEqual([...at].sort((a, b) => a - b), at, `${name}: ${at}`);
    }
  });

  test("the call's name", () => {
    assert.ok(visible(markup).includes("Catch-up with Mira and Leo"));
    assert.doesNotMatch(html, /Shared folders pilot/);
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
      // What the page does with sales closed. buy.test.mjs tries it with them open.
      if (name === "billing.js") return res.end(swapped(fs.readFileSync(file, "utf8"), switches(false, false)));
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

  test("a reader loads nothing from another host and stores nothing, and the paid buttons only answer", async () => {
    await visit("/pricing");
    for (const plan of ["pro", "max"]) {
      await press(`[data-buy=${plan}]`);
      assert.ok((await note(plan)).startsWith(NOTHING_CHARGED), `${plan}: by mouse`);
    }
    await visit("/pricing");
    for (const plan of ["pro", "max"]) {
      await page.js(`document.querySelector('[data-buy=${plan}]').focus()`);
      await key("Enter", 13);
      assert.ok((await note(plan)).startsWith(NOTHING_CHARGED), `${plan}: by keyboard`);
    }
    assert.equal(await page.js("location.pathname + location.search"), "/pricing", "the page stays");
    assert.deepEqual(await page.js("[...document.querySelectorAll('.fine a')].map((a) => a.dataset.ctaId)"), NOTE_IDS);
    assert.deepEqual(await stored(), [[], []]);
    assert.deepEqual(foreign(), []);
    assert.ok(!requests.some((url) => /supabase/.test(url)), "no sign-in library");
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

  test("euros for everyone: no switch, and a choice of dollars made before changes nothing", async () => {
    const shown = () =>
      page.js(`({ signs: [...document.querySelectorAll('[data-u]')].map((e) => e.textContent).join(''),
        tax: [...document.querySelectorAll('[data-tax-line]')].map((e) => e.textContent),
        switches: document.querySelectorAll('[data-currency], .cur').length,
        dollars: /\\$|dollar/i.test(document.body.innerText) })`);
    const euro = { signs: "€€€", tax: ["Tax included"], switches: 0, dollars: false };
    await answered("/pricing", { timezone: "Europe/Madrid" });
    assert.deepEqual(await shown(), euro);
    await answered("/pricing", { timezone: "America/New_York" });
    assert.deepEqual(await shown(), euro, "a US time zone");
    await page.js("localStorage.setItem('ownflow_currency', 'usd')");
    await answered("/pricing?currency=usd", { timezone: "America/New_York" });
    assert.deepEqual(await shown(), euro, "?currency=usd and a stored choice");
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

  test("the three prices are on the first screen, and the comparison with its heading fits one screen", async () => {
    await answered("/pricing?still=1", { width: 1440, height: 900 });
    assert.deepEqual(await page.js("[...document.querySelectorAll('.stop .pr')].map((e) => e.getBoundingClientRect().bottom <= innerHeight)"), [true, true, true]);
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      await answered("/pricing?still=1", { width, height });
      const tall = await page.js("document.querySelector('#compare table').getBoundingClientRect().bottom - document.querySelector('#compare h2').getBoundingClientRect().top");
      assert.ok(tall <= height, `${width}x${height}: ${tall}`);
    }
  });

  test("a paid price copies with a space before 'a month'", async () => {
    await answered("/pricing");
    const copied = (plan) =>
      page.js(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.stop.${plan} .pr'));
        getSelection().removeAllRanges(); getSelection().addRange(r); return getSelection().toString() })()`);
    assert.deepEqual([await copied("pro"), await copied("max")], ["€18 a month", "€69 a month"]);
  });

  // "The sound of your dictation" is large white text over the light part of the picture, so it needs 3:1 (WCAG 1.4.3).
  test("with the cloud shown, the line about the sound of dictation keeps 3:1 against the picture", async () => {
    const LINE = ".here .only";
    // where the words are, and the viewport with their letters made invisible
    const behind = async () => {
      assert.equal(await page.js(`getComputedStyle(document.querySelector('${LINE}')).color`), "rgb(255, 255, 255)", "white words");
      const boxes = await page.js(`(() => { const e = document.querySelector('${LINE}'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); document.querySelectorAll('.here *').forEach((c) => (c.style.color = 'transparent'));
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

  const PHONES = [320, 393, 430, 600];
  const at = (width) => ({ width, height: width === 320 ? 568 : 844 });

  test("up to 600 px each plan shows name and price, the mark on the right, the sentence, the card, the button", async () => {
    for (const width of PHONES) {
      await answered("/pricing?still=1", at(width));
      const plans = await page.js(`[...document.querySelectorAll('.stop')].map((stop) => {
        const one = (s) => [...stop.querySelectorAll(s)].find((e) => e.getClientRects().length);
        const box = (s) => one(s).getBoundingClientRect(), words = (s) => { const r = document.createRange(); r.selectNodeContents(one(s));
          return Math.max(...[...r.getClientRects()].map((c) => c.right)) };
        const s = stop.getBoundingClientRect(), nm = box('h2'), pr = box('.pr'), mk = box('.mk'), wh = box('.wh'), card = box('.pp, .dn'), go = box('.go'), fine = box('.fine');
        return { plan: stop.classList[1], left: [nm, pr, wh, card, go, fine].every((b) => Math.abs(b.left - s.left) <= 3),
          mark: [Math.round(mk.width), Math.round(s.right - mk.right), mk.top < pr.bottom && mk.bottom > nm.top],
          clear: words('.pr') <= mk.left, down: [nm.bottom <= pr.top + 1, pr.bottom <= wh.top, wh.bottom <= card.top, card.bottom <= go.top, go.bottom <= fine.top] };
      })`);
      for (const { plan, ...seen } of plans)
        assert.deepEqual(seen, { left: true, mark: [92, 0, true], clear: true, down: [true, true, true, true, true] }, `${width} ${plan}`);
    }
  });

  test("above 600 px the logo and its card stand on top, the logo whole, and the names on one line", async () => {
    for (const width of [768, 1440]) {
      await answered("/pricing?still=1", { width, height: 900 });
      const plans = await page.js(`[...document.querySelectorAll('.stop')].map((stop) => {
        const box = (s) => stop.querySelector(s).getBoundingClientRect();
        return { above: box('.sc').bottom <= box('h2').top + 1, name: Math.round(box('h2').top), mark: box('.mk').bottom <= box('.pp, .dn').top };
      })`);
      assert.deepEqual(plans.map((p) => [p.above, p.mark]), [[true, true], [true, true], [true, true]], String(width));
      assert.equal(new Set(plans.map((p) => p.name)).size, 1, `${width}: ${plans.map((p) => p.name)}`);
    }
  });

  test("up to 600 px the table shows all three plans, with no sideways scroll and no word spilling over", async () => {
    for (const width of PHONES) {
      await answered("/pricing", at(width));
      const fit = await page.js(`(() => { const box = document.querySelector('#compare'), cells = [...box.querySelectorAll('th, td')];
        const rects = (cell) => { const out = [], walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          for (let n; (n = walk.nextNode()); ) { if (n.parentElement.closest('.vh')) continue; const r = document.createRange(); r.selectNodeContents(n); out.push(...r.getClientRects()) } return out };
        const spill = cells.filter((cell) => { const c = cell.getBoundingClientRect(); return rects(cell).some((w) => w.right > c.right + 0.5 || w.left < c.left - 0.5) }).map((cell) => cell.textContent);
        return { across: document.documentElement.scrollWidth - innerWidth, outside: [...box.querySelectorAll('thead th')].filter((th) => th.getBoundingClientRect().right > innerWidth + 0.5).length, spill };
      })()`);
      assert.deepEqual(fit, { across: 0, outside: 0, spill: [] }, String(width));
    }
  });

  test("on phones no word is cut off: each stays inside the screen and every box that clips", async () => {
    for (const width of [320, 393, 430]) {
      await answered("/pricing?still=1", at(width));
      await press("[data-w=cloud]");
      await page.wait(700);
      const cut = await page.js(`(() => { const out = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node; (node = walk.nextNode()); ) {
          const el = node.parentElement;
          if (!node.nodeValue.trim() || el.closest('script, style, .skip, .vh, [data-analytics-banner]') || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
          const range = document.createRange(); range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (!r.width) continue;
            let edge = r.right > innerWidth + 1 || r.left < -1;
            for (let a = el; a && a !== document.documentElement && !edge; a = a.parentElement) {
              if (getComputedStyle(a).overflowX === 'visible') continue;
              const c = a.getBoundingClientRect();
              edge = r.right > c.right + 1 || r.left < c.left - 1;
            }
            if (edge) { out.push(node.nodeValue.trim().slice(0, 40)); break; }
          }
        }
        return out; })()`);
      assert.deepEqual(cut, [], String(width));
      assert.equal(await page.js("document.documentElement.scrollWidth - innerWidth"), 0, `${width} across`);
    }
  });

  // Where the night turns to rose, Pro's last line is still white on the purple and Max already begins in ink on the
  // rose; the privacy card's big words stand on the same light. All of them have to be checked against the picture.
  // On a computer the card's words run further across its light, so the card is checked there too, in both its states.
  test("the words on the rose light keep 4.5:1: the privacy card, and on phones Pro's last line and Max's name and price", async () => {
    const low = [];
    const cases = [
      ...[320, 393, 430, 440].map((width) => ({ ...at(width), selectors: [".pro .fine", ".max h2", ".max .pr", ".here li"] })),
      ...[601, 900, 1180, 1440, 1920].flatMap((width) => ["local", "cloud"].map((where) => ({ width, height: 900, where, selectors: [".here li"] }))),
    ];
    for (const { selectors, where, width, height } of cases) {
      await answered("/pricing?still=1", { width, height });
      if (where === "cloud") {
        await press("[data-w=cloud]");
        await page.wait(700); // the cloud's column has opened
      }
      for (const selector of selectors) {
        // the words' colour, then the screen with no word anywhere in their section: with such tight lines a price's
        // box reaches into the name above it
        const { ink, boxes } = await page.js(`(() => { const all = [...document.querySelectorAll('${selector}')].filter((e) => e.getClientRects().length);
          all[0].scrollIntoView({ block: 'center', behavior: 'instant' });
          const ink = getComputedStyle(all[0]).color, boxes = all.flatMap((e) => { const r = document.createRange(); r.selectNodeContents(e);
            return [...r.getClientRects()].map((b) => [b.left, b.top, b.width, b.height].map(Math.round)).filter((b) => b[2] > 0 && b[3] > 0) });
          const section = all[0].closest('section'); [section, ...section.querySelectorAll('*')].forEach((c) => (c.style.color = 'transparent')); return { ink, boxes } })()`);
        await page.wait(100);
        const { data } = await page.send("Page.captureScreenshot", { format: "png" });
        const ratio = await page.js(`new Promise((done, fail) => { const img = new Image(); img.onerror = () => fail(new Error('no picture')); img.onload = () => { try {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const linear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          const light = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
          const words = light(...${JSON.stringify(ink)}.match(/[\\d.]+/g).map(Number).slice(0, 3));
          let worst = 99;
          for (const box of ${JSON.stringify(boxes)}) { const d = x.getImageData(...box).data;
            for (let i = 0; i < d.length; i += 4) { const behind = light(d[i], d[i + 1], d[i + 2]);
              worst = Math.min(worst, (Math.max(words, behind) + 0.05) / (Math.min(words, behind) + 0.05)) } }
          done(worst) } catch (e) { fail(e) } }; img.src = 'data:image/png;base64,${data}' })`);
        if (!(ratio >= 4.5)) low.push(`${width}${where ? ` ${where}` : ""} ${selector}: ${ratio.toFixed(2)}`);
        await page.js("document.querySelectorAll('section, section *').forEach((c) => c.style.removeProperty('color'))");
      }
    }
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
  const plain = { js: false, buy: ["download", "download"], cloud: true, local: ["The sound of your dictation", "Calls you keep on your Mac"], switches: 0 };

  test("without JavaScript the paid buttons download, and every line about the cloud is shown", async () => {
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
