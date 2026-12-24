// Say it at every size, at rest, held down, let go and in each language: nothing lies on anything else (boxes.mjs).
//   node _src/home/tools/serve-home.mjs 8090 &
//   node _src/home/tools/apart-home.mjs http://127.0.0.1:8090/ [chrome|webkit] [1380x762,390x650]
import { launch, newPage, close, url, engine, args } from './browser.mjs';
import { walk, SIZES } from './boxes.mjs';

const browser = await launch(), bad = [];
const only = args[1]?.split(',');
const sizes = SIZES.filter((size) => !only || only.includes(size.join('x')));
for (const [width, height] of sizes) {
  const { context, page } = await newPage(browser, { viewport: { width, height } });
  page.on('pageerror', (e) => bad.push(`${width}x${height} error ${e.message}`));
  await page.goto(url);
  const found = await walk({
    js: (expression) => page.evaluate(expression),
    down: async (selector) => {
      const box = await page.locator(selector).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
    },
    up: () => page.mouse.up(),
    wait: (ms) => page.waitForTimeout(ms),
  });
  bad.push(...found.map((problem) => `${width}x${height} ${problem}`));
  await context.close();
}
console.log('apart', engine, `${sizes.length} sizes`, bad.length ? bad : 'nothing lies on anything');
await close(browser);
process.exit(bad.length || !sizes.length ? 1 : 0);
