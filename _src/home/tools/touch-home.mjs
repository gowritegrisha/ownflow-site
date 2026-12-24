// Touch on the two keys, with a phone's rules for sound: a tap, a long touch, a swipe, and the iPhone case, where the
// browser lets a page play only when the finger lifts. Playwright can hold and drag a finger in Chrome only (over the
// DevTools protocol), so WebKit runs the two taps.
//   node _src/home/tools/serve-home.mjs 8090 &
//   PLAYWRIGHT_MODULE=<path> node _src/home/tools/touch-home.mjs http://127.0.0.1:8090/ [chrome|webkit]
import { url, engine, launch, newPage, close } from './browser.mjs';

const chrome = engine === 'chrome';
const browser = await launch(['--autoplay-policy=user-gesture-required']);
const bad = [];
let n = 0;
const ok = (t, v, x = '') => { n++; if (!v) bad.push(`${t} ${x}`); };

const one = async (name, run, refuse = false) => {
  const { context, page } = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, ...(chrome ? { isMobile: true } : {}) });
  page.on('pageerror', e => bad.push(`${name} error ${e.message}`));
  // as on an iPhone: play() is refused until a finger has lifted from the screen
  await page.addInitScript(refuse => {
    let may = !refuse;
    addEventListener('touchend', () => { may = true; }, true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.touchedSound = this;
      return may ? play.call(this) : Promise.reject(new DOMException('', 'NotAllowedError'));
    };
  }, refuse);
  await page.goto(url);
  await page.evaluate(() => { const J = document.querySelector('.jobs'); scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * .1, behavior: 'instant' }); });
  await page.waitForTimeout(500);
  const box = await page.locator('#hk').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const cdp = chrome ? await context.newCDPSession(page) : null;
  const finger = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  const state = () => page.evaluate(() => ({
    tip: (document.querySelector('#tip b') || document.querySelector('#tip')).textContent, pill: document.querySelector('.pl').dataset.st,
    down: document.querySelector('[data-job=dictation]').classList.contains('down'),
    playing: !!window.touchedSound && !window.touchedSound.paused, scroll: Math.round(scrollY),
  }));
  await run({ page, x, y, finger, state, wait: ms => page.waitForTimeout(ms) });
  await context.close();
};

await one('tap', async ({ page, x, y, state, wait }) => {
  await page.touchscreen.tap(x, y);
  await wait(1700);
  const a = await state();
  ok('a tap plays and keeps the keys down', a.down && a.playing && a.tip === 'Held down for you.', JSON.stringify(a));
  await page.touchscreen.tap(x, y);
  await wait(1700);
  const z = await state();
  ok('a second tap lets go', !z.down && !z.playing && z.pill === 'done', JSON.stringify(z));
});
await one('refused tap', async ({ page, x, y, state, wait }) => {
  await page.touchscreen.tap(x, y);
  await wait(1700);
  const a = await state();
  ok('where sound waits for the lift, a tap still plays', a.down && a.playing, JSON.stringify(a));
}, true);
if (chrome) {
  await one('long touch', async ({ y, finger, state, wait }) => {
    await finger('touchStart', y);
    await wait(1500);
    const a = await state();
    ok('a long touch holds', a.down && a.playing && a.tip === 'Keep holding.', JSON.stringify(a));
    await finger('touchEnd');
    await wait(1700);
    const z = await state();
    ok('and lifting lets go', !z.down && !z.playing && z.pill === 'done', JSON.stringify(z));
  });
  await one('long touch, sound refused', async ({ y, finger, state, wait }) => {
    await finger('touchStart', y);
    await wait(1200);
    const a = await state();
    ok('a long first touch says to let go to hear it', a.down && !a.playing && a.tip === 'Let go to hear it.', JSON.stringify(a));
    await finger('touchEnd');
    await wait(1700);
    const z = await state();
    ok('and the voice starts when the finger lifts', z.down && z.playing, JSON.stringify(z));
  }, true);
  await one('swipe', async ({ y, finger, state, wait }) => {
    const before = await state();
    await finger('touchStart', y);
    await wait(30);
    for (let i = 1; i < 16; i++) { await finger('touchMove', y - i * 14); await wait(16); }
    await finger('touchEnd');
    await wait(700);
    const z = await state();
    // the press is taken back when the browser starts to scroll: nothing is left playing, and the scene goes on showing
    // itself, so the line may move on. A touch that counted would have said one of these three.
    ok('a swipe that starts on the keys scrolls and is not a touch', z.scroll > before.scroll + 50 && !z.playing && !['Held down for you.', 'Keep holding.', 'Let go to hear it.'].includes(z.tip), JSON.stringify({ before, z }));
  });
}
console.log('touch', engine, `${n} checks`, bad.length ? bad : 'all pass');
await close(browser);
process.exit(bad.length ? 1 : 0);
