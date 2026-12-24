// Nothing lies on a control or on text (SPEC "Done means"): in the hero and in all five scenes, while a scene shows
// itself, at "Your turn" and after the press, and with the language lists open. A thing is covered when the topmost
// element at its points is neither it nor part of it (shadow roots included); it is cut when a box that hides what runs
// past it ends inside it. A call's tiles count as things too. One card belongs where it lies (rule 4): on a short phone
// the call card covers the whole call. Overlays that take no pointer (pointer-events:none) are not seen; look at the
// pictures.
//   node _src/home/tools/serve-home.mjs 8090 &
//   PLAYWRIGHT_MODULE=<path> node _src/home/tools/apart-home.mjs http://127.0.0.1:8090/ [chrome|webkit] [1440x900,390x844] [picture dir]
import { url, args, engine, launch, newPage, close } from './browser.mjs';

const SIZES = [[390, 844], [390, 664], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]]
  .filter((size) => !args[1] || args[1] === 'all' || args[1].split(',').includes(size.join('x')));
const pictures = args[2];
const JOBS = ['dictation', 'rewrite', 'meetings', 'ask', 'done'];

// in the page: what lies on what among the text and controls under these selectors, inside the window
function look(selectors) {
  const parent = (e) => (e.parentNode?.nodeType === 11 ? e.parentNode.host : e.parentElement);
  const within = (a, b) => { for (let n = a; n; n = parent(n)) if (n === b) return true; return false; };
  // the topmost thing a visitor sees at a point: hit testing also finds what has opacity 0, which `shown` leaves out
  const deep = (x, y) => {
    let e = document.elementsFromPoint(x, y).find(shown);
    while (e?.shadowRoot) {
      const root = e.shadowRoot, inner = root.elementsFromPoint(x, y).find((c) => c.getRootNode() === root && shown(c));
      if (!inner) break;
      e = inner;
    }
    return e;
  };
  const shown = (e) => {
    for (let n = e; n; n = parent(n)) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; }
    return true;
  };
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList?.length ? `.${[...e.classList].slice(0, 2).join('.')}` : ''}${e.textContent?.trim() ? ` "${e.textContent.trim().slice(0, 20)}"` : ''}`;
  const onCard = (e) => { for (let n = e; n; n = parent(n)) if (n.classList?.contains('z-card')) return true; return false; };
  const meant = (el, hit) => el.closest('.tiles') && onCard(hit) && matchMedia('(max-width:600px) and (max-height:780px)').matches;
  const atoms = [], problems = new Set();
  const read = (from) => {
    for (const node of from.childNodes) {
      if (node.nodeType === 3) {
        const el = node.parentElement || from.host;
        if (!node.textContent.trim() || el.closest('style,template,script,.vh') || !shown(el)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) if (box.width >= 2 && box.height >= 4) atoms.push({ el, box, text: true, what: `"${node.textContent.trim().slice(0, 28)}"` });
      } else if (node.nodeType === 1 && !/^(STYLE|TEMPLATE|SCRIPT)$/.test(node.tagName)) {
        if (node.matches('button,a[href],[role=button],[role=option],.tile') && shown(node)) {
          const box = node.getBoundingClientRect();
          if (box.width > 1 && box.height > 1) atoms.push({ el: node, box, what: name(node) });
        }
        if (node.shadowRoot) read(node.shadowRoot);
        read(node);
      }
    }
  };
  for (const s of selectors) for (const root of document.querySelectorAll(s)) if (shown(root)) read(root);
  for (const { el, box, text, what } of atoms) {
    const mx = box.left + box.width / 2, my = box.top + box.height / 2;
    // a rounded control's corners are outside it, so its points are inside the middle of each side
    const points = text ? [[box.left + 2, my], [mx, my], [box.right - 2, my]] : [[mx, my], [box.left + 6, my], [box.right - 6, my], [mx, box.top + 6], [mx, box.bottom - 6]];
    for (const [x, y] of points) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = deep(x, y);
      if (hit && !within(hit, el) && !within(el, hit) && !meant(el, hit)) { problems.add(`${what} is under ${name(hit)}`); break; }
    }
    // the keyboard is a slice of a real one and runs past the sides
    if (el.closest('.kb') && !el.closest('.hk')) continue;
    for (let n = el; n; n = parent(n)) {
      const s = getComputedStyle(n);
      if ((s.overflowX === 'visible' && s.overflowY === 'visible') || /auto|scroll/.test(s.overflow)) continue;
      const edge = n.getBoundingClientRect();
      if (box.bottom > edge.bottom + 1 || box.top < edge.top - 1 || box.right > edge.right + 1 || box.left < edge.left - 1) { problems.add(`${what} is cut by ${name(n)}`); break; }
    }
  }
  return [...problems];
}

const browser = await launch(), bad = [];
let looks = 0;
for (const [width, height] of SIZES) {
  const size = `${width}x${height}`;
  const open = async () => {
    const made = await newPage(browser, { viewport: { width, height } });
    made.page.setDefaultTimeout(6000);
    made.page.on('pageerror', (e) => bad.push(`${size} error ${e.message}`));
    await made.page.goto(url);
    await made.page.evaluate(() => document.fonts.ready);
    return made;
  };
  const check = async (page, state, selectors) => {
    looks++;
    const found = await page.evaluate(look, selectors);
    if (found.length) {
      bad.push(...found.map((problem) => `${size} ${state}: ${problem}`));
      if (pictures) await page.screenshot({ path: `${pictures}/${engine}-apart-${size}-${state.replace(/\W+/g, '-')}.png` });
    }
  };
  const to = (page, n) => page.evaluate((n) => { const J = document.querySelector('.jobs'); scrollTo({ top: J.offsetTop + (J.offsetHeight - innerHeight) * (n + 0.5) / 5, behavior: 'instant' }); }, n);
  const scene = (n) => [`[data-job=${JOBS[n]}]`, `[data-cue=${JOBS[n]}]`, '.list'];

  // the scenes while they show themselves
  {
    const { context, page } = await open();
    for (let n = 0; n < 5; n++) {
      await to(page, n);
      await page.waitForTimeout(2600);
      await check(page, `${JOBS[n]} showing`, scene(n));
    }
    await context.close();
  }
  // the hero, then each scene waiting and answered, with Pause on so that everything stands still
  const { context, page } = await open();
  await page.click('#hold');
  await page.waitForTimeout(400);
  await check(page, 'hero', ['header', '.hero']);
  await page.evaluate(() => scrollTo({ top: document.querySelector('.hero').offsetHeight - innerHeight, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await check(page, 'hero, its end', ['.hero']);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.click('.hero .lb');
  await page.waitForTimeout(150);
  await check(page, 'hero list', ['.hero .lm']);
  await page.keyboard.press('Escape');
  const after = {
    0: async () => {
      const keys = await page.locator('#hk').boundingBox();
      await page.mouse.move(keys.x + keys.width / 2, keys.y + keys.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(1500);
      await check(page, 'dictation held', scene(0));
      await page.mouse.up();
      await page.waitForTimeout(2000);
    },
    1: async () => {
      await page.click('#fix [data-k=Formal]');
      await page.waitForSelector('#fix [data-y]');
      await page.waitForTimeout(500);
      await check(page, 'rewrite chosen', scene(1));
      await page.click('#fix [data-y]');
      await page.waitForTimeout(800);
    },
    2: async () => {
      await page.click('#hear');
      await page.waitForTimeout(2500);
      await check(page, 'meetings listening', scene(2));
      await page.click('#callcard [data-s]');
      await page.waitForTimeout(2600);
    },
    3: async () => {
      await page.click('#askcard [data-q="What did I miss?"]');
      await page.waitForTimeout(2400);
    },
    4: async () => {
      await page.click('#donecard [data-a="2"]');
      await page.waitForTimeout(900);
    },
  };
  for (let n = 0; n < 5; n++) {
    await to(page, n);
    await page.waitForTimeout(900);
    await check(page, `${JOBS[n]} waiting`, scene(n));
    try {
      await after[n]();
      await check(page, `${JOBS[n]} answered`, scene(n));
    } catch (e) {
      bad.push(`${size} ${JOBS[n]}: the press failed, ${e.message.split('\n')[0]}`);
    }
  }
  await to(page, 0);
  await page.waitForTimeout(500);
  await page.click('.cue[data-cue=dictation] .lb');
  await page.waitForTimeout(150);
  await check(page, 'list under Say it', ['.cue[data-cue=dictation] .lm']);
  await context.close();
}
console.log('apart', engine, `${SIZES.length} sizes, ${looks} looks`, bad.length ? bad : 'nothing lies on anything');
await close(browser);
process.exit(bad.length || !SIZES.length ? 1 : 0);
