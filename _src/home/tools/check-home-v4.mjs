// Checks the built home page in a headless browser through Playwright, over http. The first part is the reference design's
// own checks at its six sizes: the hero moves and pauses, the five scenes open by scrolling and fit, the phone ends on its
// last screen, every control has one id, #meetings opens its scene and every target is 44 px. The rest are the site's rules:
// a first visit's banner, Pause, the job links and keyboard, reduced motion, no JavaScript, no request off the site's own
// origin, no response of 400 or more and no error in the console.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ <screenshot dir> [chrome|webkit]
// The screenshot folder has to be outside the repo. Playwright is not a dependency of the site: PLAYWRIGHT_MODULE names
// the package to load (default: playwright for Chrome, playwright-core for WebKit). Chrome is the installed Google
// Chrome; WebKit is the build that package ships with. Run one engine at a time: the checks open several pages at once.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [url, outDir, engine = 'chrome'] = process.argv.slice(2);
if (!url || !outDir || !['chrome', 'webkit'].includes(engine)) {
  console.error('usage: node check-home-v4.mjs <page url> <screenshot dir> [chrome|webkit]');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const wk = engine === 'webkit';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || (wk ? 'playwright-core' : 'playwright'));
const origin = new URL(url).origin;
const consent = Number((await (await fetch(new URL('analytics.js', url))).text()).match(/CONSENT_VERSION = (\d+)/)[1]);
const denied = JSON.stringify({ choice: 'denied', version: consent, saved_at: new Date().toISOString() });
const builtJs = await (await fetch(new URL('home-v4.js', url))).text();

const browser = wk ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
const bad = [];
let n = 0;
const ok = (t, v, x = '') => { n++; if (!v) bad.push(t + ' ' + x); };
const notes = [];
// a page in its own context; the analytics choice is stored as "denied" unless the visit is a first one
const page = async (w, h, x = {}, address = url) => {
  const { javaScriptEnabled = true, fresh = false, ...ctx } = x;
  const c = await browser.newContext({ viewport: { width: w, height: h }, javaScriptEnabled, ...ctx });
  if (!fresh) await c.addInitScript(d => { try { localStorage.setItem('ownflow_analytics_consent', d); } catch (e) { /* no storage */ } }, denied);
  const p = await c.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => bad.push(`${w}x${h} error ${e.message}`));
  p.on('console', m => m.type() === 'error' && bad.push(`${w}x${h} console ${m.text()}`));
  p.on('request', r => /^https?:/.test(r.url()) && new URL(r.url()).origin !== origin && bad.push('network ' + r.url()));
  p.on('response', r => r.status() >= 400 && bad.push('http ' + r.status() + ' ' + r.url()));
  await p.goto(address);
  return p;
};
const shot = (p, name, full = false) => p.screenshot({ path: path.join(outDir, `${engine}-${name}.png`), fullPage: full });
const clock = p => p.textContent('#clk');
const toScene = (p, k) => p.evaluate(k => {
  const J = document.querySelector('.jobs');
  scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (k + .5) / 5, behavior: 'instant' });
}, k);
const openScene = p => p.evaluate(() => [...document.querySelectorAll('.desk')].findIndex(e => e.classList.contains('on')));
const toPhone = p => p.evaluate(() => document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' }));
const faded = (p, k) => p.evaluate(k => [...document.querySelectorAll('.desk')[k].querySelectorAll('.wl span, .wd span, .oc, .d, .ap')].filter(e => getComputedStyle(e).opacity !== '1').length, k);
const animating = p => p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length);
const bannerShows = p => p.waitForFunction(() => { const b = document.querySelector('[data-analytics-banner]'); return b && getComputedStyle(b).opacity === '1'; }, null, { timeout: 4000 }).then(() => true, () => false);

