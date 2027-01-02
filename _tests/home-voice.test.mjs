import {legacyHome} from "./legacy-home.mjs";
// Cached v7 playback. Current recordings are exercised in home-v8.test.mjs.
// The phone's hero on the home page (600 px and narrower): one line of words and sound through the pill, playback that
// goes on from the word on screen, and the one glide to the draft and the story after a recording ends by itself.
// Headless Chrome; _src/home/tools/check-voice.mjs looks at the same page in Chrome and WebKit.
// Jekyll does not publish folders that start with "_", so this file is not on the site.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createSite } from "../_src/home/tools/serve-home.mjs";
import { CHROME, HAVE_CHROME, launchChrome } from "./chrome.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const CONSENT = Number(read("analytics.js").match(/CONSENT_VERSION = (\d+)/)[1]);
// when analytics.js counts a section: in the upper part of the window
const SECTION_MARGIN = read("analytics.js").match(/rootMargin: "([^"]+)"/)[1];
const WATCH_SECTIONS = `window.__counted = []; const __io = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { __io.unobserve(e.target); __counted.push(e.target.id) } }), { rootMargin: '${SECTION_MARGIN}' });
  document.querySelectorAll('section[data-section-view][id]').forEach((s) => __io.observe(s)); 0`;
const SIZES = [[320, 568], [390, 699], [430, 780], [600, 900]];
const LANGS = ["en", "es", "fr", "de", "ru"];
const VOICES = JSON.parse(read("_src/home/voice.json"));
const sentence = (l) => VOICES[`${l}_hero`].w.map(([word]) => word).join(" ");
const WORDS = {
  en: { play: "Play", pause: "Pause", resume: "Resume", see: "See the demo", fail: "Audio unavailable." },
  es: { play: "Reproducir", pause: "Pausa", resume: "Seguir", see: "Ver la demo", fail: "Audio no disponible." },
};
const HIDDEN = `Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`;

