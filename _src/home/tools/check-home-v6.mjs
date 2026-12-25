// Checks the built home page in a headless browser through Playwright, over http. The first part is the reference design's
// own checks at its six sizes: the hero moves and pauses, the five scenes open by scrolling and fit, the phone shows itself
// and hands over, every control has one id, #meetings opens its scene and every target is 44 px. The rest are the site's rules:
// a first visit's banner, Pause, the job links and keyboard, reduced motion, no JavaScript, no request off the site's own
// origin, no response of 400 or more and no error in the console.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-home-v6.mjs http://127.0.0.1:8090/ <screenshot dir> [chrome|webkit]
// The screenshot folder has to be outside the repo. Playwright is not a dependency of the site: PLAYWRIGHT_MODULE names
// the package to load (default: playwright for Chrome, playwright-core for WebKit). Chrome is the installed Google
// Chrome; WebKit is the build that package ships with. Run one engine at a time: the checks open several pages at once.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [url, outDir, engine = 'chrome'] = process.argv.slice(2);
if (!url || !outDir || !['chrome', 'webkit'].includes(engine)) {
  console.error('usage: node check-home-v6.mjs <page url> <screenshot dir> [chrome|webkit]');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const wk = engine === 'webkit';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || (wk ? 'playwright-core' : 'playwright'));
const origin = new URL(url).origin;
const consent = Number((await (await fetch(new URL('analytics.js', url))).text()).match(/CONSENT_VERSION = (\d+)/)[1]);
const denied = JSON.stringify({ choice: 'denied', version: consent, saved_at: new Date().toISOString() });
const builtJs = await (await fetch(new URL('home-v6.js', url))).text();

const browser = wk ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
const bad = [];
let n = 0;
const ok = (t, v, x = '') => { n++; if (!v) bad.push(t + ' ' + x); };
// a page in its own context; the analytics choice is stored as "denied" unless the visit is a first one
const page = async (w, h, x = {}, address = url) => {
  const { javaScriptEnabled = true, fresh = false, ...ctx } = x;
  const c = await browser.newContext({ viewport: { width: w, height: h }, javaScriptEnabled, ...ctx });
  if (!fresh) await c.addInitScript(d => { try { localStorage.setItem('ownflow_analytics_consent', d); } catch (e) { /* no storage */ } }, denied);
  const p = await c.newPage();
  p.setDefaultTimeout(15000);
  // the recordings, if anything plays, at volume 0
  if (javaScriptEnabled) await c.addInitScript(() => { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.volume = 0; return play.call(this); }; });
  p.on('pageerror', e => bad.push(`${w}x${h} error ${e.message}`));
  p.on('console', m => m.type() === 'error' && bad.push(`${w}x${h} console ${m.text()}`));
  p.on('request', r => /^https?:/.test(r.url()) && new URL(r.url()).origin !== origin && bad.push('network ' + r.url()));
  p.on('response', r => r.status() >= 400 && bad.push('http ' + r.status() + ' ' + r.url()));
  await p.goto(address);
  return p;
};
const shot = (p, name, full = false) => p.screenshot({ path: path.join(outDir, `${engine}-${name}.png`), fullPage: full });
// the voice and ribbon clock of the built script, in hundredths of a second
const clock = p => p.evaluate(() => Math.round(clock * 100));
// on a phone every scene has its own window in its job's block; otherwise the position in the section picks it
const toScene = (p, k) => p.evaluate(k => {
  const d = document.querySelectorAll('.desk')[k];
  if (d.closest('li')) return d.scrollIntoView({ block: 'center', behavior: 'instant' });
  const J = document.querySelector('.jobs');
  scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (k + .5) / 5, behavior: 'instant' });
}, k);
const openScene = p => p.evaluate(() => [...document.querySelectorAll('.desk')].findIndex(e => e.classList.contains('on')));
const toPhone = p => p.evaluate(() => document.querySelector('#phone').scrollIntoView({ block: 'center', behavior: 'instant' }));
// The step in colour between the pixel rows on each side of the border under the first screen, across the width
const seam = async p => {
  const edge = await p.evaluate(() => { const e = document.querySelector('.hero'); scrollTo({ top: e.offsetHeight - innerHeight / 2, behavior: 'instant' }); return e.getBoundingClientRect().bottom; });
  await p.waitForTimeout(300);
  const data = (await p.screenshot({ scale: 'css' })).toString('base64');
  return p.evaluate(([data, edge]) => new Promise(done => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const row = y => x.getImageData(0, y, document.documentElement.clientWidth, 1).data, above = row(Math.floor(edge) - 1), below = row(Math.ceil(edge));
      done(above.reduce((most, v, i) => Math.max(most, Math.abs(v - below[i])), 0));
    };
    img.src = 'data:image/png;base64,' + data;
  }), [data, edge]);
};
// The line under the scenes against the darkest pixel really behind it, which the scene's shadow darkens
const noteContrast = async p => {
  const box = await p.evaluate(() => {
    const note = document.querySelector('.cue[data-cue=dictation] small'), r = document.createRange(); r.selectNodeContents(note);
    const { x, y, width, height } = r.getBoundingClientRect(); note.style.visibility = 'hidden';
    return { x, y, width, height };
  });
  const data = (await p.screenshot({ clip: box, scale: 'css' })).toString('base64');
  return p.evaluate(data => new Promise(done => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, note = document.querySelector('.cue[data-cue=dictation] small');
      note.style.visibility = '';
      const light = rgb => rgb.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
      let behind = 1;
      for (let i = 0; i < d.length; i += 4) behind = Math.min(behind, light([d[i], d[i + 1], d[i + 2]]));
      done((behind + .05) / (light(getComputedStyle(note).color.match(/\d+/g).slice(0, 3).map(Number)) + .05));
    };
    img.src = 'data:image/png;base64,' + data;
  }), data);
};
// what is written on a scene's card, inside its shadow root
const cardText = (p, id) => p.evaluate(id => document.getElementById(id).shadowRoot?.querySelector('.z-card')?.textContent ?? '', id);
const CARDS = ['fix', 'callcard', 'askcard', 'donecard'];
const ADDED = /Created in your calendar/;
// the animations of the document and of the scenes' shadow roots
const animating = p => p.evaluate(() => [document, ...[...document.querySelectorAll('.app, #phone > div')].map(e => e.shadowRoot).filter(Boolean)]
  .flatMap(r => r.getAnimations()).filter(a => a.playState === 'running').length);
