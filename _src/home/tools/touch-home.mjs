// Touch on the two keys, with a phone's rules for sound: a tap, a long touch, a swipe, and the iPhone case, where the
// browser lets a page play only when the finger lifts. Then touch on the four cards: a tap stops the show, a swipe only
// scrolls. Playwright can hold and drag a finger in Chrome only (over the DevTools protocol), so WebKit runs the taps,
// and its swipe from a card is the two pointer events a phone sends: down, then cancel when the page takes the finger.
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
// The cards of Fix it, Catch it, Ask it and Done. A tap away from their buttons stops the show: the line says Your turn
// and the thing to press is gold, also while the show is about to press a button or to hear its answer
const card = async (name, k, id, run, slowPress = false) => {
  const { context, page } = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, ...(chrome ? { isMobile: true } : {}) });
  page.on('pageerror', e => bad.push(`${name} error ${e.message}`));
  // the show presses 260 ms after the button flashes, too short to tap inside on a busy machine: here it takes 2 s
  if (slowPress) await page.addInitScript(() => { const later = window.setTimeout; window.setTimeout = (f, ms, ...rest) => later(f, ms === 260 ? 2000 : ms, ...rest); });
  // a point on the card with no button under it
  const blank = () => page.evaluate(id => {
    const r = document.querySelector('#' + id).shadowRoot, c = r.querySelector('.z-card').getBoundingClientRect();
    for (let y = c.top + 6; y < Math.min(c.bottom, innerHeight); y += 4) for (let x = c.left + 24; x < c.right - 24; x += 12) {
      const e = r.elementFromPoint(x, y);
      if (e?.closest('.z-card') && !e.closest('button,[role=button],a')) return { x, y };
    }
  }, id);
  const state = () => page.evaluate(([k, id]) => {
    const r = document.querySelector('#' + id).shadowRoot, st = r.querySelector('.st'), text = r.querySelector('.z-card')?.textContent || '';
    return {
      line: document.querySelectorAll('.cue')[k].querySelector('p').textContent,
      gold: [st.classList.contains('ring'), document.querySelector('#hear').classList.contains('ringed') || st.dataset.ring === 'stop', st.dataset.ring === 'chips', st.dataset.ring === 'make'][k - 1],
      // what the show's own press leaves behind
      pressed: [!!r.querySelector('[aria-pressed=true]'), /Writing notes|Notes ready/.test(text), /Finding the answer|Five teams go first/.test(text), /Created in your calendar/.test(text)][k - 1],
      scroll: Math.round(scrollY),
    };
  }, [k, id]);
  const tap = async () => { const { x, y } = await blank(); await page.touchscreen.tap(x, y); };
  const swipe = async () => {
    const { x, y } = await blank();
    if (chrome) {
      const cdp = await context.newCDPSession(page), finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await finger('touchStart', { x, y });
      for (let up = 10; up <= 120; up += 10) { await finger('touchMove', { x, y: y - up }); await page.waitForTimeout(16); }
      await page.waitForTimeout(150);
      await finger('touchEnd');
    } else await page.evaluate(([id, x, y]) => {
      const e = document.querySelector('#' + id).shadowRoot.elementFromPoint(x, y);
      for (const type of ['pointerdown', 'pointercancel']) e.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles: true, composed: true }));
    }, [id, x, y]);
  };
  const stops = async (when, ms = 2500) => {
    await tap();
    await page.waitForTimeout(ms);
    const z = await state();
    ok(`${name}: a tap ${when} stops the show at Your turn, in gold`, z.line.startsWith('Your turn.') && z.gold, JSON.stringify(z));
    return z;
  };
  try {
    await page.goto(url);
    await page.evaluate(k => { const J = document.querySelector('.jobs'); scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (k + .4) / 5, behavior: 'instant' }); }, k);
    await page.waitForSelector(`#${id} .z-card`, { timeout: 60000 });
    await page.waitForTimeout(400);
    await run({ page, state, swipe, stops });
  } catch (e) {
    ok(`${name}: ${e.message.split('\n')[0]}`, false);
  }
  await context.close();
};
for (const [k, id, name] of [[1, 'fix', 'Fix it'], [2, 'callcard', 'Catch it'], [3, 'askcard', 'Ask it'], [4, 'donecard', 'Done']]) {
  await card(name, k, id, async ({ stops }) => {
    const z = await stops('on the card');
    ok(`${name}: and the show presses nothing`, !z.pressed, JSON.stringify(z));
  });
  await card(name, k, id, async ({ page, stops }) => {
    await page.waitForSelector(`#${id} .tapme`, { state: 'attached', timeout: 90000 });
    // long enough for the 2 s press and, in Ask it, the answer after it
    const z = await stops('as the show is about to press', 4500);
    ok(`${name}: and that press is dropped`, !z.pressed, JSON.stringify(z));
  }, true);
  await card(name, k, id, async ({ page, state, swipe, stops }) => {
    const before = await state();
    await swipe();
    await page.waitForFunction(k => document.querySelectorAll('.cue')[k].dataset.k !== 'demo', k, { timeout: 90000 });
    await page.waitForTimeout(700);
    const z = await state();
    ok(`${name}: a swipe from the card leaves the show running to Your turn`, z.line.startsWith('Your turn.') && z.gold && z.pressed && (!chrome || z.scroll > before.scroll + 50), JSON.stringify({ before, z }));
    await stops('after the show');
  });
}
await card('Ask it', 3, 'askcard', async ({ page, stops }) => {
  await page.waitForFunction(() => /Finding the answer/.test(document.querySelector('#askcard').shadowRoot.textContent), null, { timeout: 60000 });
  await stops('while the show waits for its answer');
});
console.log('touch', engine, `${n} checks`, bad.length ? bad : 'all pass');
await close(browser);
process.exit(bad.length ? 1 : 0);
