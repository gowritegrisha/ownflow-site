// Checks the built pricing page in a headless browser through Playwright, over http: the design's own checks at its six
// sizes and two short windows (header, targets, ids, clipped text, the two paid buttons, the styles,
// the privacy switch, the comparison), then the site's rules: payments off, nothing stored or sent before an answer, reduced
// motion, no JavaScript, no request off the site's own origin, no response of 400 or more and no error in the console.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ <screenshot dir> [chrome|webkit]
// The screenshot folder has to be outside the repo. PLAYWRIGHT_MODULE and the engines work as in check-home-v6.mjs.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [root, outDir, engine = 'chrome'] = process.argv.slice(2);
if (!root || !outDir || !['chrome', 'webkit'].includes(engine)) {
  console.error('usage: node check-pricing.mjs <site url> <screenshot dir> [chrome|webkit]');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const wk = engine === 'webkit';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || (wk ? 'playwright-core' : 'playwright'));
const url = new URL('pricing', root).href;
const origin = new URL(url).origin;
const consent = Number((await (await fetch(new URL('analytics.js', url))).text()).match(/CONSENT_VERSION = (\d+)/)[1]);
const denied = JSON.stringify({ choice: 'denied', version: consent, saved_at: new Date().toISOString() });

const browser = wk ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
const bad = [];
let n = 0;
const ok = (t, v, x = '') => { n++; if (!v) bad.push(t + ' ' + x); };
const page = async (w, h, x = {}, address = url) => {
  const { javaScriptEnabled = true, fresh = false, ...ctx } = x;
  const c = await browser.newContext({ viewport: { width: w, height: h }, javaScriptEnabled, timezoneId: 'Europe/Madrid', ...ctx });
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
const shot = (p, name, full = false) => p.screenshot({ path: path.join(outDir, `${engine}-pricing-${name}.png`), fullPage: full });
// scroll through once, so that pictures that load on the way are there
const walk = async p => {
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(90); }
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
};

