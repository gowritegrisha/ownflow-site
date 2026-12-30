// Checks the built home page's two stories in a headless browser through Playwright, over http: which story each window
// gets, that nothing sticks out sideways, that each plays to its end by itself, every button, the old addresses, Pause,
// reduced motion, no JavaScript, and that nothing fails to load or throws. It writes a picture of every part.
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/check-home-v7.mjs http://127.0.0.1:8090/ chrome|webkit <screenshot dir>
// The screenshot folder has to be outside the repo. PLAYWRIGHT_MODULE names Playwright (see browser.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { args, close, launch, newPage, url } from './browser.mjs';

const outDir = args[1];
if (!outDir) {
  console.error('usage: node check-home-v7.mjs <page url> chrome|webkit <screenshot dir>');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const bad = [];
let checks = 0;
const ok = (what, value, detail = '') => {
  checks++;
  if (!value) bad.push(`${what}${detail ? `: ${detail}` : ''}`);
};

const browser = await launch();
const open = async (size, hash = '', options = {}) => {
  const [width, height] = size;
  const { context, page } = await newPage(browser, {
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: width <= 600,
    isMobile: false,
    ...options,
  });
  page.on('pageerror', e => bad.push(`${width}x${height} error: ${e.message}`));
  page.on('console', m => m.type() === 'error' && bad.push(`${width}x${height} console: ${m.text()}`));
  page.on('response', r => r.status() >= 400 && bad.push(`${width}x${height} ${r.status()} ${r.url()}`));
  await page.goto(url + hash);
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  return { context, page };
};
const shown = (page, selector) => page.evaluate(s => [...document.querySelectorAll(s)].some(e => e.offsetWidth > 0), selector);
const settle = page => page.waitForTimeout(700);

// which story each window gets
const SIZES = [[320, 640], [390, 699], [430, 932], [600, 900], [601, 900], [768, 1024], [1000, 700], [1001, 700], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]];
for (const size of SIZES) {
  const { context, page } = await open(size);
  const wide = size[0] > 1000;
  ok(`${size}: the computer's stages`, (await shown(page, '.ms .mst')) === wide);
  ok(`${size}: the phone's story`, (await shown(page, '.stg')) === !wide);
  ok(`${size}: nothing sticks out sideways`, (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  // every part of each story, pictured. Reduced motion holds the clock, so that a picture shows the moment asked for
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  if (wide) {
    for (const n of [0, 1]) {
      await page.locator(`#mac${n + 1} .mst`).scrollIntoViewIfNeeded();
      for (const [i, t] of (n ? [[0, 7.5], [1, 12.3], [2, 18.6]] : [[0, 3.6], [1, 9.6], [2, 16.55]])) {
        await page.evaluate(([n, t]) => { window.__stages[n].seek(t); }, [n, t]);
        await settle(page);
        await page.locator(`#mac${n + 1} .mst`).screenshot({ path: path.join(outDir, `${size[0]}x${size[1]}-stage${n + 1}-part${i + 1}.png`) });
      }
    }
  } else {
    await page.locator('.stg').scrollIntoViewIfNeeded();
    for (const [i, t] of [[0, 3.8], [1, 7.4], [2, 10.4], [3, 13.3], [4, 15.4]]) {
      await page.evaluate(t => { window.__story.seek(t); }, t);
      await settle(page);
      await page.locator('.story').screenshot({ path: path.join(outDir, `${size[0]}x${size[1]}-story-${i + 1}.png`) });
    }
  }
  await context.close();
}

// each story plays to its end by itself, and every button answers
{
  const { context, page } = await open([1440, 900]);
  const at = n => page.evaluate(n => window.__stages[n].t, n);
  const reaches = (n, t, ms) => page.waitForFunction(([n, t]) => window.__stages[n].t >= t, [n, t], { timeout: ms }).then(() => true, () => false);
  const root = n => `#mac${n}`;
  await page.locator('#mac1 .mst').scrollIntoViewIfNeeded();
  ok('stage 1 plays by itself', await reaches(0, 16.55, 30000), `stopped at ${await at(0)}`);
  await page.locator(`${root(1)} .nt .g`).click();
  ok('Look first', await page.locator(`${root(1)} .nt.lo`).count() === 1);
  await page.locator(`${root(1)} .j1`).click({ position: { x: 190, y: 40 } });
  await settle(page);
  await page.locator(`${root(1)} .nt .yes`).click();
  ok('Share', (await page.locator(`${root(1)} .nt p`).textContent()) === 'Shared with Mira and Leo');
  await page.locator('#mac1 ol a').nth(0).click();
  await settle(page);
  ok('a title jumps to its part', (await at(0)) < 5);
  // a plain mouse click: before its own click, Playwright's WebKit scrolls to where the button would be without the
  // laptop's 3D transform, and the stage leaves the screen
  const fin = await page.locator(`${root(1)} .fin`).boundingBox();
  await page.mouse.click(fin.x + fin.width / 2, fin.y + fin.height / 2);
  ok('Finish goes on to the second part', await reaches(0, 6, 3000));

  await page.locator('#mac2 .mst').scrollIntoViewIfNeeded();
  ok('stage 2 plays by itself', await reaches(1, 18.6, 45000), `stopped at ${await at(1)}`);
  await page.locator('#mac2 ol a').nth(1).click();
  await page.locator(`${root(2)} .rw.on`).waitFor({ timeout: 5000 });
  await page.locator(`${root(2)} .rw button`, { hasText: 'Warmer' }).click();
  await page.waitForTimeout(1200);
  ok('a rewrite', (await page.locator(`${root(2)} .out`).textContent()).startsWith('Hi Mira, hope your week'));
  await page.locator(`${root(2)} .rw .bt`).click();
  ok('Replace', (await page.locator(`${root(2)} .txt .bd`).textContent()).startsWith('Hi Mira, hope your week'));
  await page.locator('#mac2 ol a').nth(2).click();
  await settle(page);
  await page.locator(`${root(2)} .two2 .cs button`, { hasText: 'What to say next' }).click();
  ok('a question about the call', (await page.locator(`${root(2)} .an span`).textContent()).includes('once Leo has checked'));
  await page.locator('#mac2 ol a').nth(0).click();
  await settle(page);
  for (const [what, press] of [['Hear it', () => page.locator(`${root(2)} .hear button`).click()], ['the two keys', () => page.locator(`${root(2)} .hk`).press('Enter')]]) {
    await press();
    ok(`${what}: the voice plays`, await page.waitForFunction(() => V.el()?.dataset.k === 'en_say' && !V.el().paused, null, { timeout: 5000 }).then(() => true, () => false));
    ok(`${what}: the words come`, await page.waitForFunction(() => window.__stages[1].t > 2.5, null, { timeout: 8000 }).then(() => true, () => false));
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await settle(page);
  ok('the voice stops off screen', await page.evaluate(() => V.el().paused));
  await context.close();
}
{
  const { context, page } = await open([390, 844]);
  const t = () => page.evaluate(() => window.__story.t);
  await page.locator('.stg').scrollIntoViewIfNeeded();
  ok('the phone story plays by itself', await page.waitForFunction(() => window.__story.t >= 15.4, null, { timeout: 30000 }).then(() => true, () => false), `stopped at ${await t()}`);
  await page.locator('.stg .bs button').nth(1).click();
  ok('phone: Look first', await page.locator('.stg .tabs.on').count() === 1);
  await page.locator('.stg .tabs button').nth(2).click();
  ok('phone: a result button', (await page.locator('.stg .tabs button').nth(2).getAttribute('aria-pressed')) === 'true');
  await page.locator('.stg .bs button').nth(0).click();
  ok('phone: Share', (await page.locator('.stg .nt p').textContent()) === 'Shared with Mira and Leo');
  await page.locator('.tell button').nth(0).click();
  await settle(page);
  ok('phone: a bar jumps to its part', (await t()) < 4.7);
  await page.locator('.stg .fin1').click();
  ok('phone: the check mark goes on', await page.waitForFunction(() => window.__story.t > 4.6, null, { timeout: 4000 }).then(() => true, () => false));
  await context.close();
}

// the addresses of the scenes that stood here before
for (const [size, list] of [[[1440, 900], [['meetings', 1, 0], ['ready', 1, 1], ['done', 1, 2], ['dictation', 2, 0], ['rewrite', 2, 1], ['ask', 2, 2]]],
  [[390, 844], [['meetings', 0, 0], ['done', 0, 2]]]]) {
  for (const [hash, stage, part] of list) {
    const { context, page } = await open(size, `#${hash}`);
    await page.waitForTimeout(1200);
    const is = await page.evaluate(([hash, stage]) => {
      const list = stage ? [...document.querySelectorAll(`#mac${stage} ol a`)] : [...document.querySelectorAll('.tell li')];
      const r = document.querySelector(stage ? `#mac${stage}` : '.story').getBoundingClientRect();
      return { part: list.findIndex(e => (stage ? e.getAttribute('aria-current') === 'step' : e.classList.contains('on'))), inView: r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.5, hash: location.hash };
    }, [hash, stage]);
    ok(`${size[0]} #${hash}: its story is on the screen`, is.inView, JSON.stringify(is));
    ok(`${size[0]} #${hash}: its part`, is.part === part, `part ${is.part}, wanted ${part}`);
    await context.close();
  }
}
for (const [hash, id] of [['dictation', 'iphone'], ['rewrite', 'story'], ['ask', 'story']]) {
  const { context, page } = await open([390, 844], `#${hash}`);
  await page.waitForTimeout(1200);
  ok(`390 #${hash} leads to ${id}`, await page.evaluate(([hash, id]) => { const a = document.getElementById(hash), r = a.getBoundingClientRect(); return a.closest(`#${id}`) !== null && r.top > -80 && r.top < innerHeight * 0.6; }, [hash, id]));
  await context.close();
}

// Pause, reduced motion and ?still=1: nothing moves, and the titles switch between still pictures
const running = page => page.evaluate(() => [...document.querySelectorAll('.mst > div, .stg > div')].flatMap(e => e.shadowRoot.getAnimations()).filter(a => a.playState === 'running').length);
{
  const { context, page } = await open([1440, 900]);
  await page.locator('#mac1 .mst').scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelector('#hold').click());
  await page.waitForTimeout(600);
  ok('Pause: the stage rests on its last picture', (await page.evaluate(() => window.__stages[0].t)) >= 16.5);
  ok('Pause: nothing runs', (await running(page)) === 0, `${await running(page)} running`);
  await page.locator('#mac1 ol a').nth(1).click();
  await page.waitForTimeout(1500);
  ok('Pause: a title still switches, without movement', (await page.evaluate(() => window.__stages[0].t)) === 14.95 && (await running(page)) === 0);
  await context.close();
}
for (const [name, options, hash] of [['reduced motion', { reducedMotion: 'reduce' }, ''], ['?still=1', {}, '?still=1']]) {
  for (const size of [[1440, 900], [390, 844]]) {
    const wide = size[0] > 1000;
    const { context, page } = await open(size, hash, options);
    const t = () => page.evaluate(wide => (wide ? window.__stages[0].t : window.__story.t), wide);
    await page.locator(wide ? '#mac1 .mst' : '.stg').scrollIntoViewIfNeeded();
    const first = await t();
    await page.waitForTimeout(2000);
    // a wide window's story stands finished, a phone's at "You talk"
    ok(`${name} ${size[0]}: still`, (await t()) === first && (wide ? first > 15 : first === 4.2), `${first}, then ${await t()}`);
    ok(`${name} ${size[0]}: nothing runs`, (await running(page)) === 0);
    await page.screenshot({ path: path.join(outDir, `${size[0]}x${size[1]}-${name.replace(/\W+/g, '-')}.png`) });
    await (wide ? page.locator('#mac1 ol a').nth(0) : page.locator('.tell button').nth(2)).click();
    await settle(page);
    ok(`${name} ${size[0]}: a title switches the picture`, wide ? (await t()) < first : (await t()) > first);
    await context.close();
  }
}
// no JavaScript: the words are all there, and no empty stage
for (const size of [[1440, 900], [390, 844]]) {
  const { context, page } = await newPage(browser, { viewport: { width: size[0], height: size[1] }, javaScriptEnabled: false });
  await page.goto(url);
  const seen = await page.locator(size[0] > 1000 ? '.ms ol b' : '.tell li b').evaluateAll(l => l.filter(e => e.offsetHeight && +getComputedStyle(e.closest('li')).opacity === 1).length);
  ok(`no script ${size[0]}: the titles`, seen === (size[0] > 1000 ? 6 : 3), `${seen}`);
  ok(`no script ${size[0]}: no empty stage`, (await page.locator('.mst, .stg').evaluateAll(l => l.filter(e => e.offsetHeight).length)) === 0);
  await page.screenshot({ path: path.join(outDir, `${size[0]}x${size[1]}-no-script.png`), fullPage: true });
  await context.close();
}

await close(browser);
console.log(bad.length ? `${bad.length} of ${checks} failed:\n${bad.join('\n')}` : `all ${checks} passed`);
process.exit(bad.length ? 1 : 0);
