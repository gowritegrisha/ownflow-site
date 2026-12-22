// Checks the built home page in a headless browser through Playwright. It was first written for the reference design,
// and is run against the built page over http, with the checks the site's own rules add: the race button, every id, the six
// funnel ids in their order, the sections, no request off the site's own origin, no response of 400 or more.
// Widths 1440, 1024, 768 and 390; normal and reduced motion; with and without JavaScript. About a minute.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ <screenshot dir> [chrome|webkit]
// The screenshot folder has to be outside the repo. Playwright is not a dependency of the site: PLAYWRIGHT_MODULE names
// the package to load (default: playwright for Chrome, playwright-core for WebKit). Chrome is the installed Google
// Chrome; WebKit is the build that package ships with. Run one engine at a time: the checks open a dozen pages.
// The analytics choice is stored as "denied" before each load, so the banner does not sit over the page. The banner's
// own behaviour is in _tests/home.test.mjs.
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
// the seconds the race gives to speaking are set once, in build.py; the built script carries them
const SAY = '0:' + String(Number(builtJs.match(/FAST = (\d+),/)[1])).padStart(2, '0');

const b = wk ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
const bad = [];
let n = 0;
const ok = (t, v, x = '') => { n++; if (!v) bad.push(t + ' ' + x); };
const page = async (w, h = 900, x = {}, query = '') => {
  const { javaScriptEnabled = true, fresh = false, ...ctx } = x;
  const c = await b.newContext({ viewport: { width: w, height: h }, javaScriptEnabled, ...ctx });
  if (!fresh) await c.addInitScript(d => { try { localStorage.setItem('ownflow_analytics_consent', d); } catch (e) { /* no storage */ } }, denied);
  const p = await c.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => bad.push('error ' + e.message));
  p.on('console', m => m.type() === 'error' && bad.push('console ' + m.text()));
  p.on('request', r => /^https?:/.test(r.url()) && new URL(r.url()).origin !== origin && bad.push('network ' + r.url()));
  p.on('response', r => r.status() >= 400 && bad.push('http ' + r.status() + ' ' + r.url()));
  await p.goto(url + query);
  return p;
};
const shot = (p, name, full = false) => p.screenshot({ path: path.join(outDir, `${engine}-${name}.png`), fullPage: full });