const SIZES = [[1440, 900], [1000, 800], [768, 1024], [601, 900], [390, 844], [320, 640], [844, 390], [720, 450]];
for (const [w, h] of SIZES) {
  const size = `${w}x${h}`;
  const p = await page(w, h);
  await p.waitForTimeout(3600);
  const r = await p.evaluate(() => {
    const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', q = s => [...document.querySelectorAll(s)],
      ids = q('[data-cta-id]').map(e => e.dataset.ctaId), box = e => e.getBoundingClientRect(), hd = q('.site-header a').filter(vis).map(box);
    return {
      over: document.documentElement.scrollWidth - innerWidth,
      small: q('a,button,summary').filter(e => vis(e) && !e.closest('p') && !e.matches('.skip') && box(e).height < (e.closest('.chips') && innerWidth > 600 ? 29.9 : 43.9)).map(e => e.dataset.ctaId || e.textContent),
      dup: ids.filter((x, i) => ids.indexOf(x) !== i),
      noid: q('a,button,summary').filter(e => !e.dataset.ctaId).length,
      dead: q('a').filter(e => !e.getAttribute('href') || e.getAttribute('href') === '#').length,
      head: Math.max(...hd.map(x => x.bottom)) <= box(q('h1')[0]).top,
      row: new Set(hd.map(x => Math.round(x.top + x.height / 2))).size,
      clip: q('.go,.pp,.up li,.buy dd,.zc,.zt,.pg,.rwk>div,.tx2 li,#compare th,#compare td').filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1).map(e => e.className + e.textContent.slice(0, 30)),
      free: q('.free .go').filter(vis).length,
      edge: Math.max(...[['.site-header .w', '.in'], ['.site-footer .w', '.in'], ['.here', '.pv .in']].map(([a, z]) => Math.max(Math.abs(box(q(a)[0]).left - box(q(z)[0]).left), Math.abs(box(q(a)[0]).right - box(q(z)[0]).right)))),
      sec: q('main section').length === 6 && q('main section').every(e => e.id || e.classList.contains('cmp')) && !q('[data-section-view]').length,
      pictures: q('img').filter(e => e.getAttribute('loading') !== 'lazy').every(e => e.complete && e.naturalWidth > 0),
    };
  });
  ok(`${size} no sideways scroll`, r.over <= 0, String(r.over));
  ok(`${size} targets`, !r.small.length, r.small.join());
  ok(`${size} every control has one id`, !r.dup.length && !r.noid, `${r.dup} ${r.noid}`);
  ok(`${size} no dead link`, !r.dead);
  ok(`${size} header above the heading, in one row`, r.head && r.row === 1, `${r.head} ${r.row}`);
  ok(`${size} nothing clipped`, !r.clip.length, r.clip.join());
  ok(`${size} one Free button`, r.free === 1, String(r.free));
  ok(`${size} header, footer and sections share their edges`, r.edge <= 1, String(r.edge));
  ok(`${size} six sections, none counted`, r.sec);
  ok(`${size} pictures loaded`, r.pictures);

  ok(`${size} euros`, await p.locator('.pro .pr small').textContent() === '€' && /Tax included/.test(await p.locator('.max .fine').textContent()));
  for (const plan of ['pro', 'max']) {
    await p.focus(`[data-buy=${plan}]`);
    await p.keyboard.press('Enter');
    ok(`${size} ${plan} only answers`, p.url() === url && /nothing is charged/.test(await p.locator(`[data-buy-note=${plan}]`).textContent()));
  }
  ok(`${size} no sideways scroll after the notes`, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0);
  if (w === 1440 || w === 390) await p.locator('#plans').screenshot({ path: path.join(outDir, `${engine}-pricing-notes-${w}.png`) });
  const texts = new Set([await p.locator('#wt').textContent()]);
  for (const style of ['fix', 'formal', 'friendly', 'warmer', 'bullet_points', 'shorter']) {
    await p.click(`[data-m=${style}]`);
    texts.add(await p.locator('#wt').textContent());
    ok(`${size} style ${style}`, await p.locator('.chips [aria-pressed=true]').count() === 1);
  }
  ok(`${size} six styles, nothing crossed out`, texts.size === 6 && await p.locator('#included del, #included s').count() === 0, String(texts.size));
  ok(`${size} the Rewrite card leaves the marked text free`, await p.evaluate(() => document.querySelector('.ml mark').getBoundingClientRect().bottom <= document.querySelector('.zc').getBoundingClientRect().top + 1));
  ok(`${size} dictation on the Mac comes first`, await p.evaluate(() => /Dictate/.test(document.querySelector('#included h3').textContent) && !document.querySelector('#included figure')));
  await p.click('[data-w=cloud]');
  await p.waitForTimeout(700);
  ok(`${size} the cloud column`, await p.locator('.up').isVisible());
  if (w === 1440 || w === 390) await p.locator('#data').screenshot({ path: path.join(outDir, `${engine}-pricing-cloud-${w}.png`) });
  await p.keyboard.press('ArrowLeft');
  ok(`${size} back to the Mac by arrow`, !(await p.locator('.up').isVisible()));
  // the comparison stands open: every cell has words or a tick drawn, and the screen reader's Yes and No take no room
  const cells = await p.evaluate(() => [...document.querySelectorAll('#compare tbody td')].map(td => {
    const tick = td.querySelector('svg'), hidden = td.querySelector('.vh');
    return { empty: !td.innerText.trim() && !tick, tick: tick ? Math.round(tick.getBoundingClientRect().width) : 21, hidden: hidden ? hidden.getBoundingClientRect().width <= 1 : true };
  }));
  ok(`${size} the comparison is open, each cell filled and each tick drawn`, await p.locator('#compare table').isVisible() && cells.length > 20 && cells.every(c => !c.empty && c.tick === 21 && c.hidden), JSON.stringify(cells.filter(c => c.empty || c.tick !== 21 || !c.hidden)));
  if (w === 1440 || w === 390) await p.locator('#compare').screenshot({ path: path.join(outDir, `${engine}-pricing-comparison-${w}.png`) });
  await p.context().close();
}

// The three prices are on the first screen of a computer, and the comparison with its heading fits one screen
{
  const p = await page(1440, 900, {}, url + '?still=1');
  await p.evaluate(() => document.fonts.ready);
  ok('1440x900 the three prices are on the first screen', await p.evaluate(() => [...document.querySelectorAll('.stop .pr')].every(e => e.getBoundingClientRect().bottom <= innerHeight)));
  await shot(p, 'first-1440x900');
  await p.context().close();
}
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const p = await page(w, h, {}, url + '?still=1');
  await p.evaluate(() => document.fonts.ready);
  const tall = await p.evaluate(() => document.querySelector('#compare table').getBoundingClientRect().bottom - document.querySelector('#compare h2').getBoundingClientRect().top);
  ok(`${w}x${h} the comparison with its heading fits one screen`, tall <= h, String(tall));
  await p.context().close();
}

// The whole page as a visitor sees it, for the eye; 844 x 390 is a phone on its side
for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
  const p = await page(w, h);
  await walk(p);
  await p.waitForTimeout(3000);
  await shot(p, `full-${w}x${h}`, true);
  await shot(p, `window-${w}x${h}`);
  await p.context().close();
}