// The card of a scene stays inside the scene, with its buttons inside the card; "Done." also keeps clear of the quote
const fits = (p, k) => p.evaluate(k => {
  const d = document.querySelectorAll('.desk')[k], b = e => e.getBoundingClientRect(), D = b(d), host = d.querySelector('#fix, #callcard, #askcard, #donecard');
  const card = host?.shadowRoot?.querySelector('.z-card'), q = d.querySelector('.said');
  if (!host) return { ok: true };
  if (!card) return { ok: false, why: 'no card' };
  const c = b(card), inside = c.left >= D.left - 1 && c.right <= D.right + 1 && c.top >= D.top - 1 && c.bottom <= D.bottom + 1;
  const out = [...card.querySelectorAll('button')].filter(e => e.offsetWidth && (b(e).right > c.right + 1 || b(e).bottom > c.bottom + 1)).length;
  const apart = !q || c.top >= b(q).bottom - 1 || c.left >= b(q).right - 1;
  return { ok: inside && !out && apart, inside, out, apart };
}, k);
const phone = p => p.evaluate(() => { const r = document.querySelector('#phone > div')?.shadowRoot; return { state: document.querySelector('#pnow').dataset.k || '', sent: r ? r.querySelectorAll('.bub.me').length : 0 }; });
const handedOver = p => p.waitForFunction(() => document.querySelector('#pnow').dataset.k === 'turn', null, { timeout: 12000 }).then(() => true, () => false);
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
  const pause = w > 600;
  if (pause) await p.click('#hold');
  else await p.waitForTimeout(3000);
  const a = await clock(p);
  await p.waitForTimeout(1200);
  ok(`${size} ${pause ? 'pause stops it' : 'the first screen comes to rest by itself'}`, a === await clock(p));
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
      const on = [...document.querySelectorAll('.desk')].findIndex(e => e.classList.contains('on')), d = document.querySelectorAll('.desk')[k], bx = e => e.getBoundingClientRect();
      // on a phone the block scrolled to is the one that counts, and its window is in view
      if (d.closest('li')) return { on: d.classList.contains('on') ? k : -1, low: bx(d).bottom <= innerHeight + 1, top: bx(d).top >= 0 };
      return { on, low: bx(d).bottom <= innerHeight + 1, top: bx(document.querySelector('.list')).top >= 0 };
    }, k);
    ok(`${size} scene ${k}`, s.on === k);
    // without Pause a phone's show draws its card a moment after its window is in view
    if (!pause && k) await p.waitForFunction(id => !!document.getElementById(id).shadowRoot.querySelector('.z-card'), CARDS[k - 1], { timeout: 8000 }).catch(() => {});
    if (!pause && k) await p.waitForTimeout(700); // and it opens over a few hundred milliseconds
    const f = await fits(p, k);
    ok(`${size} card fits ${k}`, f.ok, JSON.stringify(f));
    ok(`${size} stage fits the screen ${k}`, s.low && s.top, JSON.stringify(s));
    await shot(p, `scene${k}-${size}`);
  }
  if (pause) await p.click('#hold'); // on again, so the phone plays through
  await toPhone(p);
  ok(`${size} phone shows itself and hands over`, await handedOver(p) && (await phone(p)).sent === 1, JSON.stringify(await phone(p)));
  await shot(p, `phone-${size}`);
  ok(`${size} every control has one cta id`, await p.evaluate(() => {
    const c = [...document.querySelectorAll('a:not(.skip),button:not([data-try]),summary')], i = c.map(e => e.dataset.ctaId);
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

// On a phone the line under the scenes reads (4.5:1) and each job is 44 px wide to tap; on a computer the Sound switch
// keeps its width when it says "off"
await Promise.all([[320, 640], [393, 852], [430, 932]].map(async ([w, h]) => {
  const p = await page(w, h);
  await toScene(p, 0);
  await p.waitForTimeout(700);
  const ratio = await noteContrast(p);
  ok(`${w}x${h} the note reads`, ratio >= 4.5, ratio.toFixed(2));
  const narrow = await p.evaluate(() => [...document.querySelectorAll('.list a')].filter(e => e.offsetWidth < 44).map(e => `${e.textContent}|${e.offsetWidth}`));
  ok(`${w}x${h} job links are 44 px wide`, !narrow.length, narrow.join());
  await p.context().close();
}));
await Promise.all([[1440, 900], [1280, 700]].map(async ([w, h]) => {
  const p = await page(w, h);
  await toScene(p, 0);
  await p.waitForTimeout(700);
  const width = () => p.evaluate(() => document.querySelector('.screen .snd').getBoundingClientRect().width);
  const on = await width();
  await p.click('.screen .snd');
  const off = await width();
  ok(`${w}x${h} the Sound switch keeps its width`, on === off, `${on} ${off}`);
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

// With Pause on, every scene and the phone come to rest, and nothing moves in them
await Promise.all([[1440, 900]].map(async ([w, h]) => {
  const p = await page(w, h);
  await p.click('#hold');
  for (let k = 0; k < 5; k++) {
    await toScene(p, k);
    await p.waitForTimeout(700);
    ok(`${w} paused: scene ${k} stands and nothing runs`, await animating(p) === 0 && (k === 0 || (await cardText(p, CARDS[k - 1])).length > 20), String(await animating(p)));
  }
  await toPhone(p);
  await p.waitForTimeout(800);
  const s = await phone(p);
  ok(`${w} paused: the phone shows the message as sent`, s.state === 'turn' && s.sent === 1, JSON.stringify(s));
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
      ok(`${w}x${h} ${job} by ${way}`, got && await p.evaluate(k => document.querySelectorAll('.desk')[k].classList.contains('on'), k));
    }
  }
  await p.context().close();
}));

// A first visit: nothing is stored, so the analytics banner is asked for. It stays out of sight while the hero or any of
// the five scenes is on screen, and asks once the jobs are above it.
const opacity = p => p.evaluate(() => getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity);
await Promise.all([[1440, 900], [1280, 700], [768, 1024], [390, 844], [390, 664], [320, 640]].map(async ([w, h]) => {
  const p = await page(w, h, { fresh: true });
  await p.waitForTimeout(1200);
  const first = await p.evaluate(() => {
    const b = document.querySelector('[data-analytics-banner]'), s = getComputedStyle(b);
    return { tree: s.visibility === 'visible' && s.display !== 'none', stored: Object.keys(localStorage).length };
  });
  ok(`${w}x${h} first visit: the banner is in the page but invisible on the hero`, first.tree && await opacity(p) === '0');
  ok(`${w}x${h} first visit: nothing stored before an answer`, first.stored === 0, String(first.stored));
  await shot(p, `first-visit-${w}x${h}`);
  for (let k = 0; k < 5; k++) {
    await toScene(p, k);
    await p.waitForTimeout(200);
    ok(`${w}x${h} first visit: scene ${k} is uncovered`, await opacity(p) === '0');
  }
  await p.evaluate(() => scrollTo({ top: document.getElementById('agents').getBoundingClientRect().top + scrollY, behavior: 'instant' }));
  ok(`${w}x${h} first visit: the banner asks once the jobs are above the screen`, await bannerShows(p));
  await shot(p, `first-visit-banner-${w}x${h}`);
  await toScene(p, 4);
  await p.waitForTimeout(200);
  ok(`${w}x${h} first visit: scrolled back into the jobs, it steps aside`, await opacity(p) === '0');
  await p.context().close();
}));
{ // a first visit at an anchor below the jobs asks at once, at a job it waits, and Tab reaches a waiting banner
  const p = await page(1440, 900, { fresh: true }, url + '#price');
  ok('first visit at #price: the banner shows at once', await bannerShows(p));
  await p.context().close();
  const q = await page(1440, 900, { fresh: true }, url + '#done');
  await q.waitForTimeout(900);
  ok('first visit at #done: the banner waits', await opacity(q) === '0');
  await q.context().close();
  if (!wk) { // Safari tabs to links only with its keyboard setting on
    const t = await page(1440, 900, { fresh: true });
    await t.waitForTimeout(800);
    await t.keyboard.press('Tab');
    ok('the first Tab stop is the skip link, and it shows', await t.evaluate(() => { const e = document.activeElement; return e.classList.contains('skip') && e.getBoundingClientRect().left > 0; }));
    await t.keyboard.press('Tab');
    ok('first visit: the second Tab stop is in the banner, and it shows', await t.evaluate(() => !!document.activeElement.closest('[data-analytics-banner]')) && await opacity(t) === '1');
    await t.context().close();
  }
}

// A short window (a phone on its side, 200% zoom): the scenes stand one below the other and nothing is cut off or covered
await Promise.all([[844, 390], [667, 375], [720, 450], [640, 350], [568, 320], [1280, 560]].map(async ([w, h]) => {
  const p = await page(w, h);
  await p.waitForTimeout(600);
  const s = await p.evaluate(() => {
    const d = [...document.querySelectorAll('.desk')], title = document.querySelector('#agents h2');
    title.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = title.getBoundingClientRect();
    return {
      stacked: d.every((e, k) => k === 0 || e.getBoundingClientRect().top >= d[k - 1].getBoundingClientRect().bottom),
      shown: d.every(e => getComputedStyle(e).opacity === '1' && getComputedStyle(e).visibility === 'visible'), heading: title.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
      across: document.documentElement.scrollWidth - innerWidth,
    };
  });
  ok(`${w}x${h} short window: five scenes one below the other, the next heading free, no sideways scroll`, s.stacked && s.shown && s.heading && s.across <= 0, JSON.stringify(s));
  const fit = await p.evaluate(() => {
    const li = [...document.querySelectorAll('.list>li')].map(e => e.getBoundingClientRect());
    return { gaps: li.slice(1).map((r, k) => Math.round(r.top - li[k].bottom)) };
  });
  for (let k = 1; k < 5; k++) { // each scene comes on as it is scrolled to
    await p.evaluate(k => document.querySelectorAll('.desk')[k].scrollIntoView({ block: 'center', behavior: 'instant' }), k);
    await p.waitForTimeout(k === 2 ? 2500 : 1700);
    const f = await fits(p, k);
    ok(`${w}x${h} short window: the card of scene ${k} fits`, f.ok, JSON.stringify(f));
  }
  // wider than 1000 px the jobs are a plain list, one right under the other
  if (w <= 1000 && w > 600) ok(`${w}x${h} short window: 24 px between the jobs`, fit.gaps.length === 4 && fit.gaps.every(x => x === 24), fit.gaps.join());
  await p.click('.list a[href="#meetings"]');
  await p.waitForTimeout(1500);
  ok(`${w}x${h} short window: a job link goes to its scene`, await p.evaluate(() => { const r = document.querySelector('[data-job=meetings]').getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.3; }));
  await shot(p, `short-${w}x${h}`, true);
  await p.context().close();
}));

// The first screen and what follows it share one sky, and the pill is whole and clear of the line above it. On a
// phone the words stand under it.
await Promise.all([[1497, 900], [2400, 1300], [1920, 1080], [1280, 720], [1440, 800], [820, 1180], [600, 900], [390, 844], [320, 640]].map(async ([w, h]) => {
  const p = await page(w, h);
  await p.waitForTimeout(500);
  const m = await p.evaluate(() => {
    const box = s => document.querySelector(s).getBoundingClientRect(), moon = box('.hero .pill'), line = box('.hero .fine'), hero = box('.hero');
    return { cut: Math.max(moon.bottom - hero.bottom, moon.right - innerWidth, -moon.left), gap: moon.top - line.bottom, middle: moon.top + moon.height / 2 - hero.top, hero: hero.height };
  });
  ok(`${w}x${h} the pill is whole and clear of the line under the button`, m.cut <= 0 && m.gap > 0, JSON.stringify(m));
  if (w <= 600) ok(`${w}x${h} the words stand under the pill`, await p.evaluate(() => document.querySelector('.cap').getBoundingClientRect().top > document.querySelector('.hero .pill').getBoundingClientRect().bottom));
  await shot(p, `first-${w}x${h}`);
  const step = await seam(p);
  ok(`${w}x${h} no step in colour under the first screen`, step <= 1, String(step));
  await shot(p, `seam-${w}x${h}`);
  await p.context().close();
}));

// The "Done." scene plays once it is scrolled to: the row offers Add, it is pressed, and the call is in the calendar
await Promise.all([[1440, 900], [390, 844]].map(async ([w, h]) => {
  const p = await page(w, h);
  await toScene(p, 4);
  await p.waitForTimeout(2000);
  const before = await cardText(p, 'donecard');
  ok(`${w}x${h} the card offers Add first`, /Add/.test(before) && !ADDED.test(before), before);
  await p.waitForTimeout(5000);
  ok(`${w}x${h} then the call is in the calendar`, ADDED.test(await cardText(p, 'donecard')));
  await shot(p, `done-${w}x${h}`);
  await p.context().close();
}));

// Turned while open (a phone on its side and back): the five job links open their own scenes both ways round
{
  const p = await page(390, 844);
  await p.waitForTimeout(600);
  const jobs = ['dictation', 'rewrite', 'meetings', 'ask', 'done'];
  const there = ([k, tall]) => {
    const d = document.querySelectorAll('.desk')[k], r = d.getBoundingClientRect();
    return tall ? d.classList.contains('on') : r.top > -innerHeight * 0.2 && r.top < innerHeight * 0.5;
  };
  for (const [w, h] of [[844, 390], [390, 844], [844, 390], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(800);
    for (const [k, job] of jobs.entries()) {
      await p.evaluate(() => scrollTo({ top: document.querySelector('.jobs').offsetTop, behavior: 'instant' }));
      await p.waitForTimeout(150);
      await p.click(`.list a[href="#${job}"]`);
      const got = await p.waitForFunction(there, [k, h > w], { timeout: 6000 }).then(() => true, () => false);
      await p.waitForTimeout(600);
      ok(`turned to ${w}x${h}: the ${job} link opens its scene`, got && await p.evaluate(there, [k, h > w]));
    }
  }
  await p.context().close();
}

// Reduced motion and no JavaScript: the finished picture
await Promise.all([1440, 768, 390].map(async w => {
  const p = await page(w, w === 768 ? 1024 : w === 390 ? 844 : 900, { reducedMotion: 'reduce' });
  await p.evaluate(() => document.fonts.ready);
  const r = await p.evaluate(() => ({
    desks: [...document.querySelectorAll('.desk')].every(e => getComputedStyle(e).opacity === '1' && getComputedStyle(e).visibility === 'visible'),
    controls: [...document.querySelectorAll('#hold, .stop')].filter(e => e.offsetWidth).length,
  }));
  ok(`${w} reduced motion shows every scene and nothing moves`, r.desks && await animating(p) === 0 && r.controls === 0, JSON.stringify(r));
  for (const id of CARDS) ok(`${w} reduced motion: the card of ${id} is there`, (await cardText(p, id)).length > 20);
  ok(`${w} reduced motion: the phone holds its message`, (await phone(p)).state === 'turn');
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
  for (const id of CARDS) ok(`without JavaScript the card of ${id} is visible`, await p.locator(`#${id} .z-card`).isVisible());
  ok('without JavaScript there is the phone picture and no control that promises a try', await p.locator('#phone img').isVisible()
    && !await p.locator('#tip').isVisible() && !await p.locator('.snd').first().isVisible() && !await p.locator('.lng').first().isVisible() && !await p.locator('#hear').isVisible());
  await shot(p, 'nojs-1440', true);
  await p.context().close();
}
ok('no lookbehind in the script', !/\(\?<[=!]/.test(builtJs));
ok('no request off the site, no error answer and no error in the console', !bad.some(x => /^(\d+x\d+ (error|console)|network|http) /.test(x)));
console.log('word', engine, n + ' checks', bad.length ? bad : 'all pass');
await browser.close();
process.exit(bad.length ? 1 : 0);
