// Writes the first frames of the two drawn windows into the sources, so that the page shows them without JavaScript.
//   python3 -I _src/home/build.py && node _src/home/tools/prerender-frames.mjs && python3 -I _src/home/build.py
// It loads the built page in headless Chrome with ?still=1, which runs every scene to its end, and saves the markup of
// #app1 (scene 1, Dictate anywhere) and #app2 (a day in Ownflow) as frame-app1.html and frame-app2.html. Run it again
// whenever v4.js changes a drawn window or the shortcut. _tests/home.test.mjs fails when the saved frames are stale.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { HAVE_CHROME, launchChrome } from "../../../_tests/chrome.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };
if (!HAVE_CHROME) throw new Error("No Chrome: set CHROME_PATH");

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
  const file = path.join(ROOT, path.normalize(`/${name}`));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const chrome = await launchChrome("ownflow-home-frames-");
try {
  const { page } = chrome;
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.open(`http://127.0.0.1:${server.address().port}/?still=1`);
  if (!(await page.until("document.querySelector('#app2 .e8') && document.querySelector('#app1 .w2 .land')"), 5000)) throw new Error("the scenes did not finish");
  for (const [id, file] of [["app1", "frame-app1.html"], ["app2", "frame-app2.html"]]) {
    const html = await page.js(`document.getElementById(${JSON.stringify(id)}).innerHTML`);
    fs.writeFileSync(path.join(ROOT, "_src/home", file), html + "\n");
    console.log(file, html.length);
  }
} finally {
  await chrome.close();
  server.closeAllConnections();
  server.close();
}
