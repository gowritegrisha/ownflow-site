// The browsers of the checks that try the page (try-home, steady-home, touch-home). Headless; the recordings play at
// volume 0, so a run is silent while everything else about the sound stays as it is. The analytics banner is answered
// with "no" beforehand. PLAYWRIGHT_MODULE names Playwright, as for check-home-v6.
import { createRequire } from 'node:module';

export const [url, ...args] = process.argv.slice(2);
if (!url || !/^http/.test(url)) {
  console.error(`usage: node ${process.argv[1].split('/').pop()} <page url> [chrome|webkit] [names]`);
  process.exit(2);
}
export const engine = args[0] || 'chrome';
const wk = engine === 'webkit';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || (wk ? 'playwright-core' : 'playwright'));
const consent = Number((await (await fetch(new URL('analytics.js', url))).text()).match(/CONSENT_VERSION = (\d+)/)[1]);
const denied = JSON.stringify({ choice: 'denied', version: consent, saved_at: new Date().toISOString() });

export const launch = (flags = []) => (wk ? pw.webkit.launch() : pw.chromium.launch({ channel: 'chrome', args: flags }));

// a page in its own context
export const newPage = async (browser, options = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(d => {
    try { localStorage.setItem('ownflow_analytics_consent', d); } catch (e) { /* no storage */ }
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { this.volume = 0; return play.call(this); };
  }, denied);
  return { context, page: await context.newPage() };
};

// Brings scene n to the screen. On a phone every job is a block with its own window, which is scrolled to; where the
// five share one place, the position in the section picks the scene. At is where in that scene's stretch to stop
export const toScene = (page, n, at = 0.5) => page.evaluate(([n, at]) => {
  const d = document.querySelectorAll('.desk')[n];
  if (d.closest('li')) return d.scrollIntoView({ block: 'center', behavior: 'instant' });
  const J = document.querySelector('.jobs');
  scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (n + at) / 5, behavior: 'instant' });
}, [n, at]);

export const close = browser => Promise.race([browser.close(), new Promise(done => setTimeout(done, 3000))]);