const SIZES = [[1440, 900], [1280, 700], [768, 1024], [390, 844], [390, 664], [320, 640]];
await Promise.all(SIZES.map(async ([w, h]) => {
  const size = `${w}x${h}`;
  const p = await page(w, h);
  await p.waitForTimeout(900);
  const t = await clock(p);
  await p.waitForTimeout(1300);
  ok(`${size} ribbon runs`, t !== await clock(p));
  await shot(p, `live-${size}`);
  await p.click('#hold');
  const a = await clock(p);
  await p.waitForTimeout(1200);
  ok(`${size} pause stops it`, a === await clock(p));
  const g = await p.evaluate(() => {
    const r = e => document.querySelector(e).getBoundingClientRect(), v = [...document.querySelectorAll('.hero .btn')].find(e => e.offsetWidth).getBoundingClientRect();
    return { o: document.documentElement.scrollWidth - innerWidth, gap: r('.hero .pill').top - v.bottom };
  });
  ok(`${size} no sideways scroll`, g.o <= 0, String(g.o));
  ok(`${size} button clear of pill`, g.gap > 12, String(g.gap));
  for (let k = 0; k < 5; k++) {
    await toScene(p, k);
    await p.waitForTimeout(350);
    const s = await p.evaluate(k => {
      const on = [...document.querySelectorAll('.desk')].findIndex(e => e.classList.contains('on')), d = document.querySelectorAll('.desk')[k],
        c = d.querySelector('.oc'), l = document.querySelector('.stick'), bx = e => e.getBoundingClientRect(), pill = bx(document.querySelector('.screen>.pill'));
      return {
        on,
        fit: k === 4 ? bx(d.querySelector('.apps')).top >= (w => w < 601 ? bx(c).bottom : 0)(innerWidth) && bx(d.querySelector('.apps')).bottom < bx(d).bottom
          : c ? c.scrollHeight <= c.clientHeight + 1 && bx(c).bottom <= bx(d).bottom : true,
        low: pill.bottom <= innerHeight, top: bx(document.querySelector('.list')).top >= 0,
      };
    }, k);
    ok(`${size} scene ${k}`, s.on === k);
    ok(`${size} card fits ${k}`, s.fit);
    ok(`${size} stage fits the screen ${k}`, s.low && s.top, JSON.stringify(s));
    await shot(p, `scene${k}-${size}`);
  }
  await p.click('#hold'); // on again, so the phone plays through
  await toPhone(p);
  await p.waitForTimeout(5200);
  ok(`${size} phone ends on the last screen`, await p.evaluate(() => document.querySelector('.phone img:last-child').classList.contains('on') && document.querySelector('#phone').classList.contains('in')));
  await shot(p, `phone-${size}`);
  ok(`${size} every control has one cta id`, await p.evaluate(() => {
    const c = [...document.querySelectorAll('a:not(.skip),button,summary')], i = c.map(e => e.dataset.ctaId);
    return i.every(Boolean) && new Set(i).size === i.length;
  }));
  ok(`${size} funnel order`, await p.evaluate(() => {
    const f = ['header_download', 'hero_download', 'meetings_link', 'connect_ai_link', 'close_download', 'pricing_link'].map(x => 'home-' + x);
    return JSON.stringify([...document.querySelectorAll('[data-cta-id]')].map(e => e.dataset.ctaId).filter(x => f.includes(x))) === JSON.stringify(f);
  }));
  await p.goto('about:blank');
  await p.goto(url + '#meetings');
  await p.waitForTimeout(1500);
  ok(`${size} #meetings opens its scene`, await p.evaluate(() => document.querySelector('[data-job=meetings]').classList.contains('on')));
  const small = await p.evaluate(() => [...document.querySelectorAll('a:not(.skip),button,summary')].filter(e => e.offsetWidth && e.offsetHeight < 44).map(e => `${e.textContent}|${e.offsetHeight}`));
  ok(`${size} targets`, !small.length, small.join());
  await p.context().close();
}));

// The whole page as a visitor scrolls it, for the eye
await Promise.all([[1440, 900], [768, 1024], [390, 844]].map(async ([w, h]) => {
  const p = await page(w, h);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(120); }
  await p.waitForTimeout(2500);
  await shot(p, `full-${w}`, true);
  await p.context().close();
}));

// Design acceptance: with Pause on, every scene and the phone rest on their last frame
await Promise.all([[1440, 900], [390, 844]].map(async ([w, h]) => {
  const p = await page(w, h);
  await p.click('#hold');
  const left = [];
  for (let k = 0; k < 5; k++) {
    await toScene(p, k);
    await p.waitForTimeout(150);
    left.push(await faded(p, k), await animating(p));
  }
  ok(`${w} paused: every scene stands whole and nothing runs`, left.every(x => x === 0), left.join());
  await toPhone(p);
  await p.waitForTimeout(1600);
  ok(`${w} paused: the phone stands on its last screen`, await p.evaluate(() => document.querySelector('.phone img:last-child').classList.contains('on')));
  await p.context().close();
}));

// Design acceptance: every scene by its link and by the keyboard
await Promise.all([[1440, 900], [390, 664]].map(async ([w, h]) => {
  const p = await page(w, h);
  const jobs = ['dictation', 'rewrite', 'meetings', 'ask', 'done'];
  for (const [k, job] of jobs.entries()) {
    for (const way of ['link', 'keyboard']) {
      await toScene(p, (k + 2) % 5);
      await p.waitForTimeout(200);
      if (way === 'link') await p.click(`.list a[href="#${job}"]`);
      else { await p.focus(`.list a[href="#${job}"]`); await p.keyboard.press('Enter'); }
      const got = await p.waitForFunction(k => [...document.querySelectorAll('.desk')][k].classList.contains('on'), k, { timeout: 6000 }).then(() => true, () => false);
      await p.waitForTimeout(700); // the scroll has arrived, and the scene is still the one asked for
      ok(`${w}x${h} ${job} by ${way}`, got && await openScene(p) === k);
    }
  }
  await p.context().close();
}));

