// The home page: static rules on the committed files, and its behaviour in headless Chrome.
// The page is built by _src/home/build.py; _src/home/tools/check-home-v6.mjs checks how it looks in Chrome and WebKit.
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
const BUILT = ["index.html", "home-v7.css", "home-v7.js"];
// the previous page's files, which stay for pages that visitors have cached and for a quick rollback
const PREVIOUS = ["home.css", "home.js"];
const html = read("index.html");
const css = read("home-v7.css");
const js = read("home-v7.js");
// the recordings, each fetched when somebody presses for it
const TAKES = ["call", "phone_en", ...["en", "es", "fr", "de", "ru"].flatMap((l) => [`${l}_hero`, `${l}_say`])];
const SOURCES = fs
  .readdirSync(path.join(ROOT, "_src/home"))
  .filter((name) => /\.(html|js)$/.test(name))
  .map((name) => `_src/home/${name}`);
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";
const SECTIONS = ["top", "jobs", "agents", "iphone", "price", "close"];
// the addresses of the scenes that stood here before, and the stage (0, 1) and part each leads to on a computer
const PARTS = [["meetings", 0, 0], ["ready", 0, 1], ["done", 0, 2], ["dictation", 1, 0], ["rewrite", 1, 1], ["ask", 1, 2]];
// every link, button and summary of the page, in the order it has in the markup
const CTA_IDS = [
  "skip_link",
  "header_jobs",
  "header_price",
  "header_log_in",
  "header_download",
  "header_phone_log_in",
  "hero_download",
  "hero_sign_up",
  "hero_more",
  "hero_pause",
  "meetings_link",
  "jobs_ready",
  "jobs_done",
  "jobs_dictation",
  "jobs_rewrite",
  "jobs_ask",
  "connect_ai_link",
  "plan_free_download",
  "plan_free_sign_up",
  "plan_compare",
  "faq_sends_alone",
  "faq_recordings",
  "faq_consent",
  "faq_languages",
  "close_download",
  "close_sign_up",
  "close_pause",
  "pricing_link",
  "footer_support",
  "footer_changelog",
  "footer_log_in",
  "footer_privacy",
  "footer_terms",
  "footer_legal",
].map((slot) => `home-${slot}`);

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
    .filter((m) => m[2].replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === label)
    .map((m) => m[1]);
