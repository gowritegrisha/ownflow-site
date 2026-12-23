// Serves the repo root on 127.0.0.1 for the checks: node _src/home/tools/serve-home.mjs [port]   (default 8090)
// python3 -m http.server also works, but it drops connections when the checks open a dozen pages at once.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".xml": "application/xml", ".m4a": "audio/mp4" };
const port = Number(process.argv[2] || 8090);
http
  .createServer((req, res) => {
    let name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
    // As GitHub Pages does, /pricing serves pricing.html.
    if (!path.extname(name) && fs.existsSync(path.join(ROOT, `${name}.html`))) name += ".html";
    const file = path.join(ROOT, path.normalize(`/${name}`));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const head = { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store", "accept-ranges": "bytes" };
    const body = fs.readFileSync(file);
    // Safari asks for a recording in byte ranges, as GitHub Pages answers them
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    if (range && Number(range[1]) < body.length) {
      const from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
      res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${body.length}`, "content-length": to - from + 1 });
      return res.end(body.subarray(from, to + 1));
    }
    res.writeHead(200, head);
    res.end(body);
  })
  .listen(port, "127.0.0.1", 1024, () => console.log(`http://127.0.0.1:${port}/`));