// A first visit: nothing is stored, so the analytics banner is asked for. It keeps off the hero, and then it shows.
await Promise.all([[1440, 900], [768, 1024], [390, 844], [390, 664], [320, 640]].map(async ([w, h]) => {
  const p = await page(w, h, { fresh: true });
  await p.waitForTimeout(1200);
  const first = await p.evaluate(() => {
    const b = document.querySelector('[data-analytics-banner]'), pill = document.querySelector('.hero .pill').getBoundingClientRect();
    const s = getComputedStyle(b), at = document.elementFromPoint(pill.left + pill.width / 2, pill.top + pill.height / 2);
    return { opacity: s.opacity, covers: b.contains(at), tree: s.visibility === 'visible' && s.display !== 'none', stored: Object.keys(localStorage).length };
  });
  ok(`${w}x${h} first visit: the banner is in the page but invisible, the pill is free`, first.opacity === '0' && !first.covers && first.tree, JSON.stringify(first));
  ok(`${w}x${h} first visit: nothing stored before an answer`, first.stored === 0, String(first.stored));
  await shot(p, `first-visit-${w}x${h}`);
  await p.evaluate(() => scrollTo({ top: document.getElementById('top').getBoundingClientRect().bottom + scrollY + 40, behavior: 'instant' }));
  ok(`${w}x${h} first visit: the banner shows once the hero has left`, await bannerShows(p));
  // the spec accepts that an unanswered banner may cover the pill of the jobs: measured here, not judged
  const over = [];
  for (let k = 0; k < 5; k++) {
    await toScene(p, k);
    await p.waitForTimeout(500);
    over.push(await p.evaluate(() => {
      const b = document.querySelector('[data-analytics-banner]').getBoundingClientRect(), q = document.querySelector('.screen>.pill').getBoundingClientRect();
      const x = Math.max(0, Math.min(b.right, q.right) - Math.max(b.left, q.left)), y = Math.max(0, Math.min(b.bottom, q.bottom) - Math.max(b.top, q.top));
      return Math.round(100 * x * y / (q.width * q.height));
    }));
  }
  notes.push(`${w}x${h} share of the jobs pill under the unanswered banner, scenes 1 to 5: ${over.map(x => x + '%').join(' ')}`);
  await shot(p, `banner-on-jobs-${w}x${h}`);
  await p.context().close();
}));
{ // a first visit at an anchor below the hero asks at once, and Tab reaches a waiting banner
  const p = await page(1440, 900, { fresh: true }, url + '#price');
  ok('first visit at #price: the banner shows at once', await bannerShows(p));
  await p.context().close();
  if (!wk) { // Safari tabs to links only with its keyboard setting on
    const q = await page(1440, 900, { fresh: true });
    await q.waitForTimeout(800);
    await q.keyboard.press('Tab');
    ok('the first Tab stop is the skip link, and it shows', await q.evaluate(() => { const e = document.activeElement; return e.classList.contains('skip') && e.getBoundingClientRect().left > 0; }));
    await q.keyboard.press('Tab');
    ok('first visit: the second Tab stop is in the banner, and it shows', await q.evaluate(() => !!document.activeElement.closest('[data-analytics-banner]') && getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1'));
    await q.context().close();
  }
}

// Reduced motion and no JavaScript: the finished picture
await Promise.all([1440, 768, 390].map(async w => {
  const p = await page(w, w === 768 ? 1024 : w === 390 ? 844 : 900, { reducedMotion: 'reduce' });
  await p.evaluate(() => document.fonts.ready);
  const r = await p.evaluate(() => ({
    desks: [...document.querySelectorAll('.desk')].every(e => getComputedStyle(e).opacity === '1'),
    phone: [...document.querySelectorAll('.phone img')].map(e => getComputedStyle(e).visibility === 'visible' ? 1 : 0).join(''),
    animations: document.getAnimations().length,
    controls: [...document.querySelectorAll('#hold, .stop, .again')].filter(e => e.offsetWidth).length,
  }));
  ok(`${w} reduced motion shows every scene and nothing moves`, r.desks && r.animations === 0 && r.phone === '00001' && r.controls === 0, JSON.stringify(r));
  // scroll through once, so that pictures that load on the way are there
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 500) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(80); }
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await p.waitForTimeout(600);
  await shot(p, `reduced-${w}`, true);
  await p.context().close();
}));
{
  const p = await page(1440, 900, { javaScriptEnabled: false });
  ok('without JavaScript the scenes are visible', await p.locator('[data-job=done] .apps').isVisible());
  await shot(p, 'nojs-1440', true);
  await p.context().close();
}
ok('no lookbehind in the script', !/\(\?<[=!]/.test(builtJs));
ok('no request off the site, no error answer and no error in the console', !bad.some(x => /^(\d+x\d+ (error|console)|network|http) /.test(x)));
for (const line of notes) console.log(line);
console.log('word', engine, n + ' checks', bad.length ? bad : 'all pass');
await browser.close();
process.exit(bad.length ? 1 : 0);