describe("the phone's hero", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let server;
  let base;
  let chrome;
  let page;
  let userAgent;
  const requests = [];

  before(async () => {
    server = createSite(ROOT, legacyHome());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await launchChrome("ownflow-voice-chrome-", ["--mute-audio"]);
    page = chrome.page;
    page.listeners.add((msg) => {
      if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
    });
    await page.send("Network.enable");
    ({ userAgent } = await page.send("Browser.getVersion"));
    // a visitor who has already answered the banner, so that nothing sits over the page
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try { localStorage.setItem('ownflow_analytics_consent', JSON.stringify({ choice: 'denied', version: ${CONSENT}, saved_at: new Date().toISOString() })) } catch {}`,
    });
  });

  after(async () => {
    await chrome?.close();
    server?.closeAllConnections();
    server?.close();
  });

  const open = async ({ width = 390, height = 699, phone = width <= 600, accept = "en-US,en", reduced = false, query = "", init = "" } = {}) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: phone });
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: phone, ...(phone ? { maxTouchPoints: 5 } : {}) });
    await page.send("Emulation.setUserAgentOverride", { userAgent: phone ? "Mozilla/5.0 (iPhone) Safari" : userAgent, acceptLanguage: accept });
    await page.send("Emulation.setEmulatedMedia", { features: reduced ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] });
    await page.open("about:blank");
    const added = init ? await page.send("Page.addScriptToEvaluateOnNewDocument", { source: init }) : null;
    await page.open(`${base}/${query}`);
    if (added) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: added.identifier });
    await page.js("document.fonts.ready.then(() => 0)");
  };

  const hero = () => page.js("({ ...window.__hero })");
  const until = async (condition, timeout = 8000, what = condition) => assert.ok(await page.until(condition, timeout), what);
  const at = (expression) => page.js(`(() => { const r = (${expression}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
  const touch = async (spot) => {
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [spot] });
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const tap = async (selector) => touch(await at(`document.querySelector(${JSON.stringify(selector)})`));
  const choose = async (l) => {
    await tap(".hero .lb");
    await tap(`.hero .lm [data-l=${l}]`);
  };
  const press = () => tap("#hb");
  const audio = () => page.js("(() => { const a = V.el(); return a && { paused: a.paused, t: a.currentTime, ended: a.ended, src: a.src.split('/').pop() } })()");
  // sound: the recording's own time moves on, which a seek alone does not show
  const heard = async () => {
    await until("V.el() && !V.el().paused && V.el().readyState >= 2", 8000, "the recording plays");
    await page.js("window.__from = V.el().currentTime");
    await until("!V.el().paused && V.el().currentTime > __from + 0.03", 8000, "and moves on");
  };
  const fast = () => page.js("V.el().playbackRate = 4");
  const glided = (n = 1) => until(`__hero.glides === ${n} && !__hero.flying`, 20000, `glide ${n} landed`);
  const storyTop = () => page.js("Math.round(document.querySelector('.story').getBoundingClientRect().top + scrollY)");
  const y = () => page.js("Math.round(scrollY)");
  const scene = () =>
    page.js(`(() => { const s = document.querySelector('.story'), r = s.querySelector('.stg > div').shadowRoot;
      return { draft: s.classList.contains('draft'), shown: !!r.querySelector('.dsay').offsetWidth, text: r.querySelector('.dsay p').textContent,
        named: getComputedStyle(document.querySelector('.earlier')).visibility === 'visible', line: document.querySelector('.tell li span').textContent, t: window.__story.t } })()`);

  // what the canvas really paints, against the pill's outline
  const paint = () =>
    page.js(`(() => { const c = document.querySelector('#rib'), o = c.getBoundingClientRect(), p = document.querySelector('.hero .pill').getBoundingClientRect(), d = c.width / o.width;
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, l = p.left - o.left, r = p.right - o.left, t = p.top - o.top, b = p.bottom - o.top, R = p.height / 2;
      const out = { under: 0, white: 0, gold: 0, goldLeft: 0, whiteRight: 0, nearWords: 1e9, nearBars: 1e9 };
      for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (px[k + 3] < 40) continue;
        const X = (i + .5) / d, Y = (j + .5) / d, dx = Math.max(l + R - X, 0, X - (r - R)), dy = Math.max(t + R - Y, 0, Y - (b - R));
        const out_ = dx || dy ? Math.hypot(dx, dy) - R : -Math.min(Y - t, b - Y, X - l, r - X);
        if (out_ < -1) { out.under++; continue }
        const gold = px[k] > 220 && px[k] - px[k + 2] > 40, white = px[k] > 225 && px[k + 1] > 225 && px[k + 2] > 225, left = X < (l + r) / 2;
        if (gold) { if (left) out.goldLeft++; else { out.gold++; out.nearBars = Math.min(out.nearBars, out_) } }
        if (white) { if (!left) out.whiteRight++; else { out.white++; out.nearWords = Math.min(out.nearWords, out_) } } }
      return out })()`);

  test("the pill is 178 × 56 on a band 132 px high, with a flag, six bars and a round 44 px Play", async () => {
    for (const [width, height] of SIZES) {
      await open({ width, height });
      const size = `${width}x${height}`;
      const m = await page.js(`(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), pill = box('.hero .pill'), band = box('.hero .flow'), play = box('#hb'), lang = box('.hero .lng');
        const hit = (x, y) => { const e = document.elementFromPoint(x, y); return e?.closest('#hb, .lb, #wave, .pill')?.id || e?.closest('#hb, .lb, #wave, .pill')?.className };
        const mid = band.top + band.height / 2;
        return { pill: [pill.width, pill.height].map(Math.round), band: [band.width, band.height].map(Math.round), play: [play.width, play.height].map(Math.round), lang: [lang.width, lang.height].map(Math.round),
          off: [pill.left + pill.width / 2 - (band.left + band.width / 2), pill.top + pill.height / 2 - mid].map((v) => Math.abs(v) <= .5),
          bars: [...document.querySelectorAll('.hero .pill .mt i')].filter((e) => e.offsetWidth).length,
          order: ['.mt', '.lng', '.hb'].map((q) => box('.hero .pill ' + q).left),
          hits: [hit(play.left + 22, play.top + 22), hit(play.left + 2, play.top + 22), hit(play.right - 2, play.top + 22), hit(lang.left + 28, lang.top + 22), hit(pill.left / 2, mid), hit((pill.right + band.right) / 2, mid)],
          radius: getComputedStyle(document.querySelector('#hb')).borderRadius, name: document.querySelector('#hb').getAttribute('aria-label'), words: document.querySelector('#hb').innerText.trim(),
          langName: document.querySelector('.hero .lb').innerText.trim(), flag: document.querySelector('.hero .lb .fl').dataset.f, langLabel: document.querySelector('.hero .lb').getAttribute('aria-label'),
          first: pill.bottom <= innerHeight, over: document.documentElement.scrollWidth - innerWidth, still: getComputedStyle(document.querySelector('.hero .sv')).display } })()`);
      assert.deepEqual(m.pill, [178, 56], size);
      assert.deepEqual(m.band, [width, 132], size);
      assert.deepEqual([m.play, m.lang, m.bars, m.radius], [[44, 44], [56, 44], 6, "22px"], size);
      assert.deepEqual(m.off, [true, true], `${size}: the pill lies over the middle of the band`);
      assert.ok(m.order[0] < m.order[1] && m.order[1] < m.order[2], `${size}: bars, flag, Play`);
      assert.deepEqual(m.hits, ["hb", "hb", "hb", "lb", "wave", "wave"], `${size}: each target takes its own taps`);
      assert.deepEqual([m.name, m.words, m.langName, m.flag, m.langLabel], ["Play", "", "", "🇺🇸", "Language of the voice: English"], size);
      assert.deepEqual([m.first, m.over <= 0, m.still], [true, true, "none"], size);
    }
    assert.deepEqual(page.problems, []);
  });

  test("words leave the pill's left end and bars come in at its right; nothing is painted under it", async () => {
    for (const [width, height] of SIZES) {
      for (const l of LANGS) {
        // the clock is held, so this is the first picture the page draws
        await open({ width, height, accept: `${l},en`, init: "window.requestAnimationFrame = () => 0" });
        const what = `${width} ${l}`;
        const shown = (await hero()).shown;
        assert.match(shown, /(Mira|Мира),/, `${what}: a readable fragment at first: "${shown}"`);
        const p = await paint();
        assert.deepEqual([p.under, p.goldLeft, p.whiteRight], [0, 0, 0], `${what}: ${JSON.stringify(p)}`);
        assert.ok(p.white > 60 && p.gold > 60, `${what}: words and bars are there: ${JSON.stringify(p)}`);
        // the first picture rests just after a comma and its space, so the words may stand a space short of the pill
        assert.ok(p.nearWords <= 6 && p.nearBars <= 3, `${what}: both reach the pill: ${JSON.stringify(p)}`);
      }
    }
    assert.deepEqual(page.problems, []);
  });

  test("the words move in silence; a tap on them holds them, and they stand still offscreen and in a hidden tab", async () => {
    requests.length = 0;
    await open();
    const a = await hero();
    await page.wait(1000);
    const b = await hero();
    assert.ok(b.T - a.T > 0.7 && b.T - a.T < 1.3, `the clock runs: ${a.T} then ${b.T}`);
    assert.equal(await y(), 0, "and never scrolls");
    const left = { x: 20, y: (await at("document.querySelector('#wave')")).y };
    await touch(left);
    await page.wait(100);
    const held = (await hero()).T;
    await page.wait(500);
    assert.equal((await hero()).T, held, "held by a tap");
    assert.equal(await page.js("document.querySelector('#wave').getAttribute('aria-label')"), "Move the words again");
    await touch(left);
    await page.wait(400);
    assert.ok((await hero()).T > held, "and let go by the next");

    await page.js("window.scrollTo({ top: 1600, behavior: 'instant' })");
    await page.wait(300);
    const away = (await hero()).T;
    await page.wait(600);
    assert.equal((await hero()).T, away, "offscreen");
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    await page.wait(300);
    assert.ok((await hero()).T > away, "and on again");
    await page.js(HIDDEN);
    await page.wait(100);
    const hidden = (await hero()).T;
    await page.wait(500);
    assert.equal((await hero()).T, hidden, "hidden tab");
    assert.deepEqual(requests.filter((url) => url.endsWith(".m4a")), [], "no recording is asked for");
    assert.deepEqual(page.problems, []);
  });

  test("Play goes on from the word on screen, at several places and in five languages", async () => {
    for (const [l, place] of [["en", 0.9], ["en", 2.6], ["en", 4.4], ["en", "late"], ["es", 2], ["fr", 2], ["de", 2], ["ru", 2]]) {
      await open({ accept: `${l},en` });
      const len = VOICES[`${l}_hero`].len;
      const from = place === "late" ? len - 0.9 : place;
      await until(`__hero.tau >= ${from} && __hero.tau < ${from + 0.4}`, 15000, `${l} at ${place}: the words get there`);
      await press();
      await heard();
      const [{ tau, state, armed }, a] = [await hero(), await audio()];
      assert.deepEqual([state, armed, a.src], ["playing", true, `${l}_hero.m4a`], `${l} at ${place}`);
      assert.ok(a.t >= from - 0.1 && a.t < from + 1.2, `${l} at ${place}: the sound is at ${a.t.toFixed(2)} s, the words were at ${from}`);
      assert.ok(Math.abs(tau - a.t) < 0.25, `${l} at ${place}: the words follow the sound: ${tau.toFixed(2)} and ${a.t.toFixed(2)}`);
    }
    assert.deepEqual(page.problems, []);
  });

  test("Pause holds words and sound, Resume goes on in place, and the end still moves the page once", async () => {
    await open();
    await press();
    await heard();
    await page.wait(700);
    assert.equal(await page.js("document.querySelector('#hb').getAttribute('aria-label')"), "Pause");
    await press();
    await page.wait(100);
    const [a, t, picture] = [await hero(), (await audio()).t, await page.js("document.querySelector('#rib').toDataURL()")];
    assert.deepEqual([a.state, (await audio()).paused], ["paused", true]);
    await page.wait(700);
    assert.deepEqual([(await hero()).T, (await audio()).t], [a.T, t], "both stand");
    assert.equal(await page.js("document.querySelector('#rib').toDataURL()"), picture);
    assert.equal(await page.js("document.querySelector('#hb').getAttribute('aria-label')"), "Resume");
    await press();
    await heard();
    const b = await audio();
    assert.ok(b.t >= t - 0.05 && b.t < t + 0.8, `from ${t.toFixed(2)} on, not again: ${b.t.toFixed(2)}`);
    assert.equal((await hero()).armed, true);
    await fast();
    await glided();
    assert.equal(await y(), await storyTop());
    assert.equal((await hero()).glides, 1);
    assert.deepEqual(page.problems, []);
  });

  test("when a recording ends by itself the page glides once to the draft, then shows the earlier call there", async () => {
    for (const [width, height, phone = true] of [...SIZES, [320, 568, false]]) {
      await open({ width, height, phone });
      assert.equal(await page.js("document.querySelector('.hero .btn.phn').offsetWidth > 0"), phone);
      // The narrow Mac has an extra requirements line. The glide rounds a fractional
      // boundary up so no strip of the hero stays above the story.
      const landing = phone ? storyTop : () => page.js("Math.ceil(document.querySelector('.story').getBoundingClientRect().top + scrollY)");
      await until("__hero.tau >= 2 && __hero.tau < 2.5", 15000);
      if (phone) await press();
      else {
        const spot = { ...await at("document.querySelector('#hb')"), button: "left", clickCount: 1 };
        for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...spot });
      }
      await heard();
      await page.js(`window.__frames = []; window.__beat = {}; (function f() { __frames.push([performance.now(), scrollY, __hero.flying]); if (__frames.length < 1500) requestAnimationFrame(f) })();
        new MutationObserver(() => { const d = document.querySelector('.story').classList.contains('draft'); if (d && !__beat.on) __beat.on = performance.now(); if (!d && __beat.on && !__beat.off) __beat.off = performance.now() })
          .observe(document.querySelector('.story'), { attributes: true }); 0`);
      await page.js(WATCH_SECTIONS);
      await fast();
      await glided();
      const size = `${phone ? "phone" : "Mac"} ${width}x${height}`;
      assert.equal(await y(), await landing(), size);
      const draft = await scene();
      assert.deepEqual([draft.draft, draft.shown, draft.text, draft.line], [true, true, sentence("en"), "Your words become a draft."], size);
      const move = await page.js("(() => { const m = __frames.filter((f) => f[2]); const s = m.map((f) => f[1]); return { ms: m.at(-1)[0] - m[0][0], one: s.every((v, i) => !i || v >= s[i - 1]), far: s.at(-1) - s[0] } })()");
      assert.ok(move.ms > 450 && move.ms < 850 && move.one, `${size}: one glide of about 600 ms: ${JSON.stringify(move)}`);
      await until("__beat.off", 6000, `${size}: the draft goes`);
      const ms = await page.js("__beat.off - __beat.on");
      assert.ok(ms > 2600 && ms < 3400, `${size}: the glide and a reading beat of 2.2 s: ${Math.round(ms)} ms`);
      await page.wait(700);
      const call = await scene();
      assert.deepEqual([call.draft, call.named, call.line], [false, true, "Your iPhone writes down who said what."], size);
      assert.ok(call.t > 0.3, `${size}: the story starts: ${call.t}`);
      assert.equal(await y(), await landing(), `${size}: in the same place`);
      // the move ends on the story and reaches no other section; the iPhone, below, keeps the one time it shows itself
      assert.deepEqual(await page.js("__counted"), ["top", "jobs"], size);
      assert.equal(await page.js("document.querySelector('#pnow').dataset.k"), "wait", size);
    }
    assert.deepEqual(page.problems, []);
  });

  // the first screen is taller than a short window and can end between two pixels; a scroll stops on a whole one
  test("the move leaves none of the first screen above the story", async () => {
    await open({ init: "addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>.hero{min-height:700.3px!important}</style>'))" });
    assert.equal(await page.js("document.querySelector('.hero').getBoundingClientRect().height.toFixed(1)"), "700.3");
    await until("__hero.tau >= 2 && __hero.tau < 2.5", 15000);
    await press();
    await heard();
    await fast();
    await glided();
    const top = await page.js("document.querySelector('.story').getBoundingClientRect().top");
    assert.ok(top <= 0 && top > -1.5, `the story starts at ${top} px of the window`);
    assert.deepEqual(page.problems, []);
  });

  test("an ordinary scroll reaches the call with no draft, and the iPhone below still shows itself once", async () => {
    await open();
    await page.js(WATCH_SECTIONS);
    // one screen of scrolling is enough: the story stands right under the first screen
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 195, y: 500, deltaX: 0, deltaY: 699 });
    await until("window.__story.t > 0.5", 8000, "the story plays");
    const call = await scene();
    assert.deepEqual([call.draft, call.named, call.line], [false, false, "Your iPhone writes down who said what."]);
    assert.deepEqual(await page.js("__counted"), ["top", "jobs"]);
    await page.js("document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' })");
    await until("document.querySelector('#pnow').dataset.k === 'demo'", 5000, "the keyboard shows itself");
    assert.deepEqual(await page.js("__counted"), ["top", "jobs", "iphone"]);
    assert.deepEqual(page.problems, []);
  });

  test("a tap ends the reading beat early", async () => {
    await open();
    await press();
    await heard();
    await fast();
    await glided();
    assert.equal((await scene()).draft, true);
    await tap(".stg");
    await page.wait(200);
    const now = await scene();
    assert.deepEqual([now.draft, now.named], [false, true]);
    assert.deepEqual(page.problems, []);
  });

  const KINDS = {
    "a tap elsewhere": () => tap(".hero h1"),
    wheel: () => page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 60, y: 300, deltaX: 0, deltaY: 60 }),
    // with no behaviour named it takes the page's own smooth scrolling, as a scroll with no touch or key can
    "a scroll": () => page.js("window.scrollBy(0, 40)"),
    "a key": () => page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }),
    blur: () => page.js("dispatchEvent(new Event('blur'))"),
    "a hidden tab": () => page.js(HIDDEN),
    "a link on the page": () => page.js("location.hash = '#top'"),
    "a language": () => choose("fr"),
  };

  test("what the visitor does while it plays cancels the move", async () => {
    for (const [kind, act] of Object.entries(KINDS)) {
      await open();
      await press();
      await heard();
      await act();
      await page.wait(500);
      const stood = await y();
      if ((await hero()).state === "playing") await fast();
      await until("__hero.state !== 'playing'", 12000, `${kind}: the sound is over or held`);
      await page.wait(900);
      const h = await hero();
      assert.deepEqual([h.glides, (await scene()).draft, await y()], [0, false, stood], kind);
      assert.equal(h.state, { "a hidden tab": "paused" }[kind] || "silent", kind);
    }
    assert.deepEqual(page.problems, []);
  });

  test("a touch, the wheel, a key or a scroll during the glide stops it where it is, for good", async () => {
    for (const kind of ["a tap elsewhere", "wheel", "a key", "a scroll"]) {
      await open();
      await press();
      await heard();
      await fast();
      const top = await storyTop();
      await until("__hero.flying && scrollY > 60", 15000, `${kind}: under way`);
      if (kind === "a tap elsewhere") await touch({ x: 8, y: 300 });
      else await KINDS[kind]();
      await page.wait(300);
      const stood = await y();
      await page.wait(900);
      const h = await hero();
      assert.deepEqual([h.flying, h.glides, (await scene()).draft, await y()], [false, 1, false, stood], kind);
      assert.ok(stood > 0 && stood < top, `${kind}: stopped on the way, at ${stood} of ${top}`);
    }
    assert.deepEqual(page.problems, []);
  });

  const failed = () => page.js(`(() => ({ state: __hero.state, fail: document.querySelector('#fail').hidden ? '' : document.querySelector('#fail').textContent.trim(), see: document.querySelector('#see').hidden ? '' : document.querySelector('#see').textContent, glides: __hero.glides, y: Math.round(scrollY) }))()`);

  test("a refused, stalled or cut-short recording never moves the page, and says so", async () => {
    const message = { state: "failed", fail: "Audio unavailable.", see: "See the demo", glides: 0, y: 0 };
    await open({ init: "HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('no', 'NotAllowedError'))" });
    await press();
    await until("__hero.state === 'failed'", 4000, "refused");
    assert.deepEqual(await failed(), message);
    const words = (await hero()).T;
    await page.wait(500);
    assert.ok((await hero()).T > words, "the silent words go on");
    await tap("#see");
    await page.wait(300);
    assert.equal(await y(), await storyTop(), "the link reaches the story");

    await open({ init: "HTMLMediaElement.prototype.play = () => Promise.resolve()" });
    await press();
    await page.wait(4200);
    assert.equal((await hero()).state, "playing", "five seconds are not over");
    await until("__hero.state === 'failed'", 3000, "stalled");
    assert.deepEqual(await failed(), message);

    await open();
    await press();
    await heard();
    await page.js("V.el().dispatchEvent(new Event('ended'))");
    await page.wait(900);
    assert.deepEqual(await failed(), message, "an end that comes before the recording's end");
    await press();
    await heard();
    assert.deepEqual([(await hero()).armed, (await failed()).fail], [true, ""], "a new press is a new attempt");
    assert.deepEqual(page.problems, []);
  });

  test("a pause from outside keeps the place and drops the move; a replay plays on a new element and moves again", async () => {
    await open();
    await press();
    await heard();
    await page.js("V.el().pause()");
    await page.wait(400);
    let h = await hero();
    assert.deepEqual([h.state, h.armed], ["paused", false], "a headset button");
    await press();
    await heard();
    await page.js("window.__first = V.el()");
    await fast();
    await glided();
    await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
    await page.wait(500);
    const from = (await hero()).tau;
    await press();
    await heard();
    assert.equal(await page.js("V.el() !== __first && __first.paused"), true, "an element that has never played");
    const a = await audio();
    assert.ok(a.t >= from - 0.1 && a.t < from + 1.2, `from the word on screen, ${from.toFixed(2)}: ${a.t.toFixed(2)}`);
    await fast();
    await glided(2);
    assert.equal(await y(), await storyTop());
    assert.deepEqual(page.problems, []);
  });

  // a phone takes the whole list: the first of the five voices anywhere in it
  test("on a phone the voice is the first of the five in the browser's list of languages", async () => {
    for (const [accept, l] of [["it-IT,es-ES", "es"], ["it-IT,pt-BR,de-DE,es-ES", "de"], ["uk-UA,ru", "ru"], ["it-IT,en-GB,es-ES", "en"], ["it-IT,pt-BR", "en"]]) {
      await open({ accept });
      assert.equal(await page.js("navigator.languages.join()"), accept);
      assert.deepEqual(await page.js("[V.lang, document.querySelector('.hero .lm [aria-selected=true]').dataset.l]"), [l, l], accept);
      assert.equal(await page.js("document.querySelector('#hb').getAttribute('aria-label')"), (WORDS[l] || WORDS.en).play, accept);
    }
    // and at the widest phone; past it the first language alone counts, as before
    await open({ width: 600, height: 900, accept: "it-IT,es-ES" });
    assert.equal(await page.js("V.lang"), "es");
    await open({ width: 601, height: 900, accept: "it-IT,es-ES" });
    assert.equal(await page.js("V.lang"), "en");
    assert.deepEqual(page.problems, []);
  });

  test("the browser's language picks the flag and the words; a choice only starts the silent line", async () => {
    for (const [accept, l, flag] of [["es-ES,es", "es", "🇪🇸"], ["fr-FR,fr", "fr", "🇫🇷"], ["de-DE,de", "de", "🇩🇪"], ["ru-RU,ru", "ru", "🇷🇺"], ["it-IT,it", "en", "🇺🇸"]]) {
      await open({ accept });
      assert.deepEqual(await page.js("[V.lang, document.querySelector('.hero .lb .fl').dataset.f]"), [l, flag], accept);
      assert.equal(await page.js("document.querySelector('#hb').getAttribute('aria-label')"), (WORDS[l] || WORDS.en).play, accept);
    }
    await open();
    requests.length = 0;
    await tap(".hero .lb");
    const list = await page.js("[...document.querySelectorAll('.hero .lm li')].map((li) => li.querySelector('.fl').dataset.f + li.textContent.trim() + (li.querySelector('.fl').offsetWidth ? '' : ' hidden'))");
    assert.deepEqual(list, ["🇺🇸English", "🇪🇸Español", "🇫🇷Français", "🇩🇪Deutsch", "🇷🇺Русский"]);
    await tap(".hero .lm [data-l=de]");
    await page.wait(600);
    assert.deepEqual(requests.filter((url) => url.endsWith(".m4a")), [], "no sound at a choice");
    assert.deepEqual([(await hero()).state, await y()], ["silent", 0]);
    const shown = (await hero()).shown;
    assert.ok(shown.length > 3 && sentence("de").includes(shown), `the German line: "${shown}"`);
    await press();
    await heard();
    await choose("fr");
    await page.wait(300);
    assert.deepEqual([(await hero()).state, (await audio()).paused], ["silent", true], "a change stops the sound");

    // a system with no flag glyphs: the probe is made to see none
    await open({ init: "CanvasRenderingContext2D.prototype.getImageData = () => ({ data: new Uint8ClampedArray(24 * 24 * 4) })" });
    assert.equal(await page.js("document.querySelector('.hero .lb .fl').dataset.f"), "EN");
    await choose("es");
    assert.equal(await page.js("document.querySelector('.hero .lb .fl').dataset.f"), "ES");
    assert.deepEqual(page.problems, []);
  });

  test("Spanish has its words for Play, Pause, Resume, the link and the failure", async () => {
    await open({ accept: "es-ES,es" });
    const name = () => page.js("document.querySelector('#hb').getAttribute('aria-label') + ' ' + document.querySelector('#hb').lang");
    assert.equal(await name(), "Reproducir es");
    await press();
    await heard();
    assert.equal(await name(), "Pausa es");
    await press();
    assert.equal(await name(), "Seguir es");
    await open({ accept: "es-ES,es", init: "HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('no', 'NotAllowedError'))" });
    await press();
    await until("__hero.state === 'failed'", 4000);
    assert.deepEqual(await page.js("['#fail', '#see'].map((s) => document.querySelector(s).textContent.trim() + ' ' + document.querySelector(s).lang)"), ["Audio no disponible. es", "Ver la demo es"]);
    await choose("en");
    assert.equal(await page.js("document.querySelector('#see').hidden"), true, "a new language starts clean");
    assert.equal(await name(), "Play en");
    assert.deepEqual(page.problems, []);
  });

  test("with reduced motion or ?still=1 the line stands, Play starts at the beginning and See the demo opens You talk", async () => {
    for (const still of [{ reduced: true }, { query: "?still=1" }]) {
      const what = still.reduced ? "reduced motion" : "?still=1";
      await open(still);
      const line = () => page.js("document.querySelector('#rib').toDataURL() + [...document.querySelectorAll('.hero .pill .mt i')].map((e) => e.style.height)");
      const [a, picture] = [await hero(), await line()];
      await page.wait(900);
      assert.deepEqual([(await hero()).T, await line()], [a.T, picture], `${what}: stands`);
      assert.match(a.shown, /Mira,/, what);
      assert.deepEqual(await page.js("[document.querySelector('#see').hidden, document.querySelector('#fail').hidden, document.querySelector('#wave').disabled]"), [false, true, true], what);
      assert.equal(await page.js("window.__story.t"), 4.2, `${what}: the story stands at You talk`);
      await press();
      await heard();
      await page.wait(500);
      const b = await audio();
      assert.ok(b.t < 2, `${what}: from the start: ${b.t}`);
      assert.deepEqual([await line(), (await hero()).armed], [picture, false], `${what}: nothing moves while it speaks`);
      await fast();
      await until("__hero.state === 'silent'", 12000, `${what}: it ends`);
      await page.wait(900);
      assert.deepEqual([(await hero()).glides, await y(), (await scene()).draft], [0, 0, false], `${what}: no move`);
      await tap("#see");
      await page.wait(400);
      assert.equal(await y(), await storyTop(), what);
      assert.deepEqual(await page.js("[window.__story.t, document.querySelector('.tell li.on b').textContent]"), [4.2, "You talk."], what);
    }
    assert.deepEqual(page.problems, []);
  });

  // Chrome drops the change event of a media query that is read every frame, so the page has to listen on another one
  test("reduced motion switched while the page is open rests the line and the story, and switched back sets the line going", async () => {
    const motion = (on) => page.send("Emulation.setEmulatedMedia", { features: on ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] });
    const now = () => page.js("({ T: __hero.T, shown: __hero.shown, see: document.querySelector('#see').hidden, wave: document.querySelector('#wave').disabled, story: window.__story.t })");
    const moves = async (what) => {
      const a = await now();
      await page.wait(400);
      assert.ok((await now()).T > a.T, what);
    };
    await open();
    try {
      await moves("the line moves");
      assert.deepEqual(await page.js("[document.querySelector('#see').hidden, document.querySelector('#wave').disabled, window.__story.t]"), [true, false, 0]);
      await motion(true);
      await until("!document.querySelector('#see').hidden", 3000, "See the demo appears");
      const a = await now();
      await page.wait(600);
      assert.deepEqual(await now(), a, "nothing moves");
      assert.match(a.shown, /Mira,$/, "the line is back at the greeting");
      assert.deepEqual([a.see, a.wave, a.story], [false, true, 4.2], "the link, no tap on the line, and the story at You talk");
      await motion(false);
      await until("document.querySelector('#see').hidden", 3000, "the link goes again");
      assert.deepEqual(await page.js("[document.querySelector('#wave').disabled, window.__story.t]"), [false, 0]);
      await moves("and the line moves again");
    } finally {
      await motion(false);
    }
    assert.deepEqual(page.problems, []);
  });

  // The words and bars of the still picture are judged by what is painted: the screen with it and without it
  const inked = async () => {
    const shot = async () => (await page.send("Page.captureScreenshot", { format: "png" })).data;
    const withIt = await shot();
    await page.js("document.querySelector('.hero .sv').style.visibility = 'hidden'");
    const without = await shot();
    const boxes = await page.js(`(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: Math.round(b.width), h: Math.round(b.height) } }; return { pill: r('.hero .still-pill'), band: r('.hero .flow'), height: innerHeight } })()`);
    await page.send("Emulation.setScriptExecutionDisabled", { value: false });
    await page.open("about:blank");
    const ink = await page.js(`Promise.all([${JSON.stringify(withIt)}, ${JSON.stringify(without)}].map((data) => new Promise((done, fail) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); done(x.getImageData(0, 0, c.width, c.height)) }; i.onerror = () => fail(new Error('no picture')); i.src = 'data:image/png;base64,' + data }))).then(([a, b]) => {
      const pill = ${JSON.stringify(boxes.pill)}, out = { words: 0, bars: 0, other: 0 };
      for (let j = 0; j < a.height; j++) for (let k = 0; k < a.width; k++) { const n = (j * a.width + k) * 4; if (Math.max(...[0, 1, 2].map((q) => Math.abs(a.data[n + q] - b.data[n + q]))) < 60) continue;
        const gold = a.data[n] - a.data[n + 2] > 40, white = a.data[n] > 225 && a.data[n + 1] > 225 && a.data[n + 2] > 225;
        if (white && k < pill.l) out.words++; else if (gold && k >= pill.r - 1) out.bars++; else if (white || gold) out.other++ }
      return out })`);
    return { ink, ...boxes };
  };

  test("without scripts, or with a script that fails: a still line, a drawn pill and the story in pictures", async () => {
    const modes = {
      "scripts off": async () => page.send("Emulation.setScriptExecutionDisabled", { value: true }),
      "script not loaded": async () => page.send("Network.setBlockedURLs", { urls: ["*home-v7.js*"] }),
      "script throws": async () => (await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = matchMedia.bind(window); window.matchMedia = (q) => { if (q === '(max-width:600px)') throw new Error('broken on purpose'); return real(q) }" })).identifier,
    };
    for (const [mode, arrange] of Object.entries(modes)) {
      for (const [width, height] of SIZES) {
        const what = `${mode} ${width}x${height}`;
        await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
        await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await page.send("Emulation.setEmulatedMedia", { features: [] });
        await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "en-US,en" });
        await page.open("about:blank");
        const added = await arrange();
        const identifier = typeof added === "string" ? added : null;
        try {
          await page.open(`${base}/`);
          await page.wait(400);
          const m = await page.js(`(() => { const shown = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            const link = document.querySelector('.hero .still-pill');
            return { live: shown('.hero .pill, #wave, #see, #fail').length, link: [link.getAttribute('href'), link.getAttribute('aria-label')], parts: shown('.hero .still-pill .mt i').length, flag: shown('.hero .still-pill .lb').map((e) => e.textContent.trim()).join(), play: shown('.hero .still-pill .hb svg').length,
              titles: shown('.tell li b').length, over: document.documentElement.scrollWidth - innerWidth } })()`);
          assert.deepEqual(m, { live: 0, link: ["#story", "See the demo"], parts: 6, flag: "🇺🇸", play: 1, titles: 3, over: 0 }, what);
          await tap(".hero .still-pill");
          await until("Math.abs(document.querySelector('#story').getBoundingClientRect().top) < 120", 5000, `${what}: the drawn pill leads to the story`);
          await page.js("document.querySelectorAll('.story img').forEach((i) => i.scrollIntoView({ block: 'center', behavior: 'instant' }))");
          await until("[...document.querySelectorAll('.story img.still')].length === 4 && [...document.querySelectorAll('.story img.still')].every((i) => i.complete && i.naturalWidth > 0 && i.offsetWidth > 200)", 6000, `${what}: four pictures`);
          await page.js("window.scrollTo({ top: 0, behavior: 'instant' })");
          const { ink, pill, band } = await inked();
          assert.deepEqual([pill.w, pill.h], [178, 56], what);
          assert.ok(Math.abs((pill.t + pill.b) / 2 - (band.t + band.b) / 2) <= 0.5 && pill.b <= height, what);
          assert.ok(ink.words > 150 && ink.bars > 150 && ink.other === 0, `${what}: words left, bars right: ${JSON.stringify(ink)}`);
        } finally {
          await page.send("Emulation.setScriptExecutionDisabled", { value: false });
          await page.send("Network.setBlockedURLs", { urls: [] });
          if (identifier) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
        }
      }
    }
    // only the errors these modes make on purpose
    assert.deepEqual(page.problems.filter((p) => !/broken on purpose|home-v7\.js/.test(p)), []);
    page.problems.length = 0;
  });

  test("a wider window keeps its player, and a turned phone changes over cleanly", async () => {
    await open({ width: 1440, height: 900 });
    const wide = () => page.js(`(() => { const hb = document.querySelector('#hb'); return { words: hb.innerText.trim(), name: hb.getAttribute('aria-label'), wave: !!document.querySelector('#wave').offsetWidth, still: getComputedStyle(document.querySelector('.hero .sv')).display,
      lang: document.querySelector('.hero .lb').innerText.trim(), canvas: document.querySelector('#rib').getAttribute('aria-label') } })()`);
    const usual = { words: "Hear it", name: null, wave: false, still: "none", lang: "English", canvas: "Sound goes into Ownflow and comes out as written sentences" };
    assert.deepEqual(await wide(), usual);
    await open({ width: 390, height: 699 });
    await press();
    await heard();
    await page.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await page.wait(400);
    assert.deepEqual([await wide(), (await audio()).paused], [usual, true], "turned: the wide player, silent");
    await page.js("document.querySelector('#hb').scrollIntoView({ block: 'center', behavior: 'instant' })");
    await press();
    await heard();
    assert.equal(await page.js("document.querySelector('#hb').innerText.trim()"), "Stop");
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 699, deviceScaleFactor: 1, mobile: true });
    await page.wait(400);
    assert.deepEqual(await page.js("[document.querySelector('#hb').getAttribute('aria-label'), __hero.state, V.el().paused]"), ["Play", "silent", true], "and back");
    assert.deepEqual(page.problems, []);
  });
});
