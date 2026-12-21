// Checks the built home page in a headless browser through Playwright: behaviour, layout and accessibility at 1440,
// 1180, 768 and 390 px, with normal and reduced motion. About a minute.
//   python3 -m http.server 8090 --bind 127.0.0.1 &
//   node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ <screenshot dir> [chrome|webkit]
// The screenshot folder has to be outside the repo. The page is served over http, because the font, the images and the
// script are separate files.
// Playwright is not a dependency of the site. PLAYWRIGHT_MODULE names the package to load (default: playwright for
// Chrome, playwright-core for WebKit). Chrome is the installed Google Chrome. WebKit is the build that package ships
// with, so install nothing new for it.
// The analytics choice is stored as "denied" before each load, so the banner does not sit over the page. The banner's
// own behaviour is in _tests/analytics.test.mjs.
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

const b = wk ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
const out = {}, bad = [];
const ok = (n, v, note = '') => { out[n] = v ? 'ok' : 'FAIL ' + note; if (!v) bad.push(n + ' ' + note); };
const page = async (w, h = 900, x = {}) => {
  const { javaScriptEnabled = true, ...ctx } = x;
  const c = await b.newContext({ viewport: { width: w, height: h }, javaScriptEnabled, ...ctx });
  await c.addInitScript(d => { try { localStorage.setItem('ownflow_analytics_consent', d); } catch (e) { /* no storage */ } }, denied);
  const p = await c.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', e => bad.push('error ' + e.message));
  p.on('console', m => m.type() === 'error' && bad.push('console ' + m.text()));
  p.on('request', r => /^https?:/.test(r.url()) && new URL(r.url()).origin !== origin && bad.push('network ' + r.url()));
  p.on('response', r => r.status() >= 400 && bad.push('http ' + r.status() + ' ' + r.url()));
  await p.goto(url);
  return p;
};
const sel = p => p.textContent('#tabs [aria-selected=true]'), wait = (p, ms) => p.waitForTimeout(ms), until = (p, f, a, ms = 16000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const text = (p, s, n) => until(p, ([s, n]) => (document.querySelector(s)?.textContent || '').includes(n), [s, n]), has = (p, s) => until(p, s => !!document.querySelector(s), s), tab = (p, n) => text(p, '#tabs [aria-selected=true]', n);
const shot = (p, name) => p.screenshot({ path: path.join(outDir, `${engine}-${name}.png`) });

await Promise.all([
  (async () => { // autoplay, words landing, pause
    const p = await page(1440); ok('starts on dictation', await sel(p) === 'Dictate anywhere'); ok('bubble shows live words', await text(p, '.s1.on .tx', 'invitations')); await shot(p, 'live-1'); const r = await p.locator('.c1').boundingBox(); ok('landing field above the fold at 1440x900', r.y + r.height <= 900, String(r.y + r.height));
    ok('words land in Slack', await text(p, '.w1', 'five teams')); ok('advances by itself', await tab(p, 'Transcribe'));
    await wait(p, 3000); await shot(p, 'live-2'); await p.click('#pp'); const t = await sel(p); ok('pause shows the finished scene', await p.locator('#app1 .tl.on').count() === 7); await wait(p, 8300); ok('pause holds', t === await sel(p)); ok('pause freezes CSS motion', await p.evaluate(() => document.getAnimations().every(a => a.playState !== 'running')));
  })(),
  (async () => { // keyboard
    const p = await page(1440); await p.focus('#tab0'); await p.keyboard.press('ArrowRight'); ok('arrow right', await sel(p) === 'Transcribe meetings'); await p.keyboard.press('End'); ok('End key', await sel(p) === 'On your iPhone'); ok('focus follows', await p.evaluate(() => document.activeElement.id) === 'tab5');
    ok('phone keyboard listens', await has(p, '#stage .kb.on')); await wait(p, 1800); await shot(p, 'live-phone'); ok('phone in front', await p.evaluate(() => getComputedStyle(document.querySelector('#stage>.ph')).zIndex) === '4'); await wait(p, 6200); ok('a chosen tab does not rotate', await sel(p) === 'On your iPhone');
    await p.keyboard.press('ArrowLeft'); ok('claude checklist', await has(p, '.r7.on'));
  })(),
  (async () => { // sections that start on scroll
    const p = await page(1440); await p.locator('#con').scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('#con').scrollIntoView({ block: 'center', behavior: 'instant' })); ok('day window fills', await until(p, () => !document.querySelector('#app2 .a:not(.on)'))); await shot(p, 'live-day');
    await p.evaluate(() => document.querySelector('#hold').scrollIntoView({ block: 'center', behavior: 'instant' })); ok('iPhone app demo plays', await has(p, '#hold .sess.on')); await wait(p, 2500); await shot(p, 'live-app'); await p.click('#sw button:nth-child(2)'); ok('keyboard demo plays', await has(p, '#hold .kb.on'));
    await p.click('#pz'); ok('iPhone pause', await p.locator('#hold .bu.new.on').count() === 1);
  })(),
  ...[1440, 1180, 768, 390].map(async w => {
    const p = await page(w, w < 500 ? 844 : 1000); // small steps and a pause on each, so that the observers that reveal the cards get a frame at every height, even when many pages run at once
    for (let y = 0; y < 14000; y += 400) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await wait(p, 120); } await wait(p, 900);
    const r = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      // a link that is only for a screen reader's skip is 1 px until it has focus
      small: [...document.querySelectorAll('button,a,summary')].filter(e => e.offsetWidth && !e.classList.contains('sr')).filter(e => { let h = e.offsetHeight; const a = getComputedStyle(e, ':after'); if (a.content !== 'none' && a.position === 'absolute' && e.closest('header')) h += 10; return h < 44 && !e.closest('footer'); }).map(e => e.textContent.trim() + ' ' + e.offsetHeight),
      hidden: [...document.querySelectorAll('[data-in]')].filter(e => !e.classList.contains('in')).length,
    }));
    ok(w + ' no sideways scroll', r.over <= 0, String(r.over)); ok(w + ' 44 px targets', !r.small.length, r.small.join()); ok(w + ' cards appear', !r.hidden, String(r.hidden)); await p.screenshot({ path: path.join(outDir, `${engine}-${w}.png`), fullPage: true });
  }),
  (async () => { const p = await page(390, 844); await p.click('.menu summary'); await p.click('.menu a[href="#plans"]'); ok('mobile menu', await until(p, () => { const y = document.querySelector('#plans').getBoundingClientRect().top; return y > -60 && y < 200 && !document.querySelector('.menu').open; }, null, 8000)); })(),
  (async () => { const p = await page(1440, 900, { reducedMotion: 'reduce' }); await wait(p, 400); ok('reduced motion: nothing moves', await p.evaluate(() => document.getAnimations().length) === 0); ok('reduced motion: finished frame', (await p.textContent('.w2')).includes('read-only')); await p.click('#tab4'); ok('reduced motion: tabs still work', await p.locator('.r7.on').count() === 1); ok('reduced motion: all content visible', await p.locator('#app2 .a:not(.on)').count() === 0); })(),
  // checks that the port adds: the site's own rules for this page
  (async () => { // no JavaScript: both windows show their last frame and the tab strip stays hidden
    const p = await page(1440, 900, { javaScriptEnabled: false });
    const r = await p.evaluate(() => ({
      tabs: getComputedStyle(document.querySelector('#tabs')).display,
      sw: getComputedStyle(document.querySelector('#sw')).display,
      app1: document.querySelectorAll('#app1 .a:not(.on), #app1 .dr.new:not(.on)').length,
      app2: document.querySelectorAll('#app2 .a:not(.on)').length,
      words1: document.querySelector('#app1 .w1')?.textContent || '', words2: document.querySelector('#app1 .w2')?.textContent || '',
      read: document.querySelector('#app2')?.textContent.includes('Two things need you before lunch') ?? false,
      line: document.querySelector('#app1 .stat')?.textContent || '',
    }));
    ok('no JavaScript: tab strip hidden', r.tabs === 'none', r.tabs); ok('no JavaScript: iPhone switch hidden', r.sw === 'none', r.sw);
    ok('no JavaScript: Dictate window is on its last frame', !r.app1 && r.words1.includes('five teams') && r.words2.includes('read-only') && r.line.includes('⌥ ⌘ to talk'), JSON.stringify(r));
    ok('no JavaScript: day window is on its last frame', !r.app2 && r.read);
    await p.screenshot({ path: path.join(outDir, `${engine}-nojs.png`), fullPage: true });
  })(),
  (async () => { // the page's rules: ids, anchors, funnel
    const p = await page(1440);
    const r = await p.evaluate(() => {
      const ctl = [...document.querySelectorAll('a[href], button, summary, [role=button]')];
      const funnel = ['home-header_download', 'home-hero_download', 'home-meetings_link', 'home-connect_ai_link', 'home-close_download', 'home-pricing_link'];
      const ids = ctl.map(e => e.dataset.ctaId || '');
      return {
        noId: ctl.filter(e => !/^home-[a-z0-9_]+$/.test(e.dataset.ctaId || '')).map(e => e.outerHTML.slice(0, 80)),
        twice: ids.filter((id, i) => ids.indexOf(id) !== i),
        funnel: ids.filter(id => funnel.includes(id)).join() === funnel.join(),
        sections: [...document.querySelectorAll('main > section')].filter(s => !s.id || !s.hasAttribute('data-section-view')).map(s => s.className),
        dictation: !!document.getElementById('dictation') && document.getElementById('dictation').compareDocumentPosition(document.getElementById('tabs')) & 4,
        meetings: !!document.getElementById('meetings'),
        tabIds: [...document.querySelectorAll('[role=tab]')].map(e => e.dataset.ctaId).join(),
        brokenIcons: [...document.querySelectorAll('svg path')].filter(e => !/^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/.test(e.getAttribute('d') || '')).length,
      };
    });
    ok('every link, button and summary has a unique home id', !r.noId.length && !r.twice.length, r.noId.concat(r.twice).join(' | '));
    ok('the six funnel ids keep their order', r.funnel); ok('every section has an id and data-section-view', !r.sections.length, r.sections.join());
    ok('#dictation is above the tab strip', !!r.dictation); ok('#meetings exists', r.meetings);
    ok('tabs have their own ids', r.tabIds === ['dictate', 'transcribe', 'local_cloud_bot', 'next_steps', 'ask_notes', 'iphone'].map(n => 'home-app_demo_tab_' + n).join(), r.tabIds);
    ok('no icon path is missing', r.brokenIcons === 0, String(r.brokenIcons));
  })(),
]);
if (!wk) { // contrast of real page text on its own background
  const p = await page(1440); const c = await p.evaluate(() => { const L = v => { v = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, low = []; for (const e of document.querySelectorAll('p,li,h1,h2,h3,a,em,summary,button,small')) { if (!e.offsetWidth || e.closest('[aria-hidden=true]') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const m = getComputedStyle(e).color.match(/[\d.]+/g).map(Number), a = m[3] ?? 1; let bg = [8, 9, 10], q = e; while (q && q !== document.body) { const x = getComputedStyle(q).backgroundColor.match(/[\d.]+/g).map(Number); if ((x[3] ?? 1) === 1) { bg = x.slice(0, 3); break; } q = q.parentElement; } const f = m.slice(0, 3).map((x, k) => x * a + bg[k] * (1 - a)), A = L(f), B = L(bg), r = (Math.max(A, B) + .05) / (Math.min(A, B) + .05); if (r < 4.5) low.push(e.textContent.trim().slice(0, 30) + ' ' + r.toFixed(2)); } return low; }); ok('contrast 4.5', !c.length, c.join('; '));
}
ok('no lookbehind', !/\(\?<[=!]/.test(builtJs));
console.log(engine, Object.keys(out).length + ' checks', bad.length ? bad : 'all pass');
await b.close();
process.exit(bad.length ? 1 : 0);
