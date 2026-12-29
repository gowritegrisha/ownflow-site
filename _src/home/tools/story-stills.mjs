// The four pictures of a phone's story that a page without the script shows: the draft, then its three steps.
// They are taken from the built page with its story held still. Run it after a change to the story's look:
//   PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/story-stills.mjs
// The pictures carry no metadata.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createSite } from "./serve-home.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
// the draft last: it stays over the story until the page takes it off
const STILLS = { talk: 4.2, ready: 13.8, decide: 15.4, draft: null };

// The canvas puts a colour profile beside the picture. This keeps the picture's chunk alone, which means sRGB.
function pictureOnly(webp) {
  for (let i = 12; i + 8 <= webp.length; i += 8 + webp.readUInt32LE(i + 4) + (webp.readUInt32LE(i + 4) & 1)) {
    if (webp.toString("latin1", i, i + 4) !== "VP8 ") continue;
    const chunk = webp.subarray(i, i + 8 + webp.readUInt32LE(i + 4) + (webp.readUInt32LE(i + 4) & 1));
    const head = Buffer.from("RIFF0000WEBP", "latin1");
    head.writeUInt32LE(chunk.length + 4, 4);
    return Buffer.concat([head, chunk]);
  }
  throw new Error("no picture chunk");
}

const server = createSite();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 699 }, deviceScaleFactor: 1.5, reducedMotion: "reduce", locale: "en-US" });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  await page.locator(".stg").scrollIntoViewIfNeeded();
  for (const [name, at] of Object.entries(STILLS)) {
    await page.evaluate((at) => {
      if (at === null) window.__story.draft(V.D.en_hero.w.map((w) => w[0]).join(" "), "en");
      else window.__story.seek(at);
    }, at);
    await page.waitForTimeout(700);
    const png = await page.locator(".stg").screenshot();
    const webp = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", 0.8).split(",")[1];
    }, png.toString("base64"));
    const file = path.join(ROOT, `assets/home/story-${name}.webp`);
    fs.writeFileSync(file, pictureOnly(Buffer.from(webp, "base64")));
    console.log(path.relative(ROOT, file), fs.statSync(file).size);
  }
} finally {
  await browser.close();
  server.close();
}
