// Looks at a phone's hero in headless Chrome or WebKit through Playwright, over http: the pill on its line at four
// phone widths, playback, the one glide, interrupted motion, reduced motion, a refused recording and no
// JavaScript. It writes a picture of each state. _tests/home-voice.test.mjs holds the behaviour in Chrome.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-voice.mjs http://127.0.0.1:8090/ chrome|webkit <screenshot dir>
// The screenshot folder has to be outside the repo. PLAYWRIGHT_MODULE names Playwright (see browser.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { args, close, engine, launch, newPage, url } from './browser.mjs';

const outDir = args[1];
if (!outDir) {
  console.error('usage: node check-voice.mjs <page url> chrome|webkit <screenshot dir>');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const SIZES = [[320, 568], [390, 699], [430, 780], [600, 900]], LANGS = ['en', 'es', 'fr', 'de', 'ru'];
const bad = [];
let checks = 0;
const ok = (what, value, detail = '') => {
  checks++;
  if (!value) bad.push(`${what}${detail ? `: ${detail}` : ''}`);
};

const browser = await launch();
const open = async (size, { locale = 'en-US', rm = false, js = true, init, quiet = false } = {}) => {
  const [width, height] = size;
  const { context, page } = await newPage(browser, { viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width <= 600, userAgent: width <= 600 ? "Mozilla/5.0 (iPhone) Safari" : undefined, locale, reducedMotion: rm ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  if (init) await context.addInitScript(init);
  if (!quiet) {
    page.on('pageerror', e => bad.push(`${width}x${height} error: ${e.message}`));
    page.on('console', m => m.type() === 'error' && bad.push(`${width}x${height} console: ${m.text()}`));
    page.on('response', r => r.status() >= 400 && bad.push(`${width}x${height} ${r.status()} ${r.url()}`));
  }
  await page.goto(url);
  if (js) await page.evaluate(() => document.fonts.ready.then(() => 0));
  return { context, page };
};
const shot = (page, name, options) => page.screenshot({ path: path.join(outDir, `${name}.png`), ...options });
const hero = page => page.evaluate(() => ({ ...window.__hero }));
const until = (page, expression, timeout = 20000) => page.waitForFunction(expression, null, { timeout, polling: 'raf' }).then(() => true, () => false);
const press = page => page.locator('#hb').tap();
const heard = async page => {
  if (!(await until(page, 'V.el() && !V.el().paused && V.el().readyState >= 2', 8000))) return false;
  await page.evaluate(() => { window.__from = V.el().currentTime; });
  return until(page, '!V.el().paused && V.el().currentTime > __from + 0.03', 8000);
};
const fast = page => page.evaluate(() => { V.el().playbackRate = 4; });
const y = page => page.evaluate(() => Math.round(scrollY));
const storyTop = page => page.evaluate(() => Math.round(document.querySelector('.story').getBoundingClientRect().top + scrollY));
// WebKit scrolls to whole pixels, so a top on a fraction can land one away
const atStory = async page => Math.abs((await y(page)) - (await storyTop(page))) <= 1;
const draft = page => page.evaluate(() => document.querySelector('.story').classList.contains('draft'));

const layout = page => page.evaluate(() => {
  const box = s => document.querySelector(s).getBoundingClientRect(), pill = box('.hero .pill'), band = box('.hero .flow'), play = box('#hb'), lang = box('.hero .lng');
  const hit = (x, y) => { const e = document.elementFromPoint(x, y)?.closest('#hb, .lb, #wave, .pill'); return e?.id || e?.className; };
  const mid = band.top + band.height / 2;
  return {
    pill: `${Math.round(pill.width)}x${Math.round(pill.height)}`, band: `${Math.round(band.width)}x${Math.round(band.height)}`, play: `${Math.round(play.width)}x${Math.round(play.height)}`, lang: `${Math.round(lang.width)}x${Math.round(lang.height)}`,
    centred: Math.abs(pill.left + pill.width / 2 - innerWidth / 2) <= 1 && Math.abs(pill.top + pill.height / 2 - mid) <= .6,
    bars: [...document.querySelectorAll('.hero .pill .mt i')].filter(e => e.offsetWidth).length,
    hits: [hit(play.left + 22, play.top + 22), hit(play.left + 2, play.top + 22), hit(play.right - 2, play.top + 22), hit(lang.left + 28, lang.top + 22), hit(pill.left / 2, mid), hit((pill.right + band.right) / 2, mid)].join(),
    words: document.querySelector('#hb').innerText.trim() + document.querySelector('.hero .lb').innerText.trim(), name: document.querySelector('#hb').getAttribute('aria-label'),
    flag: document.querySelector('.hero .lb .fl').dataset.f, first: pill.bottom <= innerHeight, over: document.documentElement.scrollWidth - innerWidth,
    signup: box('.btn.phn[data-cta-id="home-hero_sign_up"]').height, pillTop: pill.top,
  };
});
// what the canvas paints, against the pill's outline
const paint = page => page.evaluate(() => {
  const c = document.querySelector('#rib'), o = c.getBoundingClientRect(), p = document.querySelector('.hero .pill').getBoundingClientRect(), d = c.width / o.width;
  const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, l = p.left - o.left, r = p.right - o.left, t = p.top - o.top, b = p.bottom - o.top, R = p.height / 2;
  const out = { under: 0, white: 0, gold: 0, goldLeft: 0, whiteRight: 0, nearWords: 1e9, nearBars: 1e9 };
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const k = (j * c.width + i) * 4;
    if (px[k + 3] < 40) continue;
    const X = (i + .5) / d, Y = (j + .5) / d, dx = Math.max(l + R - X, 0, X - (r - R)), dy = Math.max(t + R - Y, 0, Y - (b - R));
    const off = dx || dy ? Math.hypot(dx, dy) - R : -Math.min(Y - t, b - Y, X - l, r - X);
    if (off < -1) { out.under++; continue; }
    const gold = px[k] > 220 && px[k] - px[k + 2] > 40, white = px[k] > 225 && px[k + 1] > 225 && px[k + 2] > 225, left = X < (l + r) / 2;
    if (gold) { if (left) out.goldLeft++; else { out.gold++; out.nearBars = Math.min(out.nearBars, off); } }
    if (white) { if (!left) out.whiteRight++; else { out.white++; out.nearWords = Math.min(out.nearWords, off); } }
  }
  return out;
});

// layout, the first picture in five languages, one take from the line to the story, at each width
for (const size of SIZES) {
  const at = size.join('x');
  {
    const { context, page } = await open(size);
    const m = await layout(page);
    ok(`${at}: pill 178 x 56, centred on a band 132 high`, m.pill === '178x56' && m.band === `${size[0]}x132` && m.centred, JSON.stringify(m));
    ok(`${at}: a round 44 px Play, a 56 x 44 flag, six bars`, m.play === '44x44' && m.lang === '56x44' && m.bars === 6);
    ok(`${at}: each target takes its own taps`, m.hits === 'hb,hb,hb,lb,wave,wave', m.hits);
    ok(`${at}: no word in the pill; named Play`, m.words === '' && m.name === 'Play' && m.flag === '🇺🇸', `${m.words} / ${m.name} / ${m.flag}`);
    ok(`${at}: on the first screen, nothing sticks out`, m.first && m.over <= 0, `${m.pillTop}`);
    await shot(page, `${at}-1-first`);
    await context.close();
  }
  for (const l of LANGS) {
    const { context, page } = await open(size, { locale: `${l}-${l.toUpperCase()}`, init: 'window.requestAnimationFrame = () => 0' });
    const [p, shown] = [await paint(page), (await hero(page)).shown];
    ok(`${at} ${l}: a readable fragment at first`, /(Mira|Мира),/.test(shown), shown);
    ok(`${at} ${l}: words left, bars right, nothing under the pill`, !p.under && !p.goldLeft && !p.whiteRight && p.white > 60 && p.gold > 60 && p.nearWords <= 6 && p.nearBars <= 3, JSON.stringify(p));
    await shot(page, `${at}-first-${l}`);
    await context.close();
  }
  {
    const { context, page } = await open(size);
    await until(page, '__hero.tau >= 2 && __hero.tau < 2.5');
    const before = (await hero(page)).tau;
    await press(page);
    ok(`${at}: Play gives sound`, await heard(page));
    const t = await page.evaluate(() => V.el().currentTime);
    ok(`${at}: from the word on screen`, t >= before - .15 && t < before + 1.2, `${before.toFixed(2)} then ${t.toFixed(2)}`);
    await page.waitForTimeout(500);
    await shot(page, `${at}-2-playing`);
    await press(page);
    await page.waitForTimeout(200);
    const held = await page.evaluate(() => [V.el().currentTime, window.__hero.T, V.el().paused]);
    await page.waitForTimeout(600);
    const still = await page.evaluate(() => [V.el().currentTime, window.__hero.T, V.el().paused]);
    ok(`${at}: Pause holds words and sound`, held[2] && still[0] === held[0] && still[1] === held[1] && (await page.locator('#hb').getAttribute('aria-label')) === 'Resume', JSON.stringify([held, still]));
    await press(page);
    ok(`${at}: Resume goes on in place`, (await heard(page)) && (await page.evaluate(() => V.el().currentTime)) >= held[0] - .1);
    await fast(page);
    ok(`${at}: the end glides once`, (await until(page, '__hero.glides === 1 && !__hero.flying')) && (await atStory(page)), `${await y(page)} of ${await storyTop(page)}`);
    await page.waitForTimeout(250);
    ok(`${at}: the draft`, await draft(page));
    await shot(page, `${at}-3-draft`);
    ok(`${at}: then the earlier call`, await until(page, "!document.querySelector('.story').classList.contains('draft') && document.querySelector('.story').classList.contains('earlier-on') && window.__story.t > 0.6", 8000));
    await page.waitForTimeout(400);
    await shot(page, `${at}-4-earlier`);
    await context.close();
  }
}

// several places in the sample, five languages, and a replay on a fresh element
for (const [l, place] of [['en', .9], ['en', 4.4], ['en', 'late'], ['es', 2], ['fr', 2], ['de', 2], ['ru', 2]]) {
  const { context, page } = await open([390, 699], { locale: `${l}-${l.toUpperCase()}` });
  const len = await page.evaluate(() => V.D[V.lang + '_hero'].len);
  const from = place === 'late' ? len - .9 : place;
  await until(page, `__hero.tau >= ${from} && __hero.tau < ${from + .4}`);
  await press(page);
  const sound = await heard(page), t = await page.evaluate(() => V.el().currentTime);
  ok(`${l} at ${place}: goes on from there`, sound && t >= from - .1 && t < from + 1.2, `${from} then ${t}`);
  await fast(page);
  ok(`${l} at ${place}: ends and glides`, await until(page, '__hero.glides === 1 && !__hero.flying'));
  await page.evaluate(() => { window.__first = V.el(); scrollTo({ top: 0, behavior: 'instant' }); });
  await page.waitForTimeout(500);
  await press(page);
  ok(`${l} at ${place}: the replay is heard`, await heard(page));
  ok(`${l} at ${place}: on a new element`, await page.evaluate(() => V.el() !== window.__first));
  await fast(page);
  ok(`${l} at ${place}: and glides again`, await until(page, '__hero.glides === 2 && !__hero.flying'));
  await context.close();
}

// the silent line, and what cancels the move
{
  const { context, page } = await open([390, 699]);
  const a = (await hero(page)).T;
  await page.waitForTimeout(800);
  ok('the silent words move', (await hero(page)).T > a + .4);
  await page.locator('#wave').tap({ position: { x: 14, y: 24 } });
  await page.waitForTimeout(100);
  const held = (await hero(page)).T;
  await page.waitForTimeout(400);
  ok('a tap holds them', (await hero(page)).T === held);
  await page.locator('#wave').tap({ position: { x: 14, y: 24 } });
  await page.evaluate(() => scrollTo({ top: 1600, behavior: 'instant' }));
  await page.waitForTimeout(400);
  const away = (await hero(page)).T;
  await page.waitForTimeout(500);
  ok('offscreen they stand', (await hero(page)).T === away);
  ok('and never scroll the page by themselves', (await y(page)) === 1600);
  await context.close();
}
const KINDS = {
  'a tap': page => page.touchscreen.tap(8, 300),
  'a key': page => page.keyboard.press('Shift'),
  'a scroll': page => page.evaluate(() => scrollBy(0, 40)),
};
for (const [kind, act] of Object.entries(KINDS)) {
  for (const when of ['while it plays', 'during the glide']) {
    const { context, page } = await open([390, 699]);
    await press(page);
    await heard(page);
    if (when === 'while it plays') {
      await act(page);
      await page.waitForTimeout(300);
      const stood = await y(page);
      await fast(page);
      await until(page, "__hero.state === 'silent'");
      await page.waitForTimeout(800);
      ok(`${kind} ${when}: no move`, (await hero(page)).glides === 0 && (await y(page)) === stood && !(await draft(page)));
    } else {
      await fast(page);
      const top = await storyTop(page);
      await until(page, '__hero.flying && scrollY > 60');
      await act(page);
      await page.waitForTimeout(300);
      const stood = await y(page);
      await page.waitForTimeout(800);
      ok(`${kind} ${when}: stops there`, !(await hero(page)).flying && (await y(page)) === stood && stood > 0 && stood < top && !(await draft(page)), `${stood} of ${top}`);
    }
    await context.close();
  }
}

// reduced motion, a refused recording, and no script
for (const size of SIZES) {
  const at = size.join('x');
  const { context, page } = await open(size, { rm: true });
  const line = () => page.evaluate(() => document.querySelector('#rib').toDataURL());
  const [T, picture] = [(await hero(page)).T, await line()];
  await page.waitForTimeout(700);
  ok(`${at} reduced motion: the line stands`, (await hero(page)).T === T && (await line()) === picture);
  ok(`${at} reduced motion: See the demo is there`, await page.locator('#see').isVisible());
  await shot(page, `${at}-reduced-1`);
  await press(page);
  ok(`${at} reduced motion: Play gives sound from the start`, (await heard(page)) && (await page.evaluate(() => V.el().currentTime)) < 2);
  await fast(page);
  await until(page, "__hero.state === 'silent'");
  await page.waitForTimeout(700);
  ok(`${at} reduced motion: no move`, (await hero(page)).glides === 0 && (await y(page)) === 0 && (await line()) === picture);
  await page.locator('#see').tap();
  await page.waitForTimeout(500);
  ok(`${at} reduced motion: See the demo opens You talk`, (await atStory(page)) && (await page.evaluate(() => window.__story.t)) === 4.2, `${await y(page)} of ${await storyTop(page)}`);
  await shot(page, `${at}-reduced-2`);
  await context.close();
}
{
  const { context, page } = await open([390, 699], { locale: 'es-ES', init: "HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('no', 'NotAllowedError'))" });
  await press(page);
  await until(page, "__hero.state === 'failed'", 4000);
  ok('a refused recording: says so in Spanish', (await page.locator('#fail').textContent()).trim() === 'Audio no disponible.' && (await page.locator('#see').textContent()) === 'Ver la demo' && (await y(page)) === 0);
  await shot(page, '390x699-failed-es');
  await context.close();
}
for (const size of SIZES) {
  const at = size.join('x');
  const { context, page } = await open(size, { js: false, quiet: true });
  await page.waitForTimeout(500);
  ok(`${at} no script: a drawn pill, a still line, no live controls`, (await page.locator('.hero .still-pill').isVisible()) && (await page.locator('.hero .sv').isVisible()) && !(await page.locator('#hb').isVisible()) && !(await page.locator('#wave').isVisible()));
  const box = await page.locator('.hero .still-pill').boundingBox();
  ok(`${at} no script: the pill is 178 x 56`, Math.round(box.width) === 178 && Math.round(box.height) === 56, `${box.width}x${box.height}`);
  await shot(page, `${at}-no-script-1`);
  await page.locator('.hero .still-pill').tap();
  await page.waitForTimeout(1200);
  ok(`${at} no script: it leads to the story`, await page.evaluate(() => Math.abs(document.querySelector('#story').getBoundingClientRect().top) < 120));
  for (const image of await page.locator('.story img.still').all()) await image.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const pictures = await page.locator('.story img.still').evaluateAll(l => l.map(i => i.complete && i.naturalWidth > 0 && i.offsetWidth > 200));
  ok(`${at} no script: four pictures`, pictures.length === 4 && pictures.every(Boolean), JSON.stringify(pictures));
  await page.locator('.story').screenshot({ path: path.join(outDir, `${at}-no-script-story.png`) });
  await context.close();
}

await close(browser);
console.log(bad.length ? `${engine}: ${bad.length} of ${checks} failed:\n${bad.join('\n')}` : `${engine}: all ${checks} passed`);
process.exit(bad.length ? 1 : 0);