// Reduced motion: nothing moves, the finished picture stands, the Mac window has its text
for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]]) {
  const p = await page(w, h, { reducedMotion: 'reduce' });
  await p.evaluate(() => document.fonts.ready);
  await walk(p);
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({
    running: document.getAnimations().filter(a => a.playState === 'running').length,
    hidden: [...document.querySelectorAll('#dict .w, .said .w')].filter(e => getComputedStyle(e).opacity !== '1').length,
  }));
  ok(`${w} reduced motion: nothing moves and every word stands`, r.running === 0 && r.hidden === 0, JSON.stringify(r));
  await shot(p, `reduced-${w}`, true);
  await p.context().close();
}

// Euros for everyone, a US time zone included, with no switch to dollars
{
  const p = await page(1280, 800, { timezoneId: 'America/New_York' });
  const signs = (await p.locator('[data-u]').allTextContents()).join('');
  ok('New York sees euros and no switch', signs === '€€€' && await p.locator('[data-currency]').count() === 0, signs);
  await p.context().close();
}

// Without JavaScript the paid buttons download, and every line about the cloud is shown
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const p = await page(w, h, { javaScriptEnabled: false });
  ok(`${w} without JavaScript the paid buttons download`, /^download$/.test(await p.locator('[data-buy=max]').getAttribute('href')) && await p.locator('.max .pr').isVisible());
  ok(`${w} without JavaScript the cloud column stands, with no switch`, await p.locator('.up li').first().isVisible() && !(await p.locator('.sw').isVisible()));
  await shot(p, `nojs-${w}`, true);
  await p.context().close();
}

// The Mac app's Upgrade link
for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
  const p = await page(w, h, {}, url + '?plan=pro');
  await p.waitForTimeout(600);
  const top = await p.evaluate(() => Math.round(document.querySelector('.stop.pro').getBoundingClientRect().top));
  ok(`${w}x${h} ?plan=pro brings the Pro card into view`, top >= 0 && top < 80, String(top));
  await p.context().close();
}

// A first visit: the banner waits until the plans are above the screen, so it covers no part of them on the way down or
// back up, with ?plan= too. It shows on focus, and nothing is stored before an answer, through the paid buttons too.
const banner = p => p.evaluate(() => {
  const b = document.querySelector('[data-analytics-banner]'), shows = getComputedStyle(b).opacity !== '0';
  const a = b.getBoundingClientRect(), z = document.getElementById('plans').getBoundingClientRect();
  const across = Math.max(0, Math.min(a.right, z.right) - Math.max(a.left, z.left));
  const down = Math.max(0, Math.min(a.bottom, z.bottom, innerHeight) - Math.max(a.top, z.top, 0));
  return { shows, covers: shows ? Math.round(across * down) : 0 };
});
for (const [w, h] of [[1440, 900], [390, 844], [390, 664]]) {
  for (const query of ['', '?plan=pro', '?plan=max']) {
    const at = `${w}x${h}${query} first visit:`;
    const p = await page(w, h, { fresh: true }, url + query);
    await p.waitForTimeout(1000);
    ok(`${at} the banner is in the page and waits`, !(await banner(p)).shows);
    if (!query) await shot(p, `first-visit-${w}x${h}`);
    await p.focus('[data-buy=pro]');
    await p.keyboard.press('Enter');
    const kept = await p.evaluate(() => Object.keys(localStorage).length + Object.keys(sessionStorage).length);
    ok(`${at} nothing stored before an answer`, kept === 0, String(kept));
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    const down = [];
    for (let y = 0; y < H; y += 160) down.push(y);
    let most = 0, shown = false;
    for (const y of [...down, ...down.slice().reverse()]) {
      await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y);
      await p.waitForTimeout(40);
      const now = await banner(p);
      most = Math.max(most, now.covers);
      shown = shown || now.shows;
    }
    ok(`${at} it covers no part of the plans`, most === 0, `${most} px`);
    ok(`${at} it asks once the plans are above the screen`, shown);
    if (!query) {
      await p.evaluate(() => scrollTo({ top: document.getElementById('included').getBoundingClientRect().top + scrollY, behavior: 'instant' }));
      await p.waitForTimeout(200);
      await shot(p, `first-visit-banner-${w}x${h}`);
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await p.waitForTimeout(200);
      await p.focus('[data-analytics-choice=denied]');
      ok(`${at} focus shows it at once`, (await banner(p)).shows);
    }
    await p.context().close();
  }
}

ok('no request off the site, no error answer and no error in the console', !bad.some(x => /^(\d+x\d+ (error|console)|network|http) /.test(x)));
console.log('pricing', engine, n + ' checks', bad.length ? bad : 'all pass');
await browser.close();
process.exit(bad.length ? 1 : 0);