await Promise.all([
  ...[1440, 1024, 768, 390].map(async w => {
    const p = await page(w, w < 500 ? 844 : 900);
    await p.waitForTimeout(1500); await shot(p, `live-${w}`); await p.waitForTimeout(3000);
    ok(w + ' voice is ahead of typing', await p.evaluate(() => document.querySelector('#b2').textContent.length > document.querySelector('#b1').textContent.length * 2));
    // the one button: there from the start, outside the element that describes the race, and it stops the race
    const btn = await p.evaluate(() => { const e = document.querySelector('#race'); return e && { label: e.textContent, id: e.dataset.ctaId, inImg: !!e.closest('[role=img]'), h: e.offsetHeight }; });
    ok(w + ' the race button shows from the start', btn && btn.label === 'Skip the typing' && btn.id === 'home-race_skip', JSON.stringify(btn));
    ok(w + ' the race button is outside role=img', btn && !btn.inImg); ok(w + ' the race button is 44 px', btn && btn.h >= 44, String(btn?.h));
    await p.focus('#race'); await p.keyboard.press('Enter');
    ok(w + ' the keyboard stops the race', await p.evaluate(() => document.querySelector('#t1').textContent + document.querySelector('#t2').textContent) === '0:23' + SAY);
    await p.waitForTimeout(100); // the button takes its new label and id once the click is handled
    ok(w + ' the race button keeps focus and reads Run it again', await p.evaluate(() => document.activeElement.id === 'race' && document.activeElement.textContent === 'Run it again' && document.activeElement.dataset.ctaId === 'home-race_again'));
    await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    ok(w + ' Run it again starts over, on the same button', await p.evaluate(() => document.activeElement.id === 'race' && document.activeElement.textContent === 'Skip the typing' && document.querySelector('#t1').textContent === '0:00'));
    await p.click('#race');
    ok(w + ' race ends at 23 and 8 seconds', await p.evaluate(() => document.querySelector('#t1').textContent + document.querySelector('#t2').textContent) === '0:23' + SAY);
    const r = await p.locator('.fast').boundingBox(), end = r.y + r.height;
    // the spec: the whole race is on the first screen and ends at 847 px at 1440 x 900; the Ownflow card ends at 712 px at 390 x 844
    // (WebKit sets the text a few px differently, so there the number is only held to the first screen)
    if (w === 1440) ok(w + ' race ends at 847 on the first screen', end <= 900 && (wk || Math.abs(end - 847) <= 3), String(end));
    if (w === 390) ok(w + ' the Ownflow card ends at 712', end <= 844 && (wk || Math.abs(end - 712) <= 3), String(end));
    await shot(p, `race-${w}`);
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += 400) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(120); }
    await p.waitForTimeout(5200);
    const s = await p.evaluate(() => ({
      o: document.documentElement.scrollWidth - innerWidth,
      q: document.querySelectorAll('.q:not(.on)').length + (document.querySelector('#s_lang p:last-child').classList.contains('on') ? 0 : 1),
      s: [...document.querySelectorAll('a,button,summary')].filter(e => e.offsetWidth && !e.classList.contains('sr') && e.offsetHeight < 44).map(e => e.textContent + e.offsetHeight),
    }));
    ok(w + ' overflow', s.o <= 0, String(s.o)); ok(w + ' every scene finishes', !s.q, String(s.q)); ok(w + ' targets', !s.s.length, s.s.join());
    ok(w + ' nothing keeps moving', await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length) === 0);
    await shot(p, `full-${w}`, true);
  }),
  // A first visit: nothing is stored, so the analytics banner is asked for. It has to keep off the race.
  ...[[1440, 900], [390, 664]].map(async ([w, h]) => {
    const p = await page(w, h, { fresh: true });
    await p.waitForTimeout(1500);
    const first = await p.evaluate(() => {
      const b = document.querySelector('[data-analytics-banner]'), r = b.getBoundingClientRect(), s = getComputedStyle(b);
      const race = document.querySelector('.race').getBoundingClientRect(), x = race.left + race.width / 2, y = Math.min(race.top + race.height / 2, innerHeight - 10);
      return { opacity: s.opacity, covers: b.contains(document.elementFromPoint(x, y)), tree: s.visibility === 'visible' && s.display !== 'none', stored: Object.keys(localStorage).length, top: r.top };
    });
    ok(w + ' first visit: the banner is in the page but invisible, the race is uncovered', first.opacity === '0' && !first.covers && first.tree, JSON.stringify(first));
    ok(w + ' first visit: nothing stored before an answer', first.stored === 0, String(first.stored));
    await shot(p, `first-visit-${w}`);
    await p.evaluate(() => scrollTo({ top: document.getElementById('top').getBoundingClientRect().bottom + scrollY + 40, behavior: 'instant' }));
    ok(w + ' first visit: the banner shows once the first section has left the screen', await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1', null, { timeout: 4000 }).then(() => true, () => false));
    await shot(p, `first-visit-banner-${w}`);
  }),
  (async () => { // a first visit at an anchor below the first section, and by keyboard
    const p = await page(1440, 900, { fresh: true }, '#price');
    ok('first visit at #price: the banner shows at once', await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1', null, { timeout: 4000 }).then(() => true, () => false));
    const q = await page(1440, 900, { fresh: true });
    await q.waitForTimeout(1200);
    await q.keyboard.press('Tab'); await q.keyboard.press('Tab');
    ok('first visit: the second Tab stop is in the banner, and it shows', await q.evaluate(() => !!document.activeElement.closest('[data-analytics-banner]') && getComputedStyle(document.querySelector('[data-analytics-banner]')).opacity === '1'));
  })(),
  ...[[1440, 789, 736], [1280, 700, 673], [1440, 900, 847]].map(async ([w, h, end]) => { // laptop windows: the race fits
    const p = await page(w, h, { reducedMotion: 'reduce' });
    const r = await p.locator('.fast').boundingBox();
    ok(`${w} x ${h}: the race ends at ${end}`, r.y + r.height <= h && (wk || Math.abs(r.y + r.height - end) <= 3), String(r.y + r.height));
  }),
  ...[320, 360].map(async w => { // narrow phones: nothing is cut off
    const p = await page(w, 640, { reducedMotion: 'reduce' });
    ok(w + ' no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(await p.evaluate(() => document.documentElement.scrollWidth)));
    await shot(p, `narrow-${w}`, true);
  }),
  (async () => { // the skip link (Safari tabs to links only with its keyboard setting on, so this is a Chrome check)
    if (wk) return;
    const p = await page(1440);
    await p.keyboard.press('Tab');
    ok('the first Tab stop is the skip link, and it shows', await p.evaluate(() => { const e = document.activeElement; return e.classList.contains('skip') && e.getBoundingClientRect().width > 50; }));
    await p.keyboard.press('Enter');
    ok('the skip link goes to main', await p.evaluate(() => location.hash === '#main'));
  })(),
  (async () => { // reduced motion
    const p = await page(1440, 900, { reducedMotion: 'reduce' });
    ok('reduced motion shows everything', await p.evaluate(() => [...document.querySelectorAll('.q')].every(e => getComputedStyle(e).opacity === '1')));
    ok('reduced motion: nothing runs, the race stands at second 8, no button', await p.evaluate(say => document.getAnimations().length === 0 && document.querySelector('#t1').textContent === say && document.querySelector('#t2').textContent === say && !document.querySelector('#race') && !document.documentElement.classList.contains('js'), SAY));
    await shot(p, 'reduced-1440', true);
  })(),
  (async () => { // no JavaScript
    const p = await page(1440, 900, { javaScriptEnabled: false });
    ok('without JavaScript the pictures are complete', await p.locator('.q').first().isVisible());
    ok('without JavaScript the race shows second 8 and the languages end on English', await p.evaluate(say => document.querySelector('#t1').textContent === say && [...document.querySelectorAll('#s_lang p')].filter(e => getComputedStyle(e).display !== 'none').length === 1, SAY));
    await shot(p, 'nojs-1440', true);
  })(),
  ...[768, 390].map(async w => { // reduced motion, for the comparison pictures
    const p = await page(w, w < 500 ? 844 : 900, { reducedMotion: 'reduce' });
    await shot(p, `reduced-${w}`, true);
  }),
  (async () => { // the page's rules: ids, anchors, funnel
    const p = await page(1440);
    await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      const ctl = [...document.querySelectorAll('a[href], button, summary, [role=button]')];
      const funnel = ['home-meetings_link', 'home-header_download', 'home-hero_download', 'home-close_download', 'home-pricing_link', 'home-connect_ai_link'];
      const ids = ctl.map(e => e.dataset.ctaId || '');
      const main = document.querySelector('main#main');
      return {
        noId: ctl.filter(e => !/^home-[a-z0-9_]+$/.test(e.dataset.ctaId || '')).map(e => e.outerHTML.slice(0, 80)),
        twice: ids.filter((id, i) => ids.indexOf(id) !== i),
        funnel: ids.filter(id => funnel.includes(id)).join() === funnel.join(),
        sections: [...document.querySelectorAll('main > section')].filter(s => !s.id || !s.hasAttribute('data-section-view')).map(s => s.className),
        sectionIds: [...document.querySelectorAll('main > section')].map(s => s.id).join(),
        strays: [...main.children].filter(e => e.tagName !== 'SECTION').map(e => e.tagName),
        meetings: document.querySelector('a[href="#meetings"]')?.dataset.ctaId,
        anchors: [...document.querySelectorAll('a[href^="#"]')].filter(a => a.getAttribute('href').length > 1 && !document.querySelector(a.getAttribute('href'))).map(a => a.getAttribute('href')),
        navs: [...document.querySelectorAll('nav')].map(e => e.getAttribute('aria-label')).join(),
        footerLogIn: !!document.querySelector('footer.site-footer a[href="account.html"]'),
        footer: !!document.querySelector('footer.site-footer nav h4') && document.querySelectorAll('footer.site-footer ul').length === 1,
        brokenIcons: [...document.querySelectorAll('svg path')].filter(e => !/^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/.test(e.getAttribute('d') || '')).length,
        sprite: ['ec', 'gm', 'ml'].filter(id => !document.querySelector('symbol#' + id)),
      };
    });
    ok('every link, button and summary has a unique home id', !r.noId.length && !r.twice.length, r.noId.concat(r.twice).join(' | '));
    ok('the six funnel ids keep their names and take the order of this page', r.funnel);
    ok('Calls in the header is home-meetings_link', r.meetings === 'home-meetings_link', r.meetings);
    ok('every section has an id and data-section-view, in the right order', !r.sections.length && r.sectionIds === 'top,dictation,meetings,afternoon,iphone,price,close', r.sectionIds + ' ' + r.sections.join());
    ok('main holds only sections', !r.strays.length, r.strays.join());
    ok('every in-page link finds its target', !r.anchors.length, r.anchors.join());
    ok('the footer has its nav, Legal heading and the one list', r.footer);
    ok('the two navigations are named, and Log in is in the footer', r.navs === 'Main,Footer' && r.footerLogIn, r.navs + ' ' + r.footerLogIn);
    ok('no icon path is missing, no symbol is missing', r.brokenIcons === 0 && !r.sprite.length, r.brokenIcons + ' ' + r.sprite.join());
  })(),
]);
if (!wk) { // contrast of real page text on its own background: the same method as the reference design's check, which skips the hero, the sunset strip and the keyboard keys
  const p = await page(1440, 900, {}, '?still=1');
  const c = await p.evaluate(() => {
    const V = s => s.match(/[\d.]+/g).map(Number), L = v => { v = v.slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, low = [];
    for (const e of document.querySelectorAll('body *')) {
      if (!e.offsetWidth || !e.innerText || e.closest('.kr,.hero,.dusk,.sr') || ![...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) continue;
      let q = e, bgs = [[11, 17, 32]];
      while (q) { const y = getComputedStyle(q), x = V(y.backgroundColor), g = (y.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(V).filter(v => (v[3] ?? 1) === 1); if (y.backgroundImage.startsWith('linear') && g.length) { bgs = g; break; } if ((x[3] ?? 1) > .9) { bgs = [x]; break; } q = q.parentElement; }
      const A = L(V(getComputedStyle(e).color)), r = Math.min(...bgs.map(L).map(B => (Math.max(A, B) + .05) / (Math.min(A, B) + .05)));
      if (r < 4.5) low.push(e.innerText.slice(0, 24) + ' ' + r.toFixed(1));
    }
    return low;
  });
  ok('contrast', !c.length, c.join('; '));
}
ok('no lookbehind in the script', !/\(\?<[=!]/.test(builtJs));
console.log('day', engine, n + ' checks', bad.length ? bad : 'all pass');
await b.close();
process.exit(bad.length ? 1 : 0);
