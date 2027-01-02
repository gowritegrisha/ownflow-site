import {legacyHome} from "./legacy-home.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createSite } from "../_src/home/tools/serve-home.mjs";
import { HAVE_CHROME, launchChrome } from "./chrome.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const html = read("index.html");

test("current home builds from source and retains the live anchors and funnel", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "home-v8-"));
  try {
    execFileSync("python3", ["-I", path.join(root, "_src/home/build.py"), out]);
    for (const name of ["index.html", "home-v8.js", "home-v8.css"]) {
      assert.equal(read(name), fs.readFileSync(path.join(out, name), "utf8"), name);
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
  const values = (source, attr) => Array.from(source.matchAll(new RegExp(' '+attr+'="([^"]+)"', 'g')), m => m[1]);
  const old = legacyHome();
  const ids = values(html, "id");
  for (const id of values(old, "id")) assert.ok(ids.includes(id), id);
  for (const href of values(html, "href").filter(v => v.startsWith("#"))) assert.ok(ids.includes(href.slice(1)), href);
  assert.deepEqual(values(html, "data-cta-id").sort(), values(old, "data-cta-id").sort());
  assert.doesNotMatch(html, /noindex|home-header_download/);
  assert.match(html, /src="analytics.js"/);
  assert.doesNotMatch(read("home-v8.js"), /speechSynthesis|getUserMedia/);
});

test("current home plays each recording on demand", {skip: !HAVE_CHROME}, async t => {
  const server = createSite();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const chrome = await launchChrome("ownflow-v8-", ["--mute-audio", "--autoplay-policy=no-user-gesture-required"]);
  t.after(() => chrome.close());
  const { page } = chrome;
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "window.Audio = class extends Audio { constructor(src) { super(src); window.take = this; } }",
  });
  for (const [width, height] of [[1440,900], [1280,720], [390,844]]) {
    await page.send("Emulation.setDeviceMetricsOverride", {width, height, mobile: width === 390, deviceScaleFactor: 1});
    await page.open('http://127.0.0.1:'+server.address().port+'/');
    assert.equal(await page.js("document.documentElement.scrollWidth"), width);
    assert.equal(await page.js("document.querySelector('#price').dataset.plans"), "today");
    assert.equal(await page.js("document.querySelectorAll('[data-proof]').length"), 2);
    assert.equal(await page.js("getComputedStyle(document.querySelector('.proof-row')).display"), "flex");
    assert.equal(await page.js("!!window.take"), false);
    for (const lang of width === 1440 ? ["en","es","fr","de","ru"] : ["en"]) {
      await page.js('document.querySelector(".hero [data-l='+lang+']").click(); document.querySelector("#hb").click()');
      assert.ok(await page.until("window.take && !take.paused && take.currentTime > .05"), lang);
      assert.ok(await page.js('take.src.endsWith("/voice/'+lang+'_hero.m4a")'));
      await page.js('document.querySelector("#hb").click()');
      assert.ok(await page.js("take.paused"));
    }
    assert.deepEqual(page.problems, []);
  }
});

test("disk previews work without site scripts", {skip: !HAVE_CHROME}, async t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "home-preview-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const chrome = await launchChrome("ownflow-preview-", ["--mute-audio"]);
  t.after(() => chrome.close());
  const { page } = chrome;
  await page.send("Emulation.setEmulatedMedia", {features: [{name:"prefers-reduced-motion",value:"reduce"}]});
  const file = path.join(out, "home.html");
  execFileSync("python3", ["-I", path.join(root, "_src/home/build.py"), "--standalone", file]);
  const source = fs.readFileSync(file, "utf8");
  assert.equal(source.match(/data:audio\/mp4;base64,/g)?.length, 5);
  assert.doesNotMatch(source, /analytics\.js|<script src=|<img [^>]*src="(?!data:)/);
  for (const [width, height] of [[1440,900], [1280,720], [390,844]]) {
    const label = String(width);
    await page.send("Emulation.setDeviceMetricsOverride", {width, height, mobile: width === 390, deviceScaleFactor: 1});
    await page.open(pathToFileURL(file).href);
    assert.equal(await page.js("document.documentElement.scrollWidth"), width);
    if (width === 390) {
      assert.deepEqual(await page.js("Array.from([document.querySelector('.faq').getBoundingClientRect()], r => [r.left,r.right])[0]"), [18,372]);
      const centers = await page.js(`[...document.querySelectorAll('.site-footer h4,.site-footer li')]
        .map(e=>e.getBoundingClientRect().y+e.offsetHeight/2)`);
      assert.ok(Math.max(...centers) - Math.min(...centers) < 2);
    }
    await t.test(label + " switches every dictation tab including Chat", async () => {
      for (const kind of ["chat","email","list","note","prompt"]) {
        await page.js('document.querySelector("[data-kind='+kind+']").click()');
        assert.equal(await page.js('document.querySelector("[data-kind='+kind+']").ariaPressed'), "true");
        if (kind === "chat" && width > 600) {
          assert.ok(await page.js("document.querySelector('[data-app=chat] .example-context img').naturalWidth > 0"));
        }
      }
      assert.deepEqual(page.problems, []);
    });
    await t.test(label + " Record opens the meeting without a script error", async () => {
      await page.js(`{
        const pill=document.querySelector('[data-pill]');
        pill.querySelector('[data-action=fix]')?.click();
        pill.querySelector('[data-action=menu]')?.click();
        pill.querySelector('[data-action=rec]').click();
      }`);
      assert.ok(await page.js("Math.abs(document.querySelector('#meetings').getBoundingClientRect().top)<2"));
      assert.deepEqual(page.problems, []);
    });
    await t.test(label + " Rewrite uses four presets and supports Undo without collecting input", async () => {
      assert.deepEqual(await page.js("[...document.querySelectorAll('[data-tone]')].map(e=>e.textContent)"), ["Fix","Shorter","Formal","Friendly"]);
      assert.equal(await page.js("document.querySelectorAll('#rewrite input, #rewrite textarea').length"), 0);
      assert.ok(await page.js("!document.querySelector('.undo-edit').hidden"));
      await page.js("document.querySelector('.undo-edit').click()");
      assert.ok(await page.js("!document.querySelector('.replace').hidden"));
      await page.js("document.querySelector('.replace').click()");
      assert.ok(await page.js("!document.querySelector('.undo-edit').hidden"));
      assert.deepEqual(page.problems, []);
    });
    await t.test(label + " call questions and Mail draft", async () => {
      assert.deepEqual(await page.js(`[...document.querySelectorAll('#ask .answer small')].map(e=>e.textContent)`), Array(4).fill("From this call"));
      assert.deepEqual(await page.js("[...document.querySelectorAll('#coding .request > *')].map(e=>e.textContent)"), ["You","How would I do this?"]);
      assert.equal(await page.js("document.querySelectorAll('#agents .choices li').length"), 3);
      await page.js("document.querySelector('.approval button').click()");
      assert.ok(await page.js("document.querySelector('#agents dialog').open"));
      await page.js("document.querySelector('#agents dialog button').click()");
      assert.deepEqual(page.problems, []);
    });
  }
});
