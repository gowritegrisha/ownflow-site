// The site's addresses. GitHub Pages answers /pricing and /pricing.html alike (no redirect between them), so links,
// canonical tags and the text copies use the short one, and the old one keeps working because the file stays where it
// is. The apps and the release script open some addresses of both kinds. Jekyll does not publish folders that start
// with "_", so this file is not on the site.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SITE = "https://ownflow.ai";
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");

// What GitHub Pages publishes: every file outside the folders that start with "_" or ".", the fonts, the pictures and
// PostHog's script. home.js is the old home page's, kept for visitors who still have that page; nothing builds it.
function published(rel = "") {
  return fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }).flatMap((entry) => {
    if (/^[._]/.test(entry.name) || (!rel && ["fonts", "assets", "third-party", "node_modules"].includes(entry.name))) return [];
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return published(name);
    return /\.(html|txt|xml|js)$/.test(entry.name) && name !== "home.js" ? [name] : [];
  });
}
const FILES = published();
const PAGES = FILES.filter((name) => name.endsWith(".html"));

// The file that answers an address, the way GitHub Pages does it: /pricing is pricing.html, / is index.html.
function answers(pathname) {
  const name = decodeURIComponent(pathname).replace(/^\//, "") || "index.html";
  const file = path.extname(name) ? name : `${name}.html`;
  return fs.existsSync(path.join(ROOT, file)) ? file : null;
}

// The address a visitor has for a page file.
const addressOf = (file) => `${SITE}/${file.replace(/\.html$/, "").replace(/^index$/, "")}`;

// Links in the page's markup, and its canonical tag. Comments and script bodies are not links.
const links = (file) =>
  [...read(file).replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/g, "").matchAll(/<(?:a|link)\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1]);

describe("the site's addresses", () => {
  test("no page, script or text copy gives an address that ends in .html", () => {
    // an address of this site written out, also inside a mail body; or a link, a meta value or a script's string
    const patterns = [
      /ownflow\.ai(?:\/|%2F)[\w./%-]*\.html\b/gi,
      /\b(?:href|src|action)="(?!https?:|mailto:)[^"]*\.html(?:[#?][^"]*)?"/g,
      /\burl=[\w./-]*\.html\b/g,
      /(["'`])(?:\.{0,2}\/)*[\w./-]*\.html(?:[#?][^"'`\n]*)?\1/g,
    ];
    const found = FILES.flatMap((file) =>
      patterns.flatMap((pattern) => [...read(file).matchAll(pattern)].map((m) => `${file}: ${m[0]}`))
    );
    assert.deepEqual([...new Set(found)], []);
  });

  test("every link of every page finds its page and its anchor, resolved from the page's short address", () => {
    const problems = [];
    let followed = 0;
    for (const page of PAGES) {
      for (const href of links(page)) {
        if (/^(mailto:|https?:(?!\/\/ownflow\.ai)|ownflow:)/.test(href)) continue;
        const url = new URL(href, addressOf(page));
        if (url.origin !== SITE) continue;
        followed += 1;
        const file = url.pathname.endsWith("/") && url.pathname !== "/" ? null : answers(url.pathname);
        if (!file) problems.push(`${page}: ${href} answers nothing`);
        else if (url.hash && file.endsWith(".html") && !read(file).includes(`id="${url.hash.slice(1)}"`))
          problems.push(`${page}: ${href} has no anchor`);
      }
    }
    assert.ok(followed > 200, `${followed} links followed`);
    assert.deepEqual(problems, []);
  });

  test("each canonical tag and sitemap entry is a short address that answers", () => {
    for (const page of PAGES) {
      const canonical = /<link rel="canonical" href="([^"]*)"/.exec(read(page))?.[1];
      if (!canonical) continue;
      // meeting.html is the old name of meetings.html and points there
      const own = page === "meeting.html" ? `${SITE}/meetings` : addressOf(page);
      assert.equal(canonical, own, page);
    }
    const listed = [...read("sitemap.xml").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.ok(listed.length >= 11, `${listed.length}`);
    for (const address of listed) {
      assert.doesNotMatch(address, /\.html$/, address);
      assert.ok(answers(new URL(address).pathname), address);
    }
  });

  // The released Mac and iPhone apps and the release script hold these, so they must go on answering as written here.
  test("the addresses the apps and the release script open still answer", () => {
    for (const address of [
      "/", "/privacy", "/terms", "/support", "/support.html", "/download.html", "/download.html#invite", "/pricing",
      "/pricing?plan=pro", "/account", "/billing/done", "/auth/callback", "/captcha",
    ]) {
      const url = new URL(address, SITE);
      const file = answers(url.pathname);
      assert.ok(file, address);
      if (url.hash) assert.ok(read(file).includes(`id="${url.hash.slice(1)}"`), address);
    }
  });
});
