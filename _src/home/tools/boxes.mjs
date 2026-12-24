// The Say it scene, measured from the boxes in the page. home.test.mjs runs apart() in headless Chrome and
// apart-home.mjs in Chrome and WebKit. The function is passed to the page as it is, so it can use nothing from here.

// What lies on what in the scene, and what is cut: a list of problems, empty when there are none.
export function apart() {
  const scene = document.querySelector('[data-job=dictation]'), frame = scene.getBoundingClientRect(), problems = new Set();
  const parent = (e) => e.parentElement || e.getRootNode().host;
  const shown = (e) => {
    for (let n = e; n?.nodeType === 1; n = parent(n)) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false;
    }
    return true;
  };
  const inside = (e, other) => {
    for (let n = parent(e); n; n = parent(n)) if (n === other) return true;
    return false;
  };
  // how far two boxes reach into each other, or nothing
  const reach = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0.5 && h > 0.5 ? `${Math.ceil(w)}x${Math.ceil(h)} px` : '';
  };

  const pieces = [];
  const add = (name, element) => {
    if (!element || !shown(element)) return;
    const box = element.getBoundingClientRect();
    if (box.width > 1 && box.height > 1) pieces.push({ name, element, box });
  };
  add('the menu bar', scene.querySelector('.bar'));
  add('the mail', scene.querySelector('.mail'));
  add('the language switch', scene.querySelector('.lang'));
  add('the pill', scene.querySelector('#saypill').shadowRoot?.querySelector('.w'));
  add('the keyboard', scene.querySelector('.kb'));
  add('the option key', scene.querySelector('.hk .k:first-child'));
  add('the command key', scene.querySelector('.hk .k:last-child'));
  add('the hint', scene.querySelector('.tip'));
  for (const [i, a] of pieces.entries()) {
    for (const b of pieces.slice(i + 1)) {
      const by = reach(a.box, b.box);
      // the hint may cover keys that are not in use; the two it speaks of are pieces of their own
      if (!by || inside(a.element, b.element) || inside(b.element, a.element) || `${a.name}, ${b.name}` === 'the keyboard, the hint') continue;
      problems.add(`${a.name} and ${b.name} lie on each other (${by})`);
    }
  }
  // the keyboard is a slice of a real one and runs past the sides; everything else is whole inside the scene
  for (const { name, box } of pieces) {
    if (name !== 'the keyboard' && (box.left < frame.left - 0.5 || box.right > frame.right + 0.5 || box.top < frame.top - 0.5 || box.bottom > frame.bottom + 0.5)) problems.add(`${name} is cut by the edge of the scene`);
  }

  // every run of words, the pill's included: none cut by a box that hides what runs past it, and none on another
  const runs = [];
  const read = (from) => {
    for (const node of from.childNodes) {
      if (node.nodeType === 3) {
        const element = node.parentElement || from.host;
        if (!node.textContent.trim() || !shown(element) || element.closest('style, template')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) if (box.width >= 1) runs.push({ what: `"${node.textContent.trim().slice(0, 30)}"`, box, element, node });
      } else if (node.nodeType === 1 && !/^(STYLE|TEMPLATE|SCRIPT)$/.test(node.tagName)) {
        if (node.shadowRoot) read(node.shadowRoot);
        read(node);
      }
    }
  };
  read(scene);
  for (const [i, a] of runs.entries()) {
    const slice = a.element.closest('.kb') && !a.element.closest('.hk');
    for (let n = a.element; n?.nodeType === 1 && n !== parent(scene); n = parent(n)) {
      const s = getComputedStyle(n);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const edge = n.getBoundingClientRect();
      const sides = a.box.left < edge.left - 1 || a.box.right > edge.right + 1, ends = a.box.top < edge.top - 1 || a.box.bottom > edge.bottom + 1;
      if (ends || (sides && !slice)) problems.add(`${a.what} is cut`);
    }
    for (const b of runs.slice(i + 1)) {
      // one run of words over two lines, or the hint over the legends of keys that are not in use
      if (a.node === b.node || !a.element.closest('.tip') !== !b.element.closest('.tip')) continue;
      if (reach(a.box, b.box)) problems.add(`${a.what} and ${b.what} lie on each other`);
    }
  }
  return [...problems];
}

// the widths of the task at a usual height, the same widths in a low window, and the window of the report
export const SIZES = [
  [390, 844], [768, 1024], [1024, 768], [1280, 800], [1380, 762], [1440, 900], [1920, 1080],
  [390, 650], [768, 650], [1024, 650], [1280, 650], [1380, 650], [1440, 650], [1920, 650],
];

// Takes the scene of a freshly opened page through its states and returns what apart() finds in them. The page is
// driven by js(expression), down(selector) and up(), which press and release the pointer, and wait(ms).
export async function walk({ js, down, up, wait }) {
  const found = [];
  // text: 'raw' is the mail with every word of the recording, the ums too, and '' with the ums taken out
  const look = async (state, text) => {
    const written = text === undefined ? '' : `const say = document.querySelector('#say'); say.className = '${text}'; for (const w of say.children) w.classList.remove('off');`;
    for (const problem of await js(`(() => { ${written} return (${apart})() })()`)) found.push(`${state}: ${problem}`);
  };
  const click = async (selector) => { await down(selector); await up(); };
  await js(`(() => {
    const jobs = document.querySelector('.jobs');
    if (getComputedStyle(document.querySelector('.stick')).position === 'sticky') scrollTo({ top: jobs.offsetTop + (jobs.offsetHeight - innerHeight) * 0.1, behavior: 'instant' });
    else document.querySelector('[data-job=dictation]').scrollIntoView({ block: 'center', behavior: 'instant' });
  })()`);
  await wait(250);
  await look('at rest');
  await wait(1600);
  await look('showing itself', 'raw');
  await down('#hk');
  await wait(700);
  await look('held down');
  await look('held down to the end', 'raw');
  await up();
  await wait(60);
  await look('writing');
  await wait(1400);
  await look('written');
  await click('#hk'); // a short press keeps the keys down
  await wait(300);
  await look('held for you', 'raw');
  for (const lang of ['en', 'es', 'fr', 'de', 'ru']) {
    await click(`.lang.sl button[data-l=${lang}]`);
    await wait(300);
    await look(`${lang} held`, 'raw');
    await look(`${lang} let go`, '');
  }
  return found;
}