// what a visitor can read, lower case, with runs of spaces folded
const visible = (source) =>
  source
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;| /g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
const clauses = (sentence) => sentence.toLowerCase().split(/[.,;]\s*/).map((c) => c.trim()).filter(Boolean);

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

  test("the pages before this one keep their files, for visitors who still hold them", () => {
    for (const name of [...PREVIOUS, "home-v4.css", "home-v4.js", "home-v5.css", "home-v5.js", "home-v6.css", "home-v6.js"]) assert.ok(fs.statSync(path.join(ROOT, name)).size > 5000, name);
    // build.py no longer writes home.css and home.js; the sources are what they were built from
    assert.equal(read("home.css"), read("_src/home/v3.css"), "home.css is v3.css");
    assert.equal(read("home.js"), read("_src/home/core.js") + read("_src/home/v3.js"), "home.js is core.js and v3.js");
    assert.doesNotMatch(html, /home(-v[456])?\.(css|js)\b/, "the page uses the newest files");
  });

  // GitHub Pages lets a browser keep a file for ten minutes. The script a visitor may still hold binds the "Show me
  // again" button, which the page no longer has, and stops there with every job scene hidden
  test("the page asks for its script under an address the older script never had", () => {
    assert.match(html, /<script src="home-v7\.js" /);
  });

  test("no draft mark, no logo tile, no Google Fonts and no label for what is coming", () => {
    const marks = /Draft, |drawings with scripted|This drawing|landing v3|claude:search|lg-slot|data-logo|fonts\.googleapis|fonts\.gstatic|\{\{|\[\[[a-z]+ /;
    for (const name of BUILT) assert.doesNotMatch(read(name), marks, name);
    assert.doesNotMatch(visible(html), /coming next|coming soon|soon on/);
  });

  test("nothing claims that a call's audio is never kept", () => {
    for (const name of [...SOURCES, "index.html", "home.js"]) assert.doesNotMatch(read(name), /keeps? no audio/i, name);
  });

  test("no form, and no email or password field", () => {
    assert.doesNotMatch(html, /<form|type="email"|type="password"/);
    assert.equal(tags.filter((t) => ["form", "input", "textarea", "select"].includes(t.name)).length, 0);
  });

  test("nothing is loaded from another host, and no data: address is used", () => {
    for (const t of tags) {
      if (t.attrs.src !== undefined) assert.doesNotMatch(t.attrs.src, /^(https?:)?\/\/|^data:/, `<${t.name} src>`);
      if (t.name === "link" && t.attrs.rel !== "canonical") assert.doesNotMatch(t.attrs.href, /^(https?:)?\/\/|^data:/, `<link ${t.attrs.rel}>`);
      const href = t.attrs.href;
      if (t.name === "a" && /^(https?:)?\/\//.test(href)) assert.equal(href, RELEASES, "the only link to another host");
    }
    assert.doesNotMatch(css, /url\(\s*["']?(https?:)?\/\/|url\(\s*["']?data:|@import/);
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
      const [address, anchor] = target.split("#");
      const [short] = address.split("?");
      const file = short === "" ? "" : short === "./" ? "index.html" : path.extname(short) ? short : `${short}.html`;
      if (file) assert.ok(fs.existsSync(path.join(ROOT, file)), `${target}: no such file`);
      else assert.ok(ids.has(anchor), `${target}: no such id`);
    }
    assert.ok(fs.existsSync(path.join(ROOT, "fonts/onest.woff2")));
    assert.match(css, /url\(fonts\/onest\.woff2\)/);
  });

  test("every link from the other pages into this one finds its target", () => {
    const ids = new Set(tags.map((t) => t.attrs.id).filter(Boolean));
    const pages = ["account", "bot", "connect-ai", "download", "dpa", "legal", "meetings", "pricing", "privacy", "support", "terms", "billing/done"];
    let found = 0;
    for (const page of pages) {
      for (const [, anchor] of read(`${page}.html`).matchAll(/href="(?:\.\.?\/)(?:#([\w-]+))?"/g)) {
        found += 1;
        if (anchor) assert.ok(ids.has(anchor), `${page}.html -> /#${anchor}`);
      }
    }
    assert.ok(found >= 22, `${found} links`);
    for (const anchor of ["dictation", "meetings"]) assert.ok(ids.has(anchor), anchor);
  });

  test("six sections, each counted, and nothing else in main", () => {
    const main = html.match(/<main id="main">([\s\S]*)<\/main>/)[1];
    const sections = tags.filter((t) => t.name === "section");
    assert.deepEqual(sections.map((t) => t.attrs.id), SECTIONS);
    for (const t of sections) assert.ok("data-section-view" in t.attrs, t.attrs.id);
    assert.equal(main.replace(/<section\b[\s\S]*?<\/section>/g, "").trim(), "", "main holds only sections");
    assert.match(html, /<body>\s*<a class="skip" href="#main"/, "the skip link comes first");
    assert.deepEqual(tags.filter((t) => t.name === "nav").map((t) => t.attrs["aria-label"]), ["Main", "Footer"]);
  });

  test("every link, button and summary keeps its home-<slot> id, none twice; the buttons that only try the page have none", () => {
    // the buttons inside <template> are pictures of cards for a page without JavaScript: inert, and in a shadow root
    const shown = html.replace(/<template\b[\s\S]*?<\/template>/g, "");
    const controls = [...shown.matchAll(/<(a|button|summary)\b((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g)].map((m) => m[2]);
    const tried = controls.filter((attrs) => /\sdata-try\b/.test(attrs));
    assert.equal(tried.length, 9, "the language button, Hear it, a phone's line, its link to the story and its drawn pill, the three bars of the phone's story and the iPhone's sound switch");
    for (const attrs of tried) assert.doesNotMatch(attrs, /data-cta-id/, attrs);
    assert.deepEqual(controls.filter((attrs) => !/\sdata-try\b/.test(attrs)).map((attrs) => attrs.match(/data-cta-id="([^"]*)"/)?.[1]), CTA_IDS);
    for (const [, template] of html.matchAll(/<template\b[^>]*>([\s\S]*?)<\/template>/g)) assert.match(template, /<div class="st" inert>/);
  });

  test("each recording is a file of its own, and the page as it loads names no sound", () => {
    for (const take of TAKES) assert.ok(fs.statSync(path.join(ROOT, `assets/home/voice/${take}.m4a`)).size > 10000, take);
    assert.deepEqual(fs.readdirSync(path.join(ROOT, "assets/home/voice")).sort(), TAKES.map((t) => `${t}.m4a`).sort());
    assert.doesNotMatch(html, /<audio|\.m4a|rel="preload"[^>]*as="audio"/);
    assert.match(js, /au\.src='assets\/home\/voice\/'\+k\+'\.m4a'/);
    assert.equal(js.match(/new Audio\(/g).length, 1, "one sound object for the whole page, made on the first press");
  });

  // The script carries each take packed: the loudness as one digit per 0.05 s and the words as a string with the gaps.
  // Unpacked with the script's own code, they are what voice.json and call.json hold
  test("the packed words, times and loudness are the ones in voice.json", () => {
    const packed = js.match(/const V=\(\(\)=>\{const D=(\{[\s\S]*?\}),N=\[[^\]]*\];(for\(const k in D\)\{[\s\S]*?\})let au=null/);
    assert.ok(packed, "the script unpacks its takes");
    const unpacked = new Function(`const D=${packed[1]};${packed[2]};return D`)();
    const hundredths = (x) => Math.round(x * 100);
    for (const [name, take] of Object.entries(JSON.parse(read("_src/home/voice.json")))) {
      const got = unpacked[name];
      assert.equal(got.len, take.len, name);
      assert.ok(take.lv.every((n) => Number.isInteger(n) && n >= 0 && n <= 9), `${name}: one digit for each loudness`);
      assert.equal(got.lv, take.lv.join(""), name);
      assert.deepEqual(
        got.w.map(([word, a, b, um]) => [word, hundredths(a), hundredths(b), Boolean(um)]),
        take.w.map(([word, a, b, um]) => [word, hundredths(a), hundredths(b), Boolean(um)]),
        name
      );
    }
  });

  // A phone's hero shows its line before the script runs: the loop's last words on the left of the pill, the first two
  // of the sentence among them
  test("the still line of a phone's hero is made of the English take's own words", () => {
    const words = JSON.parse(read("_src/home/voice.json")).en_hero.w.map(([word]) => word);
    const still = html.match(/<textPath href="#p-still"[^>]*>([^<]*)<\/textPath>/)[1];
    assert.equal(still, `${words.slice(-3).join(" ")}\u2003${words.slice(0, 2).join(" ")}`);
  });

  test("the six funnel ids keep the order and the targets of the earlier pages", () => {
    const funnel = [
      ["home-header_download", "download"],
      ["home-hero_download", "download"],
      ["home-meetings_link", "#meetings"],
      ["home-connect_ai_link", "connect-ai"],
      ["home-close_download", "download"],
      ["home-pricing_link", "pricing"],
    ];
    const names = funnel.map(([id]) => id);
    assert.deepEqual(
      tags.filter((t) => names.includes(t.attrs["data-cta-id"])).map((t) => [t.attrs["data-cta-id"], t.attrs.href]),
      funnel
    );
  });

  test("the ways in and out: download, sign-up, Log in, Pricing, Pro, your AI, legal", () => {
    assert.deepEqual(linksSaying("Download"), ["download"]);
    assert.deepEqual(linksSaying("Download for Mac"), ["download", "download", "download"]);
    assert.deepEqual(linksSaying("Log in"), ["account", "account", "account"]);
    assert.deepEqual(linksSaying("Compare plans"), ["pricing"]);
    // the phone's three buttons open "Create an account"; the page itself collects nothing
    assert.deepEqual(linksSaying("Sign up free"), ["account#sign-up", "account#sign-up", "account#sign-up"]);
    for (const [label, target] of [
      ["Changelog", RELEASES],
      ["Pricing", "pricing"],
      ["Support", "support"],
      ["Privacy", "privacy"],
      ["Terms", "terms"],
      ["Legal notice", "legal"],
      ["Connect your AI", "connect-ai"],
    ])
      assert.deepEqual(linksSaying(label), [target], `${label} -> ${target}`);
    assert.deepEqual(linksSaying("Blog"), []);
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
    assert.equal(title, "Ownflow. Just say the word");
    const description = meta("name", "description");
    assert.equal(description, "One app that types for you, takes notes on your calls and gets the next steps done.");
    assert.equal(tags.find((t) => t.name === "link" && t.attrs.rel === "canonical").attrs.href, SITE);
    for (const value of [meta("property", "og:title"), meta("name", "twitter:title")]) assert.equal(value, title);
    for (const value of [meta("property", "og:description"), meta("name", "twitter:description")]) assert.equal(value, description);
    assert.equal(meta("property", "og:image"), `${SITE}og-word.png`);
    assert.equal(meta("name", "twitter:image"), `${SITE}og-word.png`);
    // the share picture is a file of its own, 1200 x 630
    const png = fs.readFileSync(path.join(ROOT, "og-word.png"));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.equal(meta("property", "og:url"), SITE);
    assert.equal(meta("property", "og:image:width"), "1200");
    assert.equal(meta("property", "og:image:height"), "630");
    assert.equal(meta("property", "og:image:alt"), "Ownflow. Just say the word");
    assert.equal(meta("name", "twitter:card"), "summary_large_image");
    // every sentence of the description is also on the page
    for (const clause of clauses(description)) assert.ok(visible(html).includes(clause), `"${clause}" is not on the page`);
  });

  test("the headings are the approved ones", () => {
    const headings = [...html.matchAll(/<(h[12])\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2].replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, ""));
    assert.deepEqual(headings, [
      "Just say the word",
      "One sentence, start to finish.",
      "Say it, fix it, ask it.",
      "One call, start to finish.",
      "We can’t read your mind yet.",
      "And in your pocket.",
      "Say it once. Choose how far it goes.",
      "Say something.",
    ]);
  });

  // Night turns into rose and paper, and no moon, crescent or glowing disc is left: the pill is the picture, the agents
  // stand around the app icon and the plans carry the filling logo.
  test("the skies have no orange or yellow, and no disc or glow is left", () => {
    const hsl = (hex) => {
      const [r, g, b] = [0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
      const h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
      return { h, s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l };
    };
    const skies = [...css.matchAll(/([^{}]*\.(?:hero|jobs|mind|desk|sun)(?![\w-])[^{}]*)\{[^{}]*?background:([^;{}]*)/g)];
    assert.ok(skies.length >= 6, `${skies.length} rules with a background`);
    const warm = skies.flatMap(([, selector, background]) =>
      [...background.matchAll(/#([0-9a-f]{6})(?:[0-9a-f]{2})?\b/gi)]
        .filter((m) => { const c = hsl(m[1]); return c.h >= 10 && c.h <= 65 && c.s > 0.5 && c.l < 0.9; })
        .map((m) => `${selector.trim()}: #${m[1]}`));
    assert.deepEqual(warm, []);
    assert.doesNotMatch(css, /\.sun:after|\.pls \.lv[^{}]*\{[^}]*box-shadow|\.l[012][^{}]*\{[^}]*box-shadow/);
  });

  test("the call is Catch-up with Mira and Leo where it is named, and Shared folders as an email's subject", () => {
    for (const name of [...BUILT, "_src/home/stages.js", "_src/home/story.js"]) assert.doesNotMatch(read(name), /Shared folders pilot|Launch check-in/, name);
    assert.ok(js.includes("Catch-up with Mira and Leo"));
    assert.deepEqual([...new Set([...js.matchAll(/<dt>Subject:<\/dt><dd>([^<]*)<\/dd>/g)].map((m) => m[1]))], ["Shared folders"]);
  });

  test("the words over the two stages, under the phone's story and for sending are the drawn ones", () => {
    const titles = (from, to) => [...html.slice(html.indexOf(from), html.indexOf(to)).matchAll(/<b>([^<]*)<\/b><span>([^<]*)<\/span>/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(titles('id="mac1"', 'id="story"'), [
      "You talk. On a call, Ownflow writes down who said what. Nobody new joins.",
      "Biscuit gets it ready. Your assistant. Give it any name.",
      "You decide. Nothing leaves before your click.",
      "Say it. Hold two keys and talk. The words land in the app you have open.",
      "Fix it. Select any text and choose how it should sound.",
      "Ask it. Lost the thread? Ask, and stay in the conversation.",
    ]);
    assert.deepEqual(titles('id="story"', 'class="stg"'), [
      "You talk. Your iPhone writes down who said what.",
      "Biscuit gets it ready. Your assistant. Give it any name.",
      "You decide. Nothing leaves before your tap.",
    ]);
    const page = visible(html);
    assert.ok(page.includes("fix it. select any text and choose how it should sound."));
    assert.ok(page.includes("no. it prepares the email. you look at it and press send."));
  });

  test("the hero has one pill: the language in its own name, a list of five, and Hear it", () => {
    const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('<section class="jobs"'));
    assert.equal(hero.match(/class="pill"/g).length, 1);
    assert.match(hero, /<button type="button" class="lb" data-try aria-haspopup="listbox" aria-expanded="false" aria-label="Language of the voice: English"><b lang="en">English<\/b>/);
    assert.deepEqual([...hero.matchAll(/<li role="option" tabindex="-1" data-l="(\w+)" lang="\1" aria-selected="(\w+)">([^<]*)</g)].map((m) => [m[1], m[2], m[3]]),
      [["en", "true", "English"], ["es", "false", "Español"], ["fr", "false", "Français"], ["de", "false", "Deutsch"], ["ru", "false", "Русский"]]);
    assert.match(hero, /<button type="button" class="hb" id="hb" data-try>[\s\S]*?<span>Hear it<\/span><\/button>/);
    assert.match(hero, /<a class="more" href="#jobs" data-cta-id="home-hero_more">See what it does/);
    // a phone's drawn pill, shown without the script, and the line with its two sentences
    assert.equal(hero.match(/class="still-pill"/g).length, 1);
    assert.match(hero, /<a class="still-pill" href="#story" data-try aria-label="See the demo">/);
    assert.match(hero, /<span id="fail" hidden>Audio unavailable\. <\/span><a href="#story" id="see" data-try hidden>See the demo<\/a>/);
    assert.doesNotMatch(hero, /class="snd"|role="group" aria-label="Hear it in"/);
  });

  test("the tile between the app icons shows the exact mark with an empty hole", () => {
    const icon = read("assets/home/app-icon.svg");
    assert.match(icon, /fill-rule="evenodd"/);
    assert.doesNotMatch(icon, /<circle|#e3653c/i);
  });

  test("the voice is said to be computer-made and the microphone off, and Say it holds two keys", () => {
    assert.ok(html.includes('<p class="fine2">Computer-made voice. Your microphone stays off.</p>'));
    assert.ok(html.includes("<span>Hold two keys and talk. The words land in the app you have open.</span>"));
    assert.doesNotMatch(html, /Hold a key and talk/);
  });

  test("under the button, in Free and on recordings: what is free, and where the audio goes", () => {
    const free = "Writes down what you say. Dictation and calls, on your Mac and iPhone, without an account.";
    assert.ok(html.includes('<p class="fine">Dictation and calls are free on Mac and iPhone.<span class="mac"> No account.</span></p>'), "under the button");
    assert.ok(html.includes(`<h3>Free</h3><p>${free}</p>`), "Free");
    const [app] = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    // the structured data is about the Mac app, and names no iPhone
    assert.equal(app.offers[0].description, free.replace(" and iPhone", ""), "the structured data gives Free's line");
    const answer = html.match(/data-cta-id="home-faq_recordings">[\s\S]*?<\/summary><p>([^<]*)<\/p>/)[1];
    assert.equal(answer, "With a local model, nobody but you. If you choose the cloud for a call, the audio goes to our speech service to be written down.");
  });

  test("three plans, with the amounts in euros", () => {
    const plans = [...html.matchAll(/<h3>(\w+)<\/h3><p>[^<]*<\/p><\/div><b>€(\d+)(<small>a month<\/small>)?<\/b>/g)].map((m) => [m[1], m[2], !!m[3]]);
    assert.deepEqual(plans, [["Free", "0", false], ["Pro", "18", true], ["Max", "69", true]]);
  });

  test("structured data offers the three plans, and promises nothing the page does not say", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b["@type"]), ["SoftwareApplication", "Organization"]);
    const [app] = blocks;
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Free", "0", "EUR"], ["Pro", "18", "EUR"], ["Max", "69", "EUR"]]);
    assert.equal(app.image, `${SITE}og-word.png`, "the structured data names the same share picture as the page's tags");
    assert.match(app.downloadUrl, /\/releases\/latest\/download\/Ownflow-arm64\.dmg$/);
    assert.doesNotMatch(JSON.stringify(blocks), /Business"|trial|coming soon|\b30\b|iOS|iPhone/);
    // Max's two accepted texts differ in their first words: the structured data says "All of Pro", the price list
    // "Everything in Pro", and both say the same about the hours.
    const page = visible(html) + " all of pro";
    for (const text of [app.description, ...app.offers.map((o) => o.description)])
      for (const clause of clauses(text)) assert.ok(page.includes(clause), `structured data says "${clause}", the page does not`);
  });

  test("llms.txt and llms-full.txt say what the page says about the home page", () => {
    // the text copies still give the line about dictation on the Mac alone, which the page's line about dictation and calls covers
    const narrower = visible(html).includes("dictation and calls are free on mac and iphone") ? " dictation is free on your mac" : "";
    const page = visible(html) + narrower;
    const bullet = read("llms.txt").match(/^- \[Home\]\(https:\/\/ownflow\.ai\/\): (.*)$/m)[1];
    for (const clause of clauses(bullet)) assert.ok(page.includes(clause), `llms.txt: "${clause}" is not on the page`);
    const full = read("llms-full.txt");
    const [, heading, intro] = full.match(/Source: https:\/\/ownflow\.ai\/\n\n# (.+)\n\n(.+)\n/);
    assert.equal(heading, "Just say the word");
    // the last sentence of the intro is the system requirement, which the download page states
    const sentences = intro.replace(/ Mac with Apple silicon, macOS 14\.4 or later\.$/, "");
    for (const clause of clauses(sentences)) assert.ok(page.includes(clause), `llms-full.txt: "${clause}" is not on the page`);
  });

  test("download, meetings and connect-ai do not call the iPhone coming soon", () => {
    for (const page of ["download.html", "meetings.html", "connect-ai.html"]) {
      assert.doesNotMatch(read(page), /iPhone is coming soon/, page);
    }
  });

  test("the sitemap carries the date of this page", () => {
    assert.match(read("sitemap.xml"), /<loc>https:\/\/ownflow\.ai\/<\/loc>\s*<lastmod>2026-12-29<\/lastmod>/);
  });

  // a WebP file is a list of chunks: these hold the picture and nothing about it, no profile, camera or place
  test("the photographs and the story's pictures carry no metadata", () => {
    const pictures = fs.readdirSync(path.join(ROOT, "assets/home")).filter((n) => /^(photo|story)-.*\.webp$/.test(n));
    assert.equal(pictures.length, 7);
    for (const name of pictures) {
      const b = fs.readFileSync(path.join(ROOT, "assets/home", name)), chunks = [];
      for (let i = 12; i + 8 <= b.length; i += 8 + b.readUInt32LE(i + 4) + (b.readUInt32LE(i + 4) & 1)) chunks.push(b.toString("latin1", i, i + 4));
      assert.deepEqual(chunks, ["VP8 "], name);
    }
  });

  test("the three files weigh 70,000 bytes or less, gzipped", () => {
    const bytes = BUILT.reduce((sum, name) => sum + gzipSync(fs.readFileSync(path.join(ROOT, name)), { level: 9 }).length, 0);
    assert.ok(bytes <= 70000, `${bytes} bytes`);
  });
});

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".m4a": "audio/mp4" };

describe("the home page in a browser", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let server;
  let base;
  let chrome;
  let page;
  const requests = [];

  before(async () => {
    server = http.createServer((req, res) => {
      let name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
      // As GitHub Pages does, /pricing serves pricing.html.
      if (!path.extname(name) && fs.existsSync(path.join(ROOT, `${name}.html`))) name += ".html";
      const file = path.join(ROOT, path.normalize(`/${name}`));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-home-chrome-", ["--mute-audio"]);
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

  const clear = async () => {
    await page.open(`${base}/`);
    await page.js("localStorage.clear(); sessionStorage.clear()");
    await page.open("about:blank"); // so that the next address is a new page, also when it differs only by its #anchor
  };
  // A visitor who already answered the banner, so that nothing sits over the page.
  const answered = async (url = "/", { width = 1440, height = 900 } = {}) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await clear();
    await page.open(`${base}/`);
    await page.js(`document.querySelector('[data-analytics-choice=denied]').click()`);
    await page.open("about:blank");
    await page.open(`${base}${url}`);
  };
  const reducedMotion = (on) =>
    page.send("Emulation.setEmulatedMedia", { features: on ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] });
  // the two stories: a stage's clock and the part its titles mark, the phone's part, and a jump to each
  const toStage = (n) => page.js(`document.querySelector('#mac${n + 1} .mst').scrollIntoView({ block: 'center', behavior: 'instant' })`);
  const toStory = () => page.js("document.querySelector('.stg').scrollIntoView({ block: 'center', behavior: 'instant' })");
  const clockOf = (n) => page.js(`window.__stages[${n}].t`);
  const partOf = (n) => page.js(`[...document.querySelectorAll('#mac${n + 1} ol a')].findIndex((a) => a.getAttribute('aria-current') === 'step')`);
  const phonePart = () => page.js("[...document.querySelectorAll('.tell li')].findIndex((l) => l.classList.contains('on'))");
  // inside the shadow root of a stage, or of the phone's story
  const inStage = (n, expression) => page.js(`(() => { const r = document.querySelector('#mac${n + 1} .mst > div').shadowRoot; return ${expression} })()`);
  const inStory = (expression) => page.js(`(() => { const r = document.querySelector('.stg > div').shadowRoot; return ${expression} })()`);
  // the document's animations and those inside the shadow roots
  const running = () => page.js(`[document, ...[...document.querySelectorAll('.mst > div, .stg > div, #phone > div')].map((e) => e.shadowRoot).filter(Boolean)]
    .flatMap((r) => r.getAnimations()).filter((a) => a.playState === 'running').length`);
  const phone = () =>
    page.js(`(() => { const r = document.querySelector('#phone > div')?.shadowRoot; return { state: document.querySelector('#pnow').dataset.k || '',
      sent: r ? r.querySelectorAll('.bub.me').length : 0, typed: r ? [...r.querySelectorAll('.ed .s, .ed .t')].map((e) => e.textContent).join('') : '' } })()`);
  const sounds = () => requests.filter((url) => url.endsWith(".m4a"));
  // A real press of the left button at the element's centre, the way a visitor clicks, not el.click().
  const press = async (selector) => {
    const at = await page.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
    await page.wait(100);
    const after = await page.js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
    const spot = { ...at, ...after, button: "left", clickCount: 1 };
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...spot });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...spot });
  };

  // the same press without the scroll: a scroll closes the language list, as it should
  const tap = async (selector) => {
    const spot = await page.js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...spot, button: "left", clickCount: 1 });
  };
  // picks a language in the hero's list, as a visitor at the top of the page does
  const choose = async (l) => {
    await tap(".hero .lb");
    await tap(`.hero .lm [data-l=${l}]`);
  };

  test("the banner asks, nothing loads before an answer, and the footer can reopen it", async () => {
    const foreign = () => requests.filter((url) => !url.startsWith(`${base}/`) && !url.startsWith("data:"));
    await page.send("Emulation.clearDeviceMetricsOverride");
    await clear();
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
  test("a first visit: the banner waits until the two stories are above the screen, and covers nothing in them", async () => {
    const BANNER = "document.querySelector('[data-analytics-banner]')";
    const state = () =>
      page.js(`(() => { const b = ${BANNER}, s = getComputedStyle(b);
        return { opacity: s.opacity, tree: s.visibility === "visible" && s.display !== "none" && b.closest("[aria-hidden]") === null,
          afterSkip: b.previousElementSibling?.classList.contains("skip") === true, stored: Object.keys(localStorage).length } })()`);
    const shows = () => page.until(`${BANNER} && getComputedStyle(${BANNER}).opacity === '1'`);
    const hidden = () => page.until(`${BANNER} && getComputedStyle(${BANNER}).opacity === '0'`);
    const to = (id) => page.js(`window.scrollTo({ top: document.getElementById('${id}').getBoundingClientRect().top + scrollY, behavior: 'instant' })`);
    const top = () => page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    const openFresh = async (address) => {
      await clear();
      await page.open(`${base}/${address}`);
      assert.ok(await page.until(BANNER), `${address}: banner`);
    };
    try {
      for (const [width, height] of [[1440, 900], [1280, 700], [768, 1024], [390, 664]]) {
        const size = `${width}x${height}`;
        await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
        await openFresh("");
        await page.wait(500);
        const at = await state();
        assert.equal(at.opacity, "0", `${size}: the hero is uncovered`);
        assert.equal(at.stored, 0, "nothing is stored while it waits");
        // a screen reader finds it: in the tree, before main, right after the skip link
        assert.ok(at.tree && at.afterSkip, `${size}: in the accessibility tree`);
        // on a phone the keyboard stands between the story and the question, and stays clear too
        const phone = width <= 600, narrow = width <= 1000;
        const parts = width > 1000 ? ["#mac1 .mst", "#mac2 .mst"] : [".stg", ".also", ...(phone ? ["#phone", "#iphone .steps"] : [])];
        for (const part of parts) {
          await page.js(`document.querySelector('${part}').scrollIntoView({ block: 'center', behavior: 'instant' })`);
          await page.wait(100);
          assert.equal((await state()).opacity, "0", `${size}: ${part} is uncovered`);
        }
        await to("agents");
        assert.ok(await shows(), `${size}: it asks once the jobs are above the screen`);
        assert.equal((await state()).stored, 0, "and nothing is stored until an answer");
        // someone who scrolls back up into the jobs or the hero is not covered either
        await page.js(`document.querySelector('${parts[0]}').scrollIntoView({ block: 'center', behavior: 'instant' })`);
        assert.ok(await hidden(), `${size}: it steps aside for the jobs`);
        await top();
        await page.wait(100);
        assert.equal((await state()).opacity, "0", `${size}: and for the hero`);
        // past a phone the iPhone's section is asked over. #dictation leads into it where the phone's story is drawn
        const over = phone ? [] : ["#iphone", ...(narrow ? ["#dictation"] : [])];
        for (const hash of ["#agents", "#price", "#close", ...over]) {
          await openFresh(hash);
          assert.ok(await shows(), `${size}: asked at once at ${hash}`);
        }
        for (const hash of ["#jobs", ...PARTS.map(([job]) => `#${job}`).filter((h) => !over.includes(h)), ...(phone ? ["#iphone"] : [])]) {
          await openFresh(hash);
          await page.wait(500);
          assert.equal((await state()).opacity, "0", `${size}: waits at ${hash}`);
        }
      }
    } finally {
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
    // Tab: real key presses go to the skip link, then into the banner, which shows when it has focus and which has both buttons
    await openFresh("");
    assert.equal((await state()).opacity, "0");
    const tab = async () => {
      const key = { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 };
      await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
    };
    await tab();
    assert.equal(await page.js("document.activeElement.classList.contains('skip')"), true, "the first Tab stop is the skip link");
    await tab();
    assert.equal(await page.js("document.activeElement.closest('[data-analytics-banner]') !== null"), true, "the second Tab stop is in the banner");
    assert.equal((await state()).opacity, "1", "focus inside shows it");
    const reached = new Set();
    for (let i = 0; i < 6; i++) {
      reached.add(await page.js("document.activeElement.getAttribute('data-analytics-choice') || ''"));
      await tab();
    }
    assert.ok(reached.has("granted") && reached.has("denied"), `both buttons take Tab (${[...reached].join(", ")})`);
    // the footer's Analytics button shows a waiting banner for good: the visitor asked for it
    await openFresh("");
    await page.js("document.querySelector('.analytics-footer-button').click()");
    assert.equal((await state()).opacity, "1");
    assert.equal(await page.js("document.activeElement.closest('[data-analytics-banner]') !== null"), true);
    await page.js("document.activeElement.blur()");
    await top();
    await page.wait(100);
    assert.equal((await state()).opacity, "1", "asked for, it stays");
    // other pages ask at once
    await openFresh("download.html");
    assert.equal((await state()).opacity, "1");
    await page.js("localStorage.clear(); sessionStorage.clear()");
  });

  test("on a phone a first visit is asked only once the keyboard section has passed above the screen", async () => {
    const BANNER = "document.querySelector('[data-analytics-banner]')";
    const opacity = () => page.js(`getComputedStyle(${BANNER}).opacity`);
    const becomes = (value) => page.until(`getComputedStyle(${BANNER}).opacity === '${value}'`, 3000);
    const openFresh = async (address) => {
      await clear();
      await page.open(`${base}/${address}`);
      assert.ok(await page.until(BANNER), `${address}: banner`);
      await page.wait(500);
    };
    const at = async (y) => {
      await page.js(`window.scrollTo({ top: ${y}, behavior: 'instant' })`);
      await page.wait(150);
    };
    // puts the section's bottom edge that far under the window's top; measured there and then, as the demo's words move it
    const bottomAt = async (px) => {
      await page.js(`window.scrollBy({ top: document.querySelector('#iphone').getBoundingClientRect().bottom - (${px}), behavior: 'instant' })`);
      await page.wait(150);
    };
    try {
      for (const [width, height] of [[320, 568], [390, 699], [600, 900]]) {
        const size = `${width}x${height}`;
        await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
        await openFresh("");
        const [top, bottom] = await page.js("(() => { const r = document.querySelector('#iphone').getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY] })()");
        for (let y = top - height; y < bottom - 2; y += height / 3) {
          await at(Math.round(y));
          assert.equal(await opacity(), "0", `${size}: the keyboard section is clear at ${Math.round(y)}`);
        }
        await bottomAt(3);
        assert.equal(await opacity(), "0", `${size}: and while its last pixels show`);
        await bottomAt(0);
        assert.ok(await becomes("1"), `${size}: it asks once the section is above the screen`);
        assert.equal(await page.js("Object.keys(localStorage).length"), 0, "and nothing is stored until an answer");
        await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
        assert.ok(await becomes("0"), `${size}: it steps aside for the keyboard`);
        for (const hash of ["#iphone", "#dictation"]) {
          await openFresh(hash);
          assert.ok(await page.js("Math.abs(document.querySelector('#iphone').getBoundingClientRect().top) < 80"), `${size}: ${hash} opens at the section`);
          assert.equal(await opacity(), "0", `${size}: ${hash} leaves it clear`);
        }
      }
    } finally {
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
    assert.deepEqual(page.problems, []);
  });

  test("each title over a stage goes to its part, by mouse and by keyboard, and the phone's bars do", async () => {
    await answered("/");
    for (const [job, n, i] of PARTS) {
      await press(`#mac${n + 1} ol a[href="#${job}"]`);
      assert.ok(await page.until(`[...document.querySelectorAll('#mac${n + 1} ol a')][${i}].getAttribute('aria-current') === 'step'`, 6000), `${job}: by mouse`);
    }
    await answered("/");
    for (const [job, n, i] of [...PARTS].reverse()) {
      await page.js(`document.querySelector('#mac${n + 1} ol a[href="#${job}"]').focus()`);
      await hit("Enter");
      assert.ok(await page.until(`[...document.querySelectorAll('#mac${n + 1} ol a')][${i}].getAttribute('aria-current') === 'step'`, 6000), `${job}: by keyboard`);
    }
    await answered("/", { width: 390, height: 844 });
    for (const i of [2, 0, 1]) {
      await press(`.tell button:nth-child(${i + 1})`);
      assert.ok(await page.until(`[...document.querySelectorAll('.tell li')][${i}].classList.contains('on')`, 6000), `phone bar ${i}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("the addresses of the scenes before lead to their part, on a computer and on a phone", async () => {
    const near = (id) => `(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return r.top > -90 && r.top < innerHeight * 0.5 })()`;
    for (const [job, n, i] of PARTS) {
      await answered(`/#${job}`);
      assert.ok(await page.until(near(job), 8000), `#${job}: on the screen`);
      assert.ok(await page.js(`document.getElementById('${job}').closest('#mac${n + 1}') !== null`), `#${job}: at its stage`);
      assert.equal(await partOf(n), i, `#${job}: its part`);
    }
    for (const [job, where, i] of [["meetings", "#story", 0], ["ready", "#story", 1], ["done", "#story", 2], ["rewrite", ".also"], ["ask", ".also"], ["dictation", "#iphone"]]) {
      await answered(`/#${job}`, { width: 390, height: 844 });
      assert.ok(await page.until(near(job), 8000), `390 #${job}: on the screen`);
      assert.ok(await page.js(`document.getElementById('${job}').closest('${where}') !== null`), `390 #${job}: at ${where}`);
      if (i !== undefined) assert.equal(await phonePart(), i, `390 #${job}: its part`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("Pause stops all motion: the hero, the close, both stages and the phone come to rest", async () => {
    await answered("/");
    const clock = () => page.js("Math.round(clock * 100)");
    await page.wait(400);
    const first = await clock();
    assert.notEqual(await page.until(`Math.round(clock * 100) !== ${first}`, 3000), false, "the hero moves");
    await toStage(0);
    assert.ok(await page.until("window.__stages[0].t > 1", 8000), "stage 1 plays");
    await page.js("document.querySelector('#hold').click()");
    assert.equal(await page.js("document.documentElement.classList.contains('hold')"), true);
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('button.hold')].map((b) => b.getAttribute('aria-label'))"),
      ["Play the animation", "Play the animation"],
      "both buttons stop both"
    );
    const stopped = await clock();
    await page.wait(1300);
    assert.equal(await clock(), stopped, "the hero stands still");
    for (const n of [0, 1]) {
      await toStage(n);
      await page.wait(900);
      assert.equal(await clockOf(n), await page.js(`window.__stages[${n}].END`), `stage ${n + 1}: its last picture`);
    }
    assert.equal(await running(), 0, "nothing runs");
    // a title still switches, to a still picture
    await press('#mac1 ol a[href="#meetings"]');
    await page.wait(1200);
    assert.deepEqual([await partOf(0), await running()], [0, 0]);
    const held = await clockOf(0);
    await page.wait(1000);
    assert.equal(await clockOf(0), held, "and stays");
    await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
    await page.wait(800);
    assert.deepEqual(await phone(), { state: "turn", sent: 1, typed: "" }, "the phone shows the message as sent");
    // the close's button starts them again, and both say so
    await press(".end .stop");
    assert.equal(await page.js("document.documentElement.classList.contains('hold')"), false);
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('button.hold')].map((b) => b.getAttribute('aria-label'))"),
      ["Pause the animation", "Pause the animation"]
    );
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("reduced motion switched on while the page is open takes both stages to their last pictures, and off plays them again", async () => {
    await answered("/");
    await toStage(0);
    assert.ok(await page.until("window.__stages[0].t > 1", 8000), "stage 1 plays");
    try {
      await reducedMotion(true);
      for (const n of [0, 1]) assert.ok(await page.until(`window.__stages[${n}].t === window.__stages[${n}].END`, 3000), `stage ${n + 1}: its last picture`);
      await reducedMotion(false);
      assert.ok(await page.until("window.__stages[0].t > 0.5 && window.__stages[0].t < 5", 8000), "and stage 1 starts over");
    } finally {
      await reducedMotion(false);
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
    assert.deepEqual(page.problems, []);
  });

  test("Pause while the phone is showing itself takes it to the sent message", async () => {
    await answered("/");
    await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
    assert.ok(await page.until("document.querySelector('#pnow').dataset.k === 'demo'", 5000), "showing");
    await page.wait(1200);
    await page.js("document.querySelector('.end .stop').click()");
    assert.deepEqual(await phone(), { state: "turn", sent: 1, typed: "" });
    await page.wait(4500);
    assert.deepEqual(await phone(), { state: "turn", sent: 1, typed: "" }, "no timer moves it");
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // The pages behind the ways out sign visitors in and take payments through other hosts; the tests reach none of them.
  const offline = async (walk) => {
    await page.send("Network.setBlockedURLs", { urls: ["*cdn.jsdelivr.net*", "*supabase.co*", "*stripe.com*"] });
    try {
      await walk();
    } finally {
      await page.send("Network.setBlockedURLs", { urls: [] });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  };
  const arrive = async (go) => {
    const loaded = page.next("Page.loadEventFired");
    await go();
    await loaded;
    await page.wait(200);
    return page.js("({ path: location.pathname, hash: location.hash, heading: document.querySelector('h1, h2')?.textContent.trim() || '' })");
  };

  test("every way out of the page opens its page", async () => {
    const ways = [
      ["header_download", "/download"],
      ["hero_download", "/download"],
      ["plan_free_download", "/download"],
      ["close_download", "/download"],
      ["header_log_in", "/account"],
      ["footer_log_in", "/account"],
      ["plan_compare", "/pricing"],
      ["pricing_link", "/pricing"],
      ["connect_ai_link", "/connect-ai"],
      ["footer_support", "/support"],
      ["footer_privacy", "/privacy"],
      ["footer_terms", "/terms"],
      ["footer_legal", "/legal"],
    ];
    await offline(async () => {
      for (const [slot, pathname] of ways) {
        await answered("/");
        const at = await arrive(() => press(`[data-cta-id=home-${slot}]`));
        assert.equal(at.path, pathname, slot);
        assert.ok(at.heading, `${pathname} has a heading`);
      }
    });
  });

  test("on a phone the buttons sign up, on a computer they download", async () => {
    const shown = () => page.js(`[...document.querySelectorAll('.btn')].filter((e) => e.offsetWidth).map((e) => [e.textContent.trim(), e.getAttribute('href')])`);
    const fine = () => page.js(`document.querySelector(".hero .fine").innerText.trim()`);
    const pro = ["Compare plans", "pricing"];
    const signUp = ["Sign up free", "account#sign-up"];
    const download = ["Download for Mac", "download"];
    for (const width of [390, 600]) {
      await answered("/", { width, height: 844 });
      assert.deepEqual(await shown(), [["Log in", "account"], signUp, signUp, pro, signUp], `${width}`);
      // "No account." stands beside Download only: the button here asks for one
      assert.equal(await fine(), "Dictation and calls are free on Mac and iPhone.", `${width}`);
    }
    for (const width of [601, 1440]) {
      await answered("/", { width, height: 900 });
      assert.deepEqual(await shown(), [["Download", "download"], download, download, pro, download], `${width}`);
      assert.equal(await fine(), "Dictation and calls are free on Mac and iPhone. No account.", `${width}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("from each of the other pages, the logo and What it does come back to this one", async () => {
    const pages = ["account", "billing/done", "bot", "connect-ai", "download", "dpa", "legal", "meetings", "pricing", "privacy", "support", "terms"];
    await offline(async () => {
      await answered("/");
      for (const name of pages) {
        for (const [selector, hash] of [[".site-header a.logo", ""], [".site-header nav a[href$='#jobs']", "#jobs"]]) {
          // /account has the drawn header: the logo and one link between its own screens.
          if (hash && name === "account") continue;
          await page.open(`${base}/${name}.html`);
          const at = await arrive(() => page.js(`document.querySelector(${JSON.stringify(selector)}).click()`));
          assert.deepEqual([at.path, at.hash], ["/", hash], `${name}: ${selector}`);
        }
      }
    });
  });

  test("in a short or turned window each width has its story, nothing sticks out and nothing covers what follows", async () => {
    for (const [width, height] of [[844, 390], [720, 450], [640, 400], [960, 600], [568, 320], [320, 480], [1280, 560], [1001, 700]]) {
      await answered("/", { width, height });
      const at = await page.js(`(() => ({ computer: !!document.querySelector('.ms .mst').offsetWidth, phone: !!document.querySelector('.stg').offsetWidth,
        over: document.documentElement.scrollWidth - innerWidth }))()`);
      assert.deepEqual(at, { computer: width > 1000, phone: width <= 1000, over: 0 }, `${width}x${height}`);
      const heading = await page.js(`(() => { const h = document.querySelector('#agents h2'); h.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = h.getBoundingClientRect(); return h.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })()`);
      assert.ok(heading, `${width}x${height}: the next heading is not covered`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // The first screen and the jobs share one sky.
  test("no line where the first screen meets the jobs: the colour is the same on both sides, across the width", async () => {
    for (const [width, height] of [[1497, 900], [2400, 1300], [1280, 720], [820, 1180]]) {
      await answered("/", { width, height });
      const edge = await page.js(`(() => { const e = document.querySelector('.hero'); window.scrollTo({ top: e.offsetHeight - innerHeight / 2, behavior: 'instant' }); return e.getBoundingClientRect().bottom })()`);
      await page.wait(200);
      const { data } = await page.send("Page.captureScreenshot", { format: "png" });
      const step = await page.js(`new Promise((done, fail) => { const img = new Image(); img.onerror = () => fail(new Error('no picture')); img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const row = (y) => x.getImageData(0, y, document.documentElement.clientWidth, 1).data, below = row(${Math.ceil(edge)});
        // Chrome dithers gradients, a level either way, so runs of 16 pixels are compared, and two levels are dither
        const above = row(${Math.floor(edge) - 1});
        let step = 0;
        for (let i = 0; i + 64 <= above.length; i += 16) for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (let j = i + k; j < i + 64; j += 4) sum += above[j] - below[j];
          step = Math.max(step, Math.abs(sum) / 16);
        }
        done(step) }; img.src = 'data:image/png;base64,${data}' })`);
      assert.ok(step <= 2, `${width}x${height}: a step of ${step} in 255`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("the pill is whole, on the screen and clear of the line above it, on a phone on the first screen", async () => {
    const pill = () =>
      page.js(`(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), m = box('.hero .pill'), line = box('.hero .fine'), hero = box('.hero');
        return { whole: m.bottom <= hero.bottom && m.left >= 0 && m.right <= innerWidth, clear: m.top > line.bottom, middle: m.top + m.height / 2 - hero.top, hero: hero.height } })()`);
    for (const [width, height] of [[1280, 720], [1440, 800]]) {
      await answered("/", { width, height });
      const { whole, clear } = await pill();
      assert.deepEqual({ whole, clear }, { whole: true, clear: true }, `${width}x${height}`);
    }
    // on a phone it stands in the column under the small print
    for (const [width, height] of [[320, 640], [390, 844], [600, 900]]) {
      await answered("/", { width, height });
      const { whole, clear } = await pill();
      assert.deepEqual({ whole, clear }, { whole: true, clear: true }, `${width}x${height}`);
      assert.ok(await page.js("document.querySelector('.hero .pill').getBoundingClientRect().bottom <= innerHeight"), `${width}x${height}: on the first screen`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // White words over the night-to-rose sky and the pill's light: the headline, the line under it and the small print.
  test("the first screen's words keep 4.5:1 on phones and in short and tall windows", async () => {
    const low = [];
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [393, 852], [430, 932], [440, 956], [1280, 720], [1536, 730], [1920, 861], [1440, 900]]) {
      await answered("/", { width, height });
      await page.wait(200);
      const boxes = await page.js(`[...document.querySelectorAll('.hero h1, .hero .sub, .hero .fine')].map((e) => { const r = document.createRange(); r.selectNodeContents(e);
        return [e.className || e.tagName, [...r.getClientRects()].map((b) => [b.left, b.top, b.width, b.height].map(Math.round)).filter((b) => b[2] > 1 && b[3] > 1)] })`);
      // a phone's words are drawn on the band the pill lies on: the sky behind the whole band has to carry them
      if (width <= 600) boxes.push(["band", [await page.js("(() => { const b = document.querySelector('.hero .flow').getBoundingClientRect(); return [b.left, b.top, b.width, Math.min(b.height, innerHeight - b.top)].map(Math.round) })()")]]);
      await page.js("document.querySelectorAll('.hero h1, .hero h1 *, .hero .sub, .hero .fine').forEach((e) => { e.style.color = 'transparent'; e.style.textShadow = 'none' }); if (innerWidth <= 600) document.querySelector('.hero .flow').style.visibility = 'hidden'");
      await page.wait(100);
      const { data } = await page.send("Page.captureScreenshot", { format: "png" });
      // white against the lightest pixel behind each
      const ratios = await page.js(`new Promise((done, fail) => { const img = new Image(); img.onerror = () => fail(new Error('no picture')); img.onload = () => { try {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const linear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        done(${JSON.stringify(boxes)}.map(([name, rects]) => { let lightest = 0;
          for (const r of rects) { const d = x.getImageData(...r).data; for (let i = 0; i < d.length; i += 4) lightest = Math.max(lightest, 0.2126 * linear(d[i]) + 0.7152 * linear(d[i + 1]) + 0.0722 * linear(d[i + 2])) }
          return [name, 1.05 / (lightest + 0.05)] })) } catch (e) { fail(e) } }; img.src = 'data:image/png;base64,${data}' })`);
      for (const [name, ratio] of ratios) if (!(ratio >= (width <= 600 ? 4.9 : 4.5))) low.push(`${width}x${height} ${name}: ${ratio.toFixed(2)}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(low, []);
  });

  test("if home-v7.js does not load, the page shows its words", async () => {
    await page.send("Network.setBlockedURLs", { urls: ["*home-v7.js*"] });
    try {
      for (const [width, height, titles] of [[1440, 900, 6], [390, 844, 3]]) {
        await answered("/", { width, height });
        assert.equal(await page.js("document.documentElement.classList.contains('js')"), false);
        assert.equal(await page.js(`[...document.querySelectorAll('.ms ol b, .tell li b')].filter((e) => e.offsetHeight && getComputedStyle(e.closest('li')).opacity === '1').length`), titles, `${width}`);
        assert.equal(await page.js("[...document.querySelectorAll('.mst, .stg')].filter((e) => e.offsetHeight).length"), 0, "no empty stage");
      }
      assert.equal(await page.js("[...document.querySelectorAll('.orb span')].every((e) => getComputedStyle(e).opacity === '1')"), true);
    } finally {
      await page.send("Network.setBlockedURLs", { urls: [] });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("the anchors of the page before this one lead to the nearest section", async () => {
    for (const [anchor, section] of [["agent", "agents"], ["team", "price"], ["privacy", "price"], ["join", "close"], ["end", "close"]]) {
      await answered(`/#${anchor}`);
      assert.ok(await page.until(`(() => { const r = document.querySelector('#${section}').getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.3 })()`, 8000), `#${anchor} -> #${section}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("the hero draws and moves where the canvas has no roundRect, as in Safari before 16", async () => {
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "delete CanvasRenderingContext2D.prototype.roundRect",
    });
    try {
      await answered("/");
      page.problems.length = 0;
      const first = await page.js("Math.round(clock * 100)");
      assert.ok(await page.until(`Math.round(clock * 100) !== ${first}`, 3000), "the hero moves");
      assert.deepEqual(page.problems, []);
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  test("the phone shows itself once, in silence, and hands over; there is no button to play it again", async () => {
    await answered("/");
    const before = sounds().length;
    await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
    assert.ok(await page.until("document.querySelector('#pnow').dataset.k === 'turn'", 10000), "handed over");
    assert.deepEqual(await phone(), { state: "turn", sent: 1, typed: "" });
    assert.equal(sounds().length, before, "no recording was asked for");
    assert.equal(await page.js("document.querySelector('#again, .again')"), null);
    assert.ok(!(await page.js("document.querySelector('#iphone').textContent")).includes("Show me again"));
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("a recording is fetched only when somebody presses for it", async () => {
    requests.length = 0;
    await answered("/");
    for (const n of [0, 1]) {
      await toStage(n);
      await page.wait(2500);
    }
    assert.deepEqual(sounds(), [], "the stories play without sound");
    await press("#mac2 ol a[href='#dictation']");
    await toStage(1);
    await page.wait(300);
    const hear = await inStage(1, "(() => { const b = r.querySelector('.hear button').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()");
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...hear, button: "left", clickCount: 1 });
    assert.ok(await page.until("!!V.el() && V.el().dataset.k === 'en_say' && !V.el().paused", 8000), "Hear it speaks");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    assert.ok(await page.until("V.el().paused", 4000), "and stops off screen");
    await choose("fr");
    assert.ok(await page.until("!!V.el() && V.el().dataset.k === 'fr_hero'"));
    await page.wait(500);
    assert.deepEqual([...new Set(sounds())], [`${base}/assets/home/voice/en_say.m4a`, `${base}/assets/home/voice/fr_hero.m4a`]);
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // Without JavaScript the words stand alone. With reduced motion and ?still=1 each story of a wide window is its
  // finished picture, and a phone's its first part
  test("without JavaScript the words are there; with ?still=1 and reduced motion the stories stand finished", async () => {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await clear();
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      await page.open(`${base}/`);
      assert.equal(await page.js("document.querySelectorAll('.ms ol b').length && [...document.querySelectorAll('.ms ol b')].every((e) => e.offsetHeight > 0)"), true);
      assert.equal(await page.js("[...document.querySelectorAll('.mst, .stg, .ms ol i, .fine2, .lng, .hb')].filter((e) => e.offsetWidth).length"), 0, "nothing promises a try");
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
    const finished = async (what) => {
      for (const n of [0, 1]) {
        await toStage(n);
        const at = await clockOf(n);
        await page.wait(600);
        assert.deepEqual([await clockOf(n), await partOf(n)], [at, 2], `${what}: stage ${n + 1} stands at its end`);
      }
      assert.equal(await running(), 0, `${what}: nothing runs`);
      assert.equal(await page.js("[...document.querySelectorAll('.orb span')].every((e) => getComputedStyle(e).opacity === '1')"), true);
    };
    await answered("/?still=1");
    await finished("?still=1");
    try {
      await reducedMotion(true);
      await answered("/");
      await finished("reduced motion");
      await answered("/", { width: 390, height: 844 });
      await toStory();
      await page.wait(800);
      // a phone's story stands at "You talk", which the hero's "See the demo" opens
      assert.deepEqual([await page.js("window.__story.t"), await phonePart(), await running()], [4.2, 0, 0]);
    } finally {
      await reducedMotion(false);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // the browser's first language picks the voice, if it is one of the five; the later ones do not count
  test("the voice starts in the browser's first language, and nothing is asked for before a press", async () => {
    const version = await page.send("Browser.getVersion");
    const speaks = async (acceptLanguage) => {
      await page.send("Emulation.setUserAgentOverride", { userAgent: version.userAgent, acceptLanguage });
      requests.length = 0;
      await answered("/");
      await page.wait(300);
      return page.js(`[navigator.language, V.lang, document.querySelector('.hero .lb b').textContent, document.querySelector('.hero .lm [aria-selected=true]').dataset.l]`);
    };
    try {
      for (const [tag, list, lang, name] of [
        ["es-MX", "es-MX,es,en", "es", "Español"], ["fr-CA", "fr-CA,fr", "fr", "Français"], ["de-AT", "de-AT,de", "de", "Deutsch"], ["ru-RU", "ru-RU,ru", "ru", "Русский"],
        ["en-GB", "en-GB,en", "en", "English"], ["uk-UA", "uk-UA,uk,ru", "en", "English"], ["pt-BR", "pt-BR,pt", "en", "English"],
      ]) {
        const [is, lang_, hero, selected] = await speaks(list);
        assert.equal(is, tag, "the override took");
        assert.deepEqual([lang_, hero, selected], [lang, name, lang], tag);
        assert.deepEqual(sounds(), [], `${tag}: no recording before a press`);
      }
    } finally {
      await page.send("Emulation.setUserAgentOverride", { userAgent: version.userAgent, acceptLanguage: "en-US,en" });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
  });

  const key = async (name, code, text) => {
    const event = { key: name, code: name === " " ? "Space" : name, windowsVirtualKeyCode: code, ...(text ? { text } : {}) };
    await page.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...event });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  };
  const KEYS = { Enter: [13, "\r"], Escape: [27], ArrowDown: [40], ArrowUp: [38], Home: [36], End: [35], " ": [32, " "] };
  const hit = (name) => key(name, ...KEYS[name]);

  test("the language list works with the arrows, Home, End, Enter and Escape, and the focus returns to its button", async () => {
    await answered("/");
    const list = () =>
      page.js(`({ open: !document.querySelector('.hero .lm').hidden, expanded: document.querySelector('.hero .lb').getAttribute('aria-expanded'),
        at: document.activeElement.dataset.l || (document.activeElement.classList.contains('lb') ? 'button' : document.activeElement.tagName),
        lang: V.lang })`);
    await page.js("document.querySelector('.hero .lb').focus()");
    await hit("Enter");
    assert.deepEqual(await list(), { open: true, expanded: "true", at: "en", lang: "en" });
    for (const [name, at] of [["ArrowDown", "es"], ["ArrowDown", "fr"], ["ArrowUp", "es"], ["End", "ru"], ["ArrowDown", "en"], ["ArrowUp", "ru"], ["Home", "en"]]) {
      await hit(name);
      assert.equal((await list()).at, at, name);
    }
    await hit("Escape");
    assert.deepEqual(await list(), { open: false, expanded: "false", at: "button", lang: "en" });
    await hit("ArrowDown");
    assert.equal((await list()).at, "en", "arrow down opens on the chosen one");
    await hit("ArrowDown");
    await hit("Enter");
    assert.deepEqual(await list(), { open: false, expanded: "false", at: "button", lang: "es" });
    assert.ok(await page.until("!!V.el() && V.el().dataset.k === 'es_hero' && !V.el().paused", 8000), "a choice speaks at once");
    await hit("ArrowUp");
    assert.equal((await list()).at, "es");
    await hit("End");
    await hit(" ");
    assert.deepEqual(await list(), { open: false, expanded: "false", at: "button", lang: "ru" });
    // a press outside closes it
    await tap(".hero .lb");
    assert.equal((await list()).open, true);
    await tap(".hero h1");
    assert.equal((await list()).open, false);
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("Hear it and Stop never change the width of the pill, in any language", async () => {
    for (const [width, height] of [[1440, 900], [1280, 720], [768, 1024]]) {
      await answered("/", { width, height });
      const box = () => page.js("(() => { const r = document.querySelector('.hero .pill').getBoundingClientRect(), b = document.querySelector('#hb'); return [r.width, r.height, b.textContent.trim()] })()");
      const [w, h] = await box();
      for (const l of ["en", "es", "fr", "de", "ru"]) {
        await choose(l);
        assert.ok(await page.until("document.querySelector('#hb').textContent.trim() === 'Stop'", 8000), `${width} ${l}: playing`);
        assert.deepEqual(await box(), [w, h, "Stop"], `${width} ${l}`);
        await tap("#hb");
        assert.deepEqual(await box(), [w, h, "Hear it"], `${width} ${l}`);
      }
      assert.ok(w <= width - 20 && h <= 60, `${width}: ${w} x ${h}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // a story plays by itself once, stops at its end and waits there: it never answers for the visitor
  test("each story plays to its end by itself and waits for the visitor", async () => {
    // the page before may have asked for its last recording only just now: leave it, so that its requests are all in
    await page.open("about:blank");
    requests.length = 0;
    await answered("/");
    const asks = (n) => inStage(n, "r.querySelector('.nt p').textContent + ' | ' + r.querySelector('.nt').classList.contains('sm')");
    await toStage(0);
    assert.ok(await page.until("window.__stages[0].t >= window.__stages[0].END", 30000), "stage 1 reaches its end");
    await toStage(1);
    assert.ok(await page.until("window.__stages[1].t >= window.__stages[1].END", 40000), "stage 2 reaches its end");
    await toStage(0);
    await page.wait(1500);
    assert.equal(await asks(0), "Plan, time and tickets are ready. Share with Mira and Leo? | false");
    await answered("/", { width: 390, height: 844 });
    await toStory();
    assert.ok(await page.until("window.__story.t >= window.__story.END", 30000), "the phone's story reaches its end");
    await page.wait(1500);
    assert.equal(await inStory("r.querySelector('.nt').classList.contains('sm')"), false);
    assert.deepEqual(sounds(), [], "and none of it asked for a sound");
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // the buttons inside the stories, pressed with a real pointer on whatever lies over them
  test("Share, Look first, a window, a rewrite, Replace and a question answer a real press", async () => {
    await answered("/");
    const click = async (n, selector, text) => {
      const at = await inStage(n, `(() => { const e = [...r.querySelectorAll('${selector}')].find((e) => ${text ? `e.textContent === '${text}'` : "true"}), b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    };
    await press('#mac1 ol a[href="#done"]');
    await toStage(0);
    assert.ok(await page.until("window.__stages[0].t >= window.__stages[0].END", 10000));
    await page.wait(700);
    await click(0, ".nt .g");
    assert.equal(await inStage(0, "r.querySelector('.nt').classList.contains('lo')"), true, "Look first");
    await page.wait(900);
    await click(0, ".j1 .hd");
    assert.equal(await inStage(0, "r.querySelector('.j1').classList.contains('dim') || r.querySelector('.j0').classList.contains('dim')"), true, "a window comes to the front");
    await page.wait(900);
    await click(0, ".nt .yes");
    assert.equal(await inStage(0, "r.querySelector('.nt p').textContent"), "Shared with Mira and Leo");
    await press('#mac2 ol a[href="#rewrite"]');
    await toStage(1);
    assert.ok(await page.until("document.querySelector('#mac2 .mst > div').shadowRoot.querySelector('.rw.on')", 6000), "Rewrite opens");
    await page.wait(700);
    await click(1, ".rw .cs button", "Warmer");
    await page.wait(1200);
    assert.match(await inStage(1, "r.querySelector('.out').textContent"), /^Hi Mira, hope your week/);
    await click(1, ".rw .bt");
    assert.match(await inStage(1, "r.querySelector('.txt .bd').textContent"), /^Hi Mira, hope your week/);
    await press('#mac2 ol a[href="#ask"]');
    await toStage(1);
    await page.wait(900);
    await click(1, ".two2 .cs button", "What to say next");
    assert.match(await inStage(1, "r.querySelector('.an span').textContent"), /once Leo has checked/);
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  const spotOf = (expression) => page.js(`(() => { const e = ${expression}, r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, button: !!e.closest('button') } })()`);

  const PHONE_SIZE = { width: 390, height: 844 };
  const sectionIds = () => page.js("[...document.querySelectorAll('main section')].map((s) => s.id)");

  const PHONE_ORDER = ["top", "jobs", "iphone", "agents", "price", "close"];
  const WIDE_ORDER = ["top", "jobs", "agents", "iphone", "price", "close"];

  test("on a phone the story stands right under the first screen and the iPhone after it, and above 600 px the order is as before", async () => {
    for (const [width, height] of [[320, 568], [390, 699], [600, 900]]) {
      await answered("/", { width, height });
      const size = `${width}x${height}`;
      assert.deepEqual(await sectionIds(), PHONE_ORDER, size);
      const at = await page.js(`(() => { const top = (q) => Math.round(document.querySelector(q).getBoundingClientRect().top + scrollY), s = getComputedStyle(document.querySelector('#iphone'));
        return { hero: document.querySelector('.hero').offsetHeight, story: top('.story'), iphone: top('#iphone'), jobsEnd: Math.round(document.querySelector('#jobs').getBoundingClientRect().bottom + scrollY), more: document.querySelector('.more').getAttribute('href'),
          colour: s.backgroundColor, picture: s.backgroundImage, paper: getComputedStyle(document.querySelector('#jobs')).backgroundColor } })()`);
      assert.equal(at.story, at.hero, `${size}: the story starts where the first screen ends`);
      // the first screen is the window itself, except where 568 px cannot hold it
      if (height >= 699) assert.equal(at.story, height, size);
      assert.equal(at.iphone, at.jobsEnd, `${size}: the iPhone follows the story`);
      assert.equal(at.more, "#jobs", size);
      // no band of another colour between them
      assert.deepEqual([at.colour, at.picture], [at.paper, "none"], `${size}: the iPhone stands on the story's paper`);
    }
    for (const [width, height] of [[601, 900], [768, 1024], [1440, 900]]) {
      await answered("/", { width, height });
      assert.deepEqual(await sectionIds(), WIDE_ORDER, `${width}x${height}`);
      assert.equal(await page.js("document.querySelector('.more').getAttribute('href')"), "#jobs");
    }
    // a turned phone changes over, and back
    await answered("/", PHONE_SIZE);
    await page.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("document.querySelector('#iphone').previousElementSibling.id === 'agents'", 4000), "turned");
    assert.deepEqual(await sectionIds(), WIDE_ORDER);
    // the button that starts a voice also stops it: no Pause and no Sound switch stands on a phone
    await page.send("Emulation.setDeviceMetricsOverride", { ...PHONE_SIZE, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("document.querySelector('#iphone').previousElementSibling.id === 'jobs'", 4000), "turned back");
    assert.deepEqual(await sectionIds(), PHONE_ORDER);
    assert.equal(await page.js("[...document.querySelectorAll('.stop, .snd')].filter((e) => e.offsetWidth).length"), 0);
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("at 390 x 699 and larger the first screen fills the window, and See what it does is in view", async () => {
    for (const [width, height] of [[390, 699], [390, 844], [430, 932], [440, 956]]) {
      await answered("/", { width, height });
      const at = await page.js("(() => ({ hero: document.querySelector('.hero').offsetHeight, more: document.querySelector('.more').getBoundingClientRect().bottom, over: document.documentElement.scrollWidth - innerWidth }))()");
      assert.ok(Math.abs(at.hero - height) <= 1 && at.more <= height && at.over <= 0, `${width}x${height}: ${JSON.stringify(at)}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // the story starts when 60% of its window is in view and goes on until the window has left the screen
  test("on a phone the story keeps playing while part of it is still on the screen", async () => {
    await answered("/", { width: 390, height: 699 });
    await toStory();
    assert.ok(await page.until("window.__story.t > 0.5", 6000), "playing");
    await page.js("(() => { const r = document.querySelector('.stg').getBoundingClientRect(); window.scrollTo({ top: scrollY + r.top + r.height * 0.6, behavior: 'instant' }) })()");
    const before = await page.js("window.__story.t");
    await page.wait(1200);
    assert.ok(await page.js(`window.__story.t > ${before} + 0.5`), "still playing");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    await page.wait(300);
    const away = await page.js("window.__story.t");
    await page.wait(900);
    assert.equal(await page.js("window.__story.t"), away, "off the screen it stands still");
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("on the iPhone a tap beside the buttons throws the dictation away, and a swipe leaves the show to send it", async () => {
    const PHONE = "document.querySelector('#phone > div').shadowRoot";
    const shows = async () => {
      await answered("/", { width: 390, height: 844 });
      await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
      // the dictation is on once the keyboard offers the check mark
      assert.ok(await page.until(`${PHONE}.querySelector('.ck')`, 8000), "dictating");
      await page.wait(200);
    };
    const line = () => page.js("document.querySelector('#pnow p').textContent");
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    try {
      await shows();
      const at = await spotOf(`${PHONE}.querySelector('.bubs .bub:nth-child(2)')`);
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] });
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      assert.ok(await page.until("/^Your turn\\./.test(document.querySelector('#pnow p').textContent)", 3000), `tapped: ${await line()}`);
      await page.wait(5000);
      assert.equal((await phone()).sent, 0, "nothing was sent");
      assert.match(await line(), /^Your turn\./, "and the line stays");

      await shows();
      const from = await spotOf(`${PHONE}.querySelector('.bubs .bub:nth-child(2)')`);
      const before = await page.js("scrollY");
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y }] });
      for (let up = 10; up <= 80; up += 10) {
        await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x, y: from.y - up }] });
        await page.wait(16);
      }
      await page.wait(150);
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      assert.ok(await page.until(`scrollY > ${before} + 30`, 3000), "the page scrolled");
      assert.ok(await page.until("document.querySelector('#pnow').dataset.k === 'turn'", 8000), "the show ran to its end");
      assert.equal((await phone()).sent, 1, "and sent its message");
    } finally {
      await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await page.send("Emulation.clearDeviceMetricsOverride");
    }
    assert.deepEqual(page.problems, []);
  });
});
