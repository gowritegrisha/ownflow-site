// The meeting bot page (bot.html, served at ownflow.ai/bot) and the processor terms that list Recall.ai.
// Static rules on the committed files, then the page in headless Chrome.
// Jekyll does not publish folders that start with "_", so this file is not on the site.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const html = read("bot.html");
const dpa = read("dpa.html");

// every start tag with its attributes, comments left out
const tagsOf = (source) =>
  [...source.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^<>"'])*)>/gi)].map(
    ([, name, rest]) => ({
      name: name.toLowerCase(),
      attrs: Object.fromEntries([...rest.matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*"([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""])),
    })
  );
const tags = tagsOf(html);
const meta = (key, value) => tags.find((t) => t.name === "meta" && t.attrs[key] === value)?.attrs.content;
// the page's words, with tags removed and spaces collapsed
const textOf = (source) =>
  source
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const main = textOf(html.match(/<main[\s\S]*<\/main>/)[0]);
// Recall.ai's row in the processor terms' sub-processor table
const RECALL_ROW = /<tr>\s*<th scope="row"><span class="cell-label">Provider<\/span><span class="cell-value">Recall\.ai<\/span>[^]*?<\/tr>/;
const block = (source, tag) => source.match(new RegExp(`<${tag}[\\s\\S]*</${tag}>`))[0];

describe("the bot page's file", () => {
  test("bot.html sits at the root, so GitHub Pages serves it at /bot", () => {
    assert.ok(fs.existsSync(path.join(ROOT, "bot.html")));
    assert.ok(!fs.existsSync(path.join(ROOT, "bot")), "a bot/ folder would take /bot");
    assert.equal(tags.find((t) => t.name === "link" && t.attrs.rel === "canonical").attrs.href, "https://ownflow.ai/bot.html");
    assert.equal(meta("property", "og:url"), "https://ownflow.ai/bot.html");
  });

  test("title and description, the same in the share tags", () => {
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.equal(title, "The Ownflow notetaker in your call");
    const description = meta("name", "description");
    assert.ok(description.length > 60);
    for (const value of [meta("property", "og:title"), meta("name", "twitter:title")]) assert.equal(value, title);
    for (const value of [meta("property", "og:description"), meta("name", "twitter:description")]) assert.equal(value, description);
  });

  test("the same header and footer as the processor terms", () => {
    assert.equal(block(html, "header").replace("bot-header_download", "dpa-header_download"), block(dpa, "header"));
    assert.equal(block(html, "footer"), block(dpa, "footer"));
  });

  test("the same scripts as the other legal pages, so no more analytics than they load", () => {
    const scripts = (source) => tagsOf(source).filter((t) => t.name === "script").map((t) => t.attrs.src);
    assert.deepEqual(scripts(html), ["site.js", "analytics.js"]);
    assert.deepEqual(scripts(html), scripts(dpa));
    assert.doesNotMatch(html, /posthog|gtag|googletagmanager|<iframe|<form|<input/i);
  });

  test("nothing is loaded from another host, and every local link resolves", () => {
    const ids = new Set(tags.map((t) => t.attrs.id).filter(Boolean));
    for (const t of tags) {
      if (t.attrs.src !== undefined) assert.doesNotMatch(t.attrs.src, /^(https?:)?\/\/|^data:/, `<${t.name} src>`);
      if (t.name === "link" && t.attrs.rel !== "canonical") assert.doesNotMatch(t.attrs.href, /^(https?:)?\/\//, `<link ${t.attrs.rel}>`);
    }
    const targets = tags.flatMap((t) => [t.attrs.href, t.attrs.src]).filter((v) => v !== undefined && !/^(https?:|mailto:)/.test(v));
    for (const target of targets) {
      assert.ok(target !== "" && target !== "#" && !target.startsWith("/"), `"${target}": a real, relative target`);
      const [file, anchor] = target.split("#");
      if (!file) assert.ok(ids.has(anchor), `${target}: no such id`);
      else {
        assert.ok(fs.existsSync(path.join(ROOT, file)), `${target}: no such file`);
        if (anchor) assert.match(read(file), new RegExp(`id="${anchor}"`), `${target}: no such id in ${file}`);
      }
    }
  });
});

describe("what the bot page tells the people in the call", () => {
  test("who decides: the person who sent the bot, with Ownflow as their processor under the processor terms", () => {
    assert.match(main, /sent the bot because they can't be in the call/);
    assert.match(main, /they, or the organisation they sent the bot for, are the controller of your data/);
    assert.match(main, /Ownflow processes it only for them, under Ownflow's processor terms/);
    assert.ok(tags.some((t) => t.name === "a" && t.attrs.href === "dpa.html"));
  });

  test("the bot's commands, in the forms the bot accepts", () => {
    for (const word of ["ok", "okay", "ок", "окей", "Ownflow, leave", "Ownflow, уйди"]) {
      assert.ok(html.includes(`>${word}</strong>`), `${word} is shown`);
    }
    assert.match(main, /transcribes nothing until someone in the call replies ok in the chat, as a message on its own/);
    assert.match(main, /Saying it out loud doesn't work/);
  });

  test("what Ownflow, leave does", () => {
    assert.match(main, /Anyone in the call can stop the bot at any time, before or after the "ok"/);
    assert.match(main, /leaves the call and deletes the text it noted in this call straight away/);
    assert.match(main, /backups can still hold deleted text/);
  });

  test("the providers and their regions", () => {
    assert.match(main, /Recall\.ai runs the bot in Google Meet, from its EU region in Frankfurt/);
    assert.match(main, /Deepgram turns the audio into text on its EU host/);
    assert.match(main, /drafts the notes with Groq, in the United States/);
  });

  test("the text is kept for the sender only, and there is a contact", () => {
    assert.match(main, /kept in the Ownflow account of the person who sent the bot, for that person only/);
    assert.ok(tags.some((t) => t.name === "a" && t.attrs.href === "mailto:support@ownflow.ai"));
  });

  test("nothing claims that the bot keeps no audio", () => {
    // the bot's parts of the processor terms: the paragraph about the bot and Recall.ai's row
    const dpaBot = [...dpa.matchAll(/<p>[^<]*meeting bot[^]*?<\/p>|<tr>\s*<th scope="row"><span class="cell-label">Provider<\/span><span class="cell-value">Recall\.ai<\/span>[^]*?<\/tr>/g)].map((m) => textOf(m[0]));
    assert.ok(dpaBot.length >= 3, "the bot's parts of dpa.html");
    for (const source of [main, ...dpaBot]) {
      assert.doesNotMatch(source, /keeps? no audio|no audio (is )?(kept|stored)|(doesn't|does not|never) (keep|store|record) (the )?(audio|recordings?)|deletes? the audio/i);
    }
  });
});

describe("the processor terms list Recall.ai", () => {
  const row = dpa.match(RECALL_ROW)?.[0] ?? "";

  test("a new version that says what changed", () => {
    assert.match(dpa, /<p>Version 2026-12-11\.1\./);
    assert.match(dpa, /What changed in this version: [^<]*Recall\.ai joins the sub-processors, for the bot only\./);
  });

  test("Recall.ai's row claims no DPA and no standard contractual clauses", () => {
    assert.ok(row, "a Recall.ai row");
    assert.match(row, /EU region, in Frankfurt/);
    assert.match(row, /no data processing addendum with Recall\.ai yet, so no standard contractual clauses are in place with it/);
    assert.match(dpa, /no such clauses with Deepgram or Recall\.ai/);
  });

  test("the 14-day notice for a new provider is still promised", () => {
    assert.match(dpa, /adds it to this list with a new version of these terms, at least 14 days ahead/);
  });

  test("the terms link the bot page", () => {
    assert.ok(tagsOf(dpa).some((t) => t.name === "a" && t.attrs.href === "bot.html"));
  });
});

describe("the bot page is findable", () => {
  test("in sitemap.xml and llms.txt, next to the other legal pages", () => {
    assert.match(read("sitemap.xml"), /<loc>https:\/\/ownflow\.ai\/bot\.html<\/loc>/);
    assert.match(read("llms.txt"), /\(https:\/\/ownflow\.ai\/bot\.html\)/);
  });
});

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

describe("the bot page in Chrome", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let server;
  let base;
  let chrome;
  const requests = [];

  before(async () => {
    server = http.createServer((req, res) => {
      let name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
      // GitHub Pages serves /bot from bot.html
      if (!path.extname(name) && fs.existsSync(path.join(ROOT, `${name}.html`))) name = `${name}.html`;
      const file = path.join(ROOT, path.normalize(`/${name}`));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-bot-chrome-");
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

  for (const width of [1440, 390]) {
    test(`at ${width} px: it loads only its own files, fits the width and logs no errors`, async () => {
      const { page } = chrome;
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
      requests.length = 0;
      page.problems.length = 0;
      await page.open(`${base}/bot`);
      assert.equal(await page.js("document.querySelector('h1').textContent"), "The Ownflow notetaker in your call");
      assert.ok(await page.js("document.fonts.ready.then(() => true)"));
      assert.deepEqual(requests.filter((url) => !url.startsWith(`${base}/`) && !url.startsWith("data:")), []);
      assert.ok(await page.js("document.documentElement.scrollWidth <= window.innerWidth"), "no sideways scroll");
      assert.deepEqual(page.problems, []);
    });
  }
});
