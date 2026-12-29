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
const BUILT = ["index.html", "home-v6.css", "home-v6.js"];
// the previous page's files, which stay for pages that visitors have cached and for a quick rollback
const PREVIOUS = ["home.css", "home.js"];
const html = read("index.html");
const css = read("home-v6.css");
const js = read("home-v6.js");
// the recordings, each fetched when somebody presses for it
const TAKES = ["call", "phone_en", ...["en", "es", "fr", "de", "ru"].flatMap((l) => [`${l}_hero`, `${l}_say`])];
const SOURCES = fs
  .readdirSync(path.join(ROOT, "_src/home"))
  .filter((name) => /\.(html|js)$/.test(name))
  .map((name) => `_src/home/${name}`);
const SITE = "https://ownflow.ai/";
const RELEASES = "https://github.com/gowritegrisha/ownflow-releases/releases/latest";
const SECTIONS = ["top", "jobs", "agents", "iphone", "price", "close"];
const JOBS = ["dictation", "rewrite", "meetings", "ask", "done"];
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
  "jobs_dictation",
  "jobs_rewrite",
  "meetings_link",
  "jobs_ask",
  "jobs_done",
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
    for (const name of [...PREVIOUS, "home-v4.css", "home-v4.js", "home-v5.css", "home-v5.js"]) assert.ok(fs.statSync(path.join(ROOT, name)).size > 5000, name);
    // build.py no longer writes home.css and home.js; the sources are what they were built from
    assert.equal(read("home.css"), read("_src/home/v3.css"), "home.css is v3.css");
    assert.equal(read("home.js"), read("_src/home/core.js") + read("_src/home/v3.js"), "home.js is core.js and v3.js");
    assert.doesNotMatch(html, /home(-v[45])?\.(css|js)\b/, "the page uses the newest files");
  });

  // GitHub Pages lets a browser keep a file for ten minutes. The script a visitor may still hold binds the "Show me
  // again" button, which the page no longer has, and stops there with every job scene hidden
  test("the page asks for its script under an address the older script never had", () => {
    assert.match(html, /<script src="home-v6\.js" /);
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
    assert.equal(tried.length, 8, "the language button, Hear it, three sound switches, the keys, Hear the call and Try another style");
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
  test("the packed words, times and loudness are the ones in voice.json and call.json", () => {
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
    const call = JSON.parse(read("_src/home/call.json"));
    assert.ok(call.lv.every((n) => Number.isInteger(n) && n >= 0 && n <= 9), "call: one digit for each loudness");
    assert.ok(js.includes(`"lv":"${call.lv.join("")}"`), "the call's loudness");
  });

  // On a phone the first screen rests on the words that start before 2 s (voice.js, H.lim). In every take that has to be
  // the first sentence, whole: a new recording that breaks this leaves half a sentence on the first screen
  test("in every hero take the words that start before 2 s are the first sentence", () => {
    for (const [name, take] of Object.entries(JSON.parse(read("_src/home/voice.json")))) {
      if (!name.endsWith("_hero")) continue;
      const sentence = take.w.findIndex(([word]) => /[.?!]$/.test(word)) + 1;
      assert.equal(take.w.filter(([, start]) => start < 2).length, sentence, name);
    }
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
    for (const name of [...BUILT, "_src/home/mac-lib.js"]) assert.doesNotMatch(read(name), /Shared folders pilot|Launch check-in/, name);
    assert.equal([...html.matchAll(/Catch-up with Mira and Leo/g)].length, 2, "the call's card and Notes ready, as drawn without JavaScript");
    assert.deepEqual([...new Set([...html.matchAll(/<dt>Subject:<\/dt><dd[^>]*>([^<]*)<\/dd>/g)].map((m) => m[1]))], ["Shared folders"]);
  });

  test("the Done scene shows Ownflow's own card after the call, and nothing is created by itself", () => {
    const start = html.indexOf(">", html.indexOf('data-job="done"')) + 1;
    const scene = visible(html.slice(start, html.indexOf('<div class="cue"')));
    for (const line of [
      "you, on the call", "the plan today", "friday at ten", "two tickets", "notes ready", "30 min", "catch-up with mira and leo",
      "4 things ready. nothing is created until you click.", "follow-up email", "to mira and leo, in mail", "open draft", "next check-in",
      "fri, jan 15, 10:00 am", "add", "check old links", "move folders", "team product", "create",
    ])
      assert.ok(scene.includes(line), `"${line}" is not in the scene`);
    assert.ok(visible(html).includes("what you promised, ready when you hang up. you look, then click."));
    assert.doesNotMatch(scene, /\bsent\b/);
  });

  test("the words for a call and for sending, and the names on the call's card", () => {
    const page = visible(html);
    assert.ok(page.includes("on a call, it writes down your words and theirs. nobody new joins."));
    assert.ok(page.includes("no. it prepares the email. you look at it and press send."));
    const card = html.slice(html.indexOf('id="callcard"'), html.indexOf('id="callpill"'));
    assert.deepEqual([...card.matchAll(/<small>([^<]*)<\/small><span>/g)].map((m) => m[1]), ["Them", "You", "Them"]);
    assert.ok(card.includes(">Check the old links<"));
    // the lines the script draws while the call plays carry the same two names
    assert.doesNotMatch(js, /\['them','(?!Them')/);
    assert.doesNotMatch(js, /Leo checks the old links/);
  });

  // the line under each scene, one per scene and in their order
  const cues = () => [...html.matchAll(/<div class="cue" data-cue="(\w+)"[^>]*>([\s\S]*?)(?=<div class="cue"|<p class="vh")/g)].map((m) => [m[1], m[2]]);

  test("one line stands under every scene, and the voice note and sound switch are only where a voice can speak", () => {
    assert.deepEqual(cues().map(([job]) => job), JOBS);
    for (const [job, body] of cues()) assert.match(body, /<p role="status"/, job);
    assert.deepEqual(cues().filter(([, body]) => body.includes("<small>Computer-made voice. Your microphone stays off.</small>")).map(([job]) => job), ["dictation", "meetings"]);
    assert.deepEqual(cues().filter(([, body]) => body.includes('class="snd"')).map(([job]) => job), ["dictation", "meetings"]);
    assert.doesNotMatch(html, /class="note"|class="tip"|Show me again/);
  });

  test("the hero has one pill: the language in its own name, a list of five, and Hear it", () => {
    const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('<section class="jobs"'));
    assert.equal(hero.match(/class="pill"/g).length, 1);
    assert.match(hero, /<button type="button" class="lb" data-try aria-haspopup="listbox" aria-expanded="false" aria-label="Language of the voice: English"><b lang="en">English<\/b>/);
    assert.deepEqual([...hero.matchAll(/<li role="option" tabindex="-1" data-l="(\w+)" lang="\1" aria-selected="(\w+)">([^<]*)</g)].map((m) => [m[1], m[2], m[3]]),
      [["en", "true", "English"], ["es", "false", "Español"], ["fr", "false", "Français"], ["de", "false", "Deutsch"], ["ru", "false", "Русский"]]);
    assert.match(hero, /<button type="button" class="hb" id="hb" data-try>[\s\S]*?<span>Hear it<\/span><\/button>/);
    assert.match(hero, /<a class="more" href="#jobs" data-cta-id="home-hero_more">See what it does/);
    assert.doesNotMatch(hero, /class="snd"|role="group" aria-label="Hear it in"/);
  });

  test("the tile between the app icons shows the exact mark with an empty hole", () => {
    const icon = read("assets/home/app-icon.svg");
    assert.match(icon, /fill-rule="evenodd"/);
    assert.doesNotMatch(icon, /<circle|#e3653c/i);
  });

  test("the voice is said to be computer-made and the microphone off, and Say it holds two keys", () => {
    assert.ok(html.includes('<small>Computer-made voice. Your microphone stays off.</small>'));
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
    assert.match(read("sitemap.xml"), /<loc>https:\/\/ownflow\.ai\/<\/loc>\s*<lastmod>2026-12-24<\/lastmod>/);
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
  // Two frames after the jump: Chrome drops a smooth scroll (a job link clicked next) that starts before the jump is drawn.
  // On a phone every scene has its own window in the job's block, and that window is scrolled to; otherwise the scroll
  // position in the section picks the scene
  const scene = async (n) => {
    await page.js(`(() => { const d = document.querySelectorAll('.desk')[${n}];
      if (d.closest('li')) return d.scrollIntoView({ block: 'center', behavior: 'instant' });
      const J = document.querySelector('.jobs'); window.scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (${n} + 0.5) / 5, behavior: 'instant' }) })()`);
    await page.js("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  };
  const opened = () => page.js(`[...document.querySelectorAll('.desk')].findIndex((d) => d.classList.contains('on'))`);
  // the document's animations and those inside the scenes' shadow roots
  const running = () => page.js(`[document, ...[...document.querySelectorAll('.app, #phone > div')].map((e) => e.shadowRoot).filter(Boolean)]
    .flatMap((r) => r.getAnimations()).filter((a) => a.playState === 'running').length`);
  // what is written on a scene's card, inside its shadow root
  const cardText = (id) => page.js(`document.querySelector('#${id}').shadowRoot?.querySelector('.z-card')?.textContent ?? ''`);
  const ADDED = /Created in your calendar/;
  const phone = () =>
    page.js(`(() => { const r = document.querySelector('#phone > div')?.shadowRoot; return { state: document.querySelector('#pnow').dataset.k || '',
      sent: r ? r.querySelectorAll('.bub.me').length : 0, typed: r ? [...r.querySelectorAll('.ed .s, .ed .t')].map((e) => e.textContent).join('') : '' } })()`);
  const sounds = () => requests.filter((url) => url.endsWith(".m4a"));
  // Where the scenes stand one below the other, the browser's own jump has to land on the scene, so a job's anchor
  // stands where its scene does. A script that scrolled on load lost that race, and the visitor saw the top of the jobs.
  const anchorsAtScenes = () =>
    page.js(`[...document.querySelectorAll('.desk')].map((d, n) => Math.abs(document.getElementById(${JSON.stringify(JOBS)}[n]).getBoundingClientRect().top - d.getBoundingClientRect().top) <= 2)`);
  const ALL_AT_SCENES = JOBS.map(() => true);
  // Waits for the scroll to arrive, then looks again, so that a second scroll that moves the page away is seen.
  const arrives = async (selector, message) => {
    const there = `(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.3 })()`;
    assert.ok(await page.until(there, 8000), message);
    await page.wait(700);
    assert.ok(await page.js(there), `${message}, and the page stays there`);
  };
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
  test("a first visit: the banner waits until the five jobs are above the screen, and covers nothing in them", async () => {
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
        for (let n = 0; n < JOBS.length; n++) {
          await scene(n);
          await page.wait(100);
          assert.equal((await state()).opacity, "0", `${size}: scene ${n} is uncovered`);
        }
        await to("agents");
        assert.ok(await shows(), `${size}: it asks once the jobs are above the screen`);
        assert.equal((await state()).stored, 0, "and nothing is stored until an answer");
        // someone who scrolls back up into the jobs or the hero is not covered either
        await scene(2);
        assert.ok(await hidden(), `${size}: it steps aside for the jobs`);
        await top();
        await page.wait(100);
        assert.equal((await state()).opacity, "0", `${size}: and for the hero`);
        // on a phone the iPhone stands above the jobs, so a visit there waits; on a computer it is below them
        const phoneWindow = width <= 600;
        for (const hash of ["#agents", "#price", "#close", ...(phoneWindow ? [] : ["#iphone"])]) {
          await openFresh(hash);
          assert.ok(await shows(), `${size}: asked at once at ${hash}`);
        }
        for (const hash of ["#jobs", ...JOBS.map((job) => `#${job}`), ...(phoneWindow ? ["#iphone"] : [])]) {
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

  test("all five scenes open by scrolling, by their links and by keyboard", async () => {
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 664 }]) {
      await answered("/", size);
      for (let n = 0; n < JOBS.length; n++) {
        await scene(n);
        assert.ok(await page.until(`[...document.querySelectorAll('.desk')][${n}].classList.contains('on')`), `${size.width} scroll: scene ${n}`);
      }
      for (const [n, job] of JOBS.entries()) {
        await answered("/", size);
        await scene(0);
        await page.js(`document.querySelector('.list a[href="#${job}"]').click()`);
        assert.ok(await page.until(`[...document.querySelectorAll('.desk')][${n}].classList.contains('on')`, 6000), `${size.width} link: ${job}`);
        await answered("/", size);
        await scene(0);
        await page.js(`document.querySelector('.list a[href="#${job}"]').focus()`);
        const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" };
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
        assert.ok(await page.until(`[...document.querySelectorAll('.desk')][${n}].classList.contains('on')`, 6000), `${size.width} keyboard: ${job}`);
      }
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("#dictation and #meetings from another page open their own scene", async () => {
    for (const [job, n] of [["dictation", 0], ["meetings", 2]]) {
      await answered(`/#${job}`);
      assert.ok(await page.until(`[...document.querySelectorAll('.desk')][${n}].classList.contains('on')`, 6000), job);
      await page.wait(600);
      assert.equal(await opened(), n, job);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("with reduced motion or ?still=1, a job link and a job address still go to their scene", async () => {
    try {
      await reducedMotion(true);
      await answered("/#meetings");
      assert.deepEqual(await anchorsAtScenes(), ALL_AT_SCENES, "reduced motion");
      await arrives("[data-job=meetings]", "the address opens the scene");
      await answered("/");
      await press('.list a[href="#done"]');
      await arrives("[data-job=done]", "the link goes to the scene");
    } finally {
      await reducedMotion(false);
    }
    // here the scroll is smooth, and the address has to win every time
    for (const job of ["ask", "done", "meetings", "ask"]) {
      await answered(`/?still=1#${job}`);
      assert.deepEqual(await anchorsAtScenes(), ALL_AT_SCENES, "?still=1");
      await arrives(`[data-job=${job}]`, `?still=1#${job}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("Pause stops all motion: the hero, the close, every scene and the phone come to rest", async () => {
    await answered("/");
    const clock = () => page.js("Math.round(clock * 100)");
    await page.wait(400);
    const first = await clock();
    assert.notEqual(await page.until(`Math.round(clock * 100) !== ${first}`, 3000), false, "the hero moves");
    await press("#hold");
    assert.equal(await page.js("document.documentElement.classList.contains('hold')"), true);
    assert.deepEqual(
      await page.js("[...document.querySelectorAll('button.hold')].map((b) => b.getAttribute('aria-label'))"),
      ["Play the animation", "Play the animation"],
      "both buttons stop both"
    );
    const stopped = await clock();
    await page.wait(1300);
    assert.equal(await clock(), stopped, "the hero stands still");
    // a scene opened while paused stands finished, not half played and not empty
    for (let n = 0; n < JOBS.length; n++) {
      await scene(n);
      await page.wait(700);
      assert.equal(await opened(), n);
      assert.equal(await running(), 0, `scene ${n}: nothing runs`);
      if (n === 0) assert.equal(await page.js("[...document.querySelectorAll('#say [data-t]')].filter((e) => e.offsetWidth).map((e) => e.textContent).join('').trim()"),
        "Hey Mira, so the plan for shared folders is ready. Could you take a look before Friday?");
      else {
        // a card is read while its scene is open: an untouched one is cleared when the scene is left
        const text = await cardText(["fix", "callcard", "askcard", "donecard"][n - 1]);
        assert.match(text, [/the plan for shared folders is drafted/, /check that the old links still work/, /What did I miss/, /Notes ready/][n - 1], `scene ${n}`);
      }
    }
    const still = await cardText("donecard");
    await page.wait(4200);
    assert.equal(await cardText("donecard"), still, "nothing presses Add while the page is paused");
    assert.doesNotMatch(still, ADDED);
    await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
    await page.wait(800);
    assert.deepEqual(await phone(), { state: "turn", sent: 1, typed: "" }, "the phone shows the message as sent");
    assert.equal(await running(), 0);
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

  const stacked = () =>
    page.js(`(() => { const d = [...document.querySelectorAll('.desk')];
      return { desks: d.map((e) => getComputedStyle(e).opacity).join(''), oneBelowAnother: d.every((e, n) => n === 0 || e.getBoundingClientRect().top >= d[n - 1].getBoundingClientRect().bottom),
        hidden: d.filter((e) => getComputedStyle(e).visibility === 'hidden').length } })()`);
  test("in a short window the five scenes stand one below the other, and nothing is cut off or covered", async () => {
    const want = { desks: "11111", oneBelowAnother: true, hidden: 0 };
    for (const [width, height] of [[844, 390], [720, 450], [640, 400], [960, 600]]) {
      await answered("/", { width, height });
      assert.deepEqual(await stacked(), want, `${width}x${height}`);
      assert.ok(await page.js("[...document.querySelectorAll('.cue')].every((c) => c.previousElementSibling.dataset.job === c.dataset.cue && c.offsetHeight > 0)"), `${width}x${height}: each line under its own scene`);
      const heading = await page.js(`(() => { const h = document.querySelector('#agents h2'); h.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = h.getBoundingClientRect(); return h.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })()`);
      assert.ok(heading, `${width}x${height}: the next heading is not covered`);
      assert.deepEqual(await anchorsAtScenes(), ALL_AT_SCENES, `${width}x${height}`);
      await press('.list a[href="#meetings"]');
      await arrives("[data-job=meetings]", `${width}x${height}: the link goes to its scene`);
      await answered("/#done", { width, height });
      await arrives("[data-job=done]", `${width}x${height}: the address opens its scene`);
    }
    // a phone turned after loading
    await answered("/", { width: 390, height: 844 });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("[...document.querySelectorAll('.desk')].every((e) => getComputedStyle(e).opacity === '1')", 4000), "turned: the scenes fade in");
    assert.deepEqual(await stacked(), want, "turned");
    assert.deepEqual(await anchorsAtScenes(), ALL_AT_SCENES, "turned");
    // turned back: the anchors return to the section, where the scroll position picks the scene again
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("!document.querySelector('.desk .at')", 4000), "turned back: no anchor left in a scene");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    await page.js(`document.querySelector('.list a[href="#done"]').click()`);
    assert.ok(await page.until("[...document.querySelectorAll('.desk')][4].classList.contains('on')", 8000), "turned back: the link opens its scene");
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

  test("the pill is whole, on the screen and clear of the line above it, and on a phone it keeps its place", async () => {
    const pill = () =>
      page.js(`(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), m = box('.hero .pill'), line = box('.hero .fine'), hero = box('.hero');
        return { whole: m.bottom <= hero.bottom && m.left >= 0 && m.right <= innerWidth, clear: m.top > line.bottom, middle: m.top + m.height / 2 - hero.top, hero: hero.height } })()`);
    for (const [width, height] of [[1280, 720], [1440, 800]]) {
      await answered("/", { width, height });
      const { whole, clear } = await pill();
      assert.deepEqual({ whole, clear }, { whole: true, clear: true }, `${width}x${height}`);
    }
    // on a phone it stands in the column under the small print, over the words the voice says
    for (const [width, height] of [[320, 640], [390, 844], [600, 900]]) {
      await answered("/", { width, height });
      const { whole, clear } = await pill();
      assert.deepEqual({ whole, clear }, { whole: true, clear: true }, `${width}x${height}`);
      assert.ok(await page.js("document.querySelector('.cap').getBoundingClientRect().top > document.querySelector('.hero .pill').getBoundingClientRect().bottom"), `${width}x${height}: the words stand under the pill`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // White words over the night-to-rose sky and the pill's light: the headline, the line under it and the small print.
  test("the first screen's words keep 4.5:1 on phones and in short and tall windows", async () => {
    const low = [];
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [393, 852], [430, 932], [440, 956], [1280, 720], [1536, 730], [1920, 861], [1440, 900]]) {
      await answered("/", { width, height });
      // on a phone the first sentence has fallen out of the wave by itself
      if (width <= 600) assert.ok(await page.until("document.querySelectorAll('.cap .in').length === 6", 10000), `${width}: the first sentence`);
      await page.wait(200);
      const boxes = await page.js(`[...document.querySelectorAll('.hero h1, .hero .sub, .hero .fine, .cap .in')].map((e) => { const r = document.createRange(); r.selectNodeContents(e);
        return [e.className || e.tagName, [...r.getClientRects()].map((b) => [b.left, b.top, b.width, b.height].map(Math.round)).filter((b) => b[2] > 1 && b[3] > 1)] })`);
      await page.js("document.querySelectorAll('.hero h1, .hero h1 *, .hero .sub, .hero .fine, .cap, .cap i').forEach((e) => { e.style.color = 'transparent'; e.style.textShadow = 'none' })");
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

  // A narrow short window is a phone: each job is a block with its title, sentence, window and line, one under the other
  test("in a narrow short window the five jobs' blocks stay apart", async () => {
    for (const [width, height] of [[568, 320], [320, 480]]) {
      await answered("/", { width, height });
      const blocks = await page.js(`(() => [...document.querySelectorAll('.list>li')].map((li) => {
        const box = (s) => li.querySelector(s).getBoundingClientRect(), title = box('a'), line = box('.cue'), window_ = box('.desk');
        return { title: title.top, order: title.bottom <= box('p').top && box('p').bottom <= window_.top && window_.bottom <= line.top + 1, line: line.bottom } }))()`);
      assert.deepEqual(blocks.map((b) => b.order), [true, true, true, true, true], `${width}x${height}`);
      for (let n = 1; n < blocks.length; n++) assert.ok(blocks[n].title - blocks[n - 1].line >= 40, `${width}x${height}: ${blocks[n].title - blocks[n - 1].line} px before block ${n}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("the Done card offers Add first, and then says the call is in the calendar", async () => {
    await answered("/");
    await scene(4);
    assert.ok(await page.until("document.querySelector('[data-job=done]').classList.contains('on')"));
    assert.ok(await page.until("document.querySelector('#donecard').shadowRoot.querySelector('[data-a=\\'1\\']')", 6000), "Add");
    assert.doesNotMatch(await cardText("donecard"), ADDED);
    assert.ok(await page.until("/Created in your calendar/.test(document.querySelector('#donecard').shadowRoot.querySelector('.z-card').textContent)", 10000), "after the press");
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("the Done card never covers the quote, and it stays inside its scene", async () => {
    const SIZES = [[1440, 900], [1280, 700], [1280, 560], [768, 1024], [390, 844], [390, 664], [320, 640], [844, 390], [667, 375], [720, 450], [640, 350], [640, 400], [568, 320]];
    for (const [width, height] of SIZES) {
      await answered("/", { width, height });
      await scene(4);
      assert.ok(await page.until("document.querySelector('#donecard').shadowRoot.querySelector('[data-a=\\'1\\']')", 6000), `${width}x${height}: the card`);
      await page.wait(400);
      const fit = await page.js(`(() => {
        const d = document.querySelector('[data-job=done]'), box = (e) => e.getBoundingClientRect(), root = d.querySelector('#donecard').shadowRoot;
        const desk = box(d), quote = box(d.querySelector('.said')), card = box(root.querySelector('.z-card'));
        return {
          apart: card.top >= quote.bottom - 1 || card.left >= quote.right - 1,
          inside: quote.top >= desk.top - 1 && card.top >= desk.top - 1 && card.bottom <= desk.bottom + 1 && card.left >= desk.left - 1 && card.right <= desk.right + 1,
          out: [...root.querySelectorAll('button')].filter((e) => box(e).right > card.right + 1 || box(e).bottom > card.bottom + 1).length,
        } })()`);
      assert.deepEqual(fit, { apart: true, inside: true, out: 0 }, `${width}x${height}`);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  test("if home-v6.js does not load, the page shows its content", async () => {
    await page.send("Network.setBlockedURLs", { urls: ["*home-v6.js*"] });
    try {
      await answered("/");
      assert.equal(await page.js("document.documentElement.classList.contains('js')"), false);
      assert.deepEqual(await stacked(), { desks: "11111", oneBelowAnother: true, hidden: 0 });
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
    for (let n = 0; n < JOBS.length; n++) {
      await scene(n);
      await page.wait(1500);
    }
    assert.deepEqual(sounds(), [], "scrolling through every scene asks for no sound");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    await page.wait(300);
    await choose("fr");
    assert.ok(await page.until("!!V.el() && V.el().dataset.k === 'fr_hero'"));
    await page.wait(500);
    assert.deepEqual([...new Set(sounds())], [`${base}/assets/home/voice/fr_hero.m4a`]);
    await page.send("Emulation.clearDeviceMetricsOverride");
  });

  // Without JavaScript, with reduced motion and with ?still=1 the page is its finished picture: the five scenes stand
  // one below the other in their last frame, and the phone shows its last screen.
  test("without JavaScript, with ?still=1 and with reduced motion the page shows its finished picture", async () => {
    const picture = () =>
      page.js(`(() => {
        const desks = [...document.querySelectorAll('.desk')];
        const seen = (e) => !!e && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0;
        const phone = document.querySelector('#phone img') || document.querySelector('#phone > div')?.shadowRoot?.querySelector('.scr');
        return {
          js: document.documentElement.classList.contains('js'),
          desks: desks.map((d) => getComputedStyle(d).opacity + (seen(d) ? '' : 'hidden')),
          stacked: desks.every((d, n) => n === 0 || d.getBoundingClientRect().top >= desks[n - 1].getBoundingClientRect().bottom),
          cards: ['fix', 'callcard', 'askcard', 'donecard'].map((id) => seen(document.getElementById(id).shadowRoot?.querySelector('.z-card'))),
          mail: document.querySelector('#say').textContent.includes('Hey Mira'),
          phone: seen(phone),
          orbit: [...document.querySelectorAll('.orb span')].every((e) => getComputedStyle(e).opacity === '1'),
          controls: [...document.querySelectorAll('#hold, .stop')].filter((e) => e.offsetWidth).length,
        };
      })()`);
    const want = { js: false, desks: ["1", "1", "1", "1", "1"], stacked: true, cards: [true, true, true, true], mail: true, phone: true, orbit: true, controls: 0 };
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await clear();
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      await page.open(`${base}/`);
      assert.deepEqual(await picture(), want, "no JavaScript");
      // nothing promises a try that can't happen
      assert.equal(await page.js("[...document.querySelectorAll('.cue, .snd, .lng, .hb, #hear')].filter((e) => e.offsetWidth).length"), 0);
      assert.equal(await page.js("document.querySelector('#hk').disabled"), true);
    } finally {
      await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
    await answered("/?still=1");
    assert.deepEqual(await picture(), want, "?still=1");
    assert.equal(await running(), 0);
    try {
      await reducedMotion(true);
      await answered("/");
      assert.deepEqual(await picture(), want, "reduced motion");
      assert.equal(await running(), 0);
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
      return page.js(`[navigator.language, V.lang, document.querySelector('.hero .lb b').textContent, document.querySelector('.cue[data-cue=dictation] .lb b').textContent,
        document.querySelector('.hero .lm [aria-selected=true]').dataset.l, document.querySelector('#say').lang]`);
    };
    try {
      for (const [tag, list, lang, name] of [
        ["es-MX", "es-MX,es,en", "es", "Español"], ["fr-CA", "fr-CA,fr", "fr", "Français"], ["de-AT", "de-AT,de", "de", "Deutsch"], ["ru-RU", "ru-RU,ru", "ru", "Русский"],
        ["en-GB", "en-GB,en", "en", "English"], ["uk-UA", "uk-UA,uk,ru", "en", "English"], ["pt-BR", "pt-BR,pt", "en", "English"],
      ]) {
        const [is, lang_, hero, scene, selected, written] = await speaks(list);
        assert.equal(is, tag, "the override took");
        assert.deepEqual([lang_, hero, scene, selected, written || "en"], [lang, name, name, lang, lang], tag);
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
    for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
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

  // a scene shows itself once; after that it waits at "Your turn", also when the visitor comes back to it
  test("every scene shows itself once and then waits at Your turn", async () => {
    requests.length = 0;
    await answered("/");
    const line = (n) => page.js(`(() => { const c = document.querySelectorAll('.cue')[${n}]; return [c.dataset.k, c.querySelector('p').textContent] })()`);
    const turned = (n) => page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'turn'`, 25000);
    const shown = [];
    for (let n = 0; n < JOBS.length; n++) {
      await scene(n);
      assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'demo'`, 6000), `${JOBS[n]}: Showing you how`);
      assert.equal((await line(n))[1], "Showing you how", JOBS[n]);
      assert.ok(await turned(n), `${JOBS[n]}: then Your turn`);
      shown.push((await line(n))[1]);
      assert.match(shown[n], /^Your turn\./, JOBS[n]);
    }
    for (let n = 0; n < JOBS.length; n++) {
      await scene(n);
      await page.wait(1500);
      assert.deepEqual(await line(n), ["turn", shown[n]], `${JOBS[n]}: it waits`);
    }
    assert.deepEqual(sounds(), [], "a scene showing itself asks for no sound");
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // the bar's run is sought, not waited for, so a busy machine can't change the answer
  test("the bar under Showing you how starts empty and runs, in all five scenes", async () => {
    await answered("/");
    // whether it is running, and the share of its track it fills at the start and half way
    const bar = (n) => page.js(`(() => { const u = document.querySelectorAll('.cue')[${n}].querySelector('u'), a = u.getAnimations()[0], state = a.playState;
      const at = (part) => { a.currentTime = a.effect.getTiming().duration * part; return Math.round(u.getBoundingClientRect().width / u.parentNode.getBoundingClientRect().width * 100) / 100 };
      return [state, at(0), at(0.5)] })()`);
    for (let n = 0; n < JOBS.length; n++) {
      await scene(n);
      assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'demo'`, 8000), `${JOBS[n]}: Showing you how`);
      assert.deepEqual(await bar(n), ["running", 0, 0.5], JOBS[n]);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // A finger that lands on a card may only be starting a scroll. The show then goes on to its own "Your turn", and only
  // a tap hands the card over. Each scene's card, and what the show itself leaves on it
  test("on a touch screen a swipe that starts on a card leaves the show running, and a tap takes over", async () => {
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await answered("/", { width: 390, height: 844 });
    await page.js(`window.pointers = []; document.addEventListener('pointerdown', (e) => pointers.push(e.pointerType), true)`);
    const finger = (type, ...touchPoints) => page.send("Input.dispatchTouchEvent", { type, touchPoints });
    const shadow = (id) => `document.querySelector('#${id}').shadowRoot`;
    // the middle of the part of the card that is on the screen
    const middle = (id) => page.js(`(() => { const r = ${shadow(id)}.querySelector('.z-card').getBoundingClientRect(), x = r.left + r.width / 2, y = (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2;
      return { x, y, on: document.elementFromPoint(x, y)?.id } })()`);
    const taken = (job) => page.js(`document.querySelector('[data-job=${job}]').classList.contains('mine')`);
    const SHOWS = [
      [1, "fix", `${shadow("fix")}.querySelector('[aria-pressed=true]')?.dataset.k === 'Shorter'`],
      [2, "callcard", `/Writing notes|Notes ready/.test(${shadow("callcard")}.querySelector('.z-card')?.textContent)`],
      [3, "askcard", `/Five teams go first/.test(${shadow("askcard")}.querySelector('.z-card')?.textContent)`],
      [4, "donecard", `/Created in your calendar/.test(${shadow("donecard")}.querySelector('.z-card')?.textContent)`],
    ];
    for (const [n, id, shown] of SHOWS) {
      const job = JOBS[n];
      await scene(n);
      assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'demo' && ${shadow(id)}.querySelector('.z-card')`, 8000), `${job}: the show has its card`);
      const { x, y, on } = await middle(id);
      assert.equal(on, id, `${job}: the finger lands on the card`);
      const before = await page.js("pointers.length = 0, scrollY");
      // drag the page up and rest before lifting, so that it does not fly on into the next scene
      await finger("touchStart", { x, y });
      for (let up = 10; up <= 120; up += 10) {
        await finger("touchMove", { x, y: y - up });
        await page.wait(16);
      }
      await page.wait(150);
      await finger("touchEnd");
      assert.deepEqual(await page.js("pointers"), ["touch"], `${job}: the card saw a finger land`);
      assert.ok(await page.until(`scrollY > ${before} + 50`, 3000), `${job}: and the page scrolled`);
      assert.equal(await taken(job), false, `${job}: a swipe is not a press`);
      assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'turn' && ${shown}`, 30000), `${job}: the show goes on to Your turn`);
      assert.match(await page.js(`document.querySelectorAll('.cue')[${n}].querySelector('p').textContent`), /^Your turn\./, job);

      const tapped = await middle(id);
      await finger("touchStart", { x: tapped.x, y: tapped.y });
      await finger("touchEnd");
      assert.ok(await page.until(`document.querySelector('[data-job=${job}]').classList.contains('mine')`, 3000), `${job}: a tap takes over`);
    }
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // A finger or a mouse that presses a card or the iPhone beside its buttons stops the show where it is. Safari sends a
  // click for a finger's tap only when the element under it listens itself, so those boxes carry an empty handler
  const lineOf = (n) => page.js(`document.querySelectorAll('.cue')[${n}].querySelector('p').textContent`);
  const spotOf = (expression) => page.js(`(() => { const e = ${expression}, r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, button: !!e.closest('button') } })()`);
  const shadowOf = (id) => `document.querySelector('#${id}').shadowRoot`;
  // [scene, the card's id, what tells that the show has put its card up and may be stopped]
  const TAPPED = [
    [1, "fix", `${shadowOf("fix")}.querySelector('.z-card')`],
    [2, "callcard", `${shadowOf("callcard")}.querySelector('.z-card .z-say, .z-card .z-m')`],
    // here the show has asked its question by itself, and the answer is still to come
    [3, "askcard", `/Finding the answer/.test(${shadowOf("askcard")}.querySelector('.z-card')?.textContent)`],
    [4, "donecard", `${shadowOf("donecard")}.querySelector('.z-card')`],
  ];

  for (const [name, size, finger] of [["a finger on a phone", { width: 390, height: 844 }, true], ["a mouse on a computer", { width: 1440, height: 900 }, false]]) {
    test(`${name} pressing a card beside its buttons stops the show with Your turn`, async () => {
      if (finger) await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      try {
        for (const [n, id, ready] of TAPPED) {
          await answered("/", size);
          await scene(n);
          assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'demo' && ${ready}`, 15000), `${id}: showing`);
          const header = `(${shadowOf(id)}.querySelector('.z-card .z-h b') || ${shadowOf(id)}.querySelector('.z-card .z-h time'))`;
          // a card opens over a few hundred milliseconds, and until it has, its own header is not under the finger
          assert.ok(await page.until(`(() => { const r = ${header}.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id === '${id}' })()`, 5000), `${id}: the card is open`);
          await page.wait(300); // it is still growing into its place for 260 ms
          const at = await spotOf(header);
          assert.equal(at.button, false, `${id}: the spot is beside the buttons`);
          if (finger) {
            await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] });
            await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          } else {
            for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
          }
          assert.ok(await page.until(`document.querySelectorAll('.cue')[${n}].dataset.k === 'turn'`, 3000), `${id}: the line turns`);
          const line = await lineOf(n);
          assert.match(line, /^Your turn\./, id);
          await page.wait(3000);
          assert.equal(await lineOf(n), line, `${id}: and it stays`);
        }
      } finally {
        await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
        await page.send("Emulation.clearDeviceMetricsOverride");
      }
      assert.deepEqual(page.problems, []);
    });
  }

  const PHONE_SIZE = { width: 390, height: 844 };
  const sectionIds = () => page.js("[...document.querySelectorAll('main section')].map((s) => s.id)");
  const wordsOut = () => page.js("document.querySelectorAll('.cap .in').length");
  const pillTop = () => page.js("Math.round((document.querySelector('.hero .pill').getBoundingClientRect().top + scrollY) * 10) / 10");

  test("on a phone the iPhone comes first and each job has a block of its own, and a turned phone gets the wide order back", async () => {
    await answered("/", PHONE_SIZE);
    assert.deepEqual(await sectionIds(), ["top", "iphone", "jobs", "agents", "price", "close"]);
    assert.equal(await page.js("document.querySelector('.more').getAttribute('href')"), "#iphone");
    assert.ok(await page.js("[...document.querySelectorAll('.list>li')].every((li, n) => ['A', 'P', 'DIV', 'DIV'].join() === [...li.children].filter((e) => e.tagName !== 'I').map((e) => e.tagName).join() && li.querySelector('.desk').dataset.job === li.querySelector('.cue').dataset.cue)"), "title, sentence, window, line");
    // the button that starts a voice also stops it: no Pause and no Sound switch stands on a phone
    assert.equal(await page.js("[...document.querySelectorAll('.stop, .snd')].filter((e) => e.offsetWidth).length"), 0);
    await page.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("document.querySelector('#jobs').previousElementSibling.id === 'top'", 4000), "turned");
    assert.deepEqual(await sectionIds(), ["top", "jobs", "agents", "iphone", "price", "close"]);
    assert.equal(await page.js("document.querySelector('.more').getAttribute('href')"), "#jobs");
    await page.send("Emulation.setDeviceMetricsOverride", { ...PHONE_SIZE, deviceScaleFactor: 1, mobile: true });
    assert.ok(await page.until("document.querySelector('#iphone').previousElementSibling.id === 'top'", 4000), "turned back");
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

  test("on a phone the wave falls into the first sentence by itself, and one button starts and stops the voice", async () => {
    await answered("/", PHONE_SIZE);
    requests.length = 0;
    assert.equal(await wordsOut(), 0, "it starts as a wave");
    const top = await pillTop();
    assert.ok(await page.until("document.querySelectorAll('.cap .in').length === 6", 10000), "the first sentence has fallen");
    await page.wait(600);
    assert.equal(await wordsOut(), 6, "and the rest stays a wave");
    assert.deepEqual(sounds().filter((url) => /_hero/.test(url)), [], "without sound");
    await press("#hb");
    assert.ok(await page.until("document.querySelectorAll('.cap .in').length < 6", 2000), "the words gather back");
    assert.ok(await page.until("document.querySelectorAll('.cap .in').length > 8", 10000), "and come again as they are heard");
    await press("#hb");
    await page.wait(1500);
    const said = await wordsOut();
    await page.wait(800);
    assert.equal(await wordsOut(), said, "after Stop the rest stays a wave");
    assert.ok(said < await page.js("document.querySelectorAll('.cap i').length"), "not all of it");
    assert.equal(await page.js("document.querySelector('#hb').textContent.trim()"), "Hear it");
    assert.equal(await pillTop(), top, "the pill has not moved");
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("with reduced motion on a phone the words come one by one while the voice plays", async () => {
    try {
      await reducedMotion(true);
      await answered("/", PHONE_SIZE);
      assert.equal(await wordsOut(), 6, "at rest, the first sentence");
      await press("#hb");
      await page.wait(900);
      const early = await wordsOut();
      await page.wait(2200);
      const later = await wordsOut();
      const all = await page.js("document.querySelectorAll('.cap i').length");
      assert.ok(early < later && later < all, `${early}, then ${later}, of ${all}`);
    } finally {
      await reducedMotion(false);
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  test("a language chosen under Say it leaves the first screen resting on its first sentence", async () => {
    await answered("/", PHONE_SIZE);
    await scene(0);
    await press(".cue[data-cue=dictation] .lb");
    await tap(".cue[data-cue=dictation] [data-l=de]");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    assert.ok(await page.until("document.querySelectorAll('.cap .in').length === 6", 10000), "six words of German");
    assert.match(await page.js("document.querySelector('.cap').textContent"), /^Hallo Mira, der Plan ist fertig\./);
    await page.send("Emulation.clearDeviceMetricsOverride");
    assert.deepEqual(page.problems, []);
  });

  // SPEC: a scene starts when 60% of its window is in view and stops only when it has left the screen
  test("on a phone Say it keeps showing itself while part of its window is still on the screen", async () => {
    await answered("/", { width: 390, height: 699 });
    await scene(0);
    const line = () => page.js("document.querySelector('.cue[data-cue=dictation]').dataset.k");
    assert.ok(await page.until("document.querySelector('.cue[data-cue=dictation]').dataset.k === 'demo'", 6000), "showing");
    // the lower two fifths of the window stay at the top of the screen
    await page.js("(() => { const r = document.querySelector('[data-job=dictation]').getBoundingClientRect(); window.scrollTo({ top: scrollY + r.top + r.height * 0.6, behavior: 'instant' }) })()");
    await page.wait(500);
    assert.equal(await line(), "demo", "still showing");
    assert.ok(await page.until("document.querySelector('.cue[data-cue=dictation]').dataset.k === 'turn'", 12000), "and it reaches its end");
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
