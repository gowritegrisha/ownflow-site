// Serves the site's published files as GitHub Pages does, for the checks, a preview and a try on a real phone:
//   node _src/home/tools/serve-home.mjs [port]                  this Mac only, at 127.0.0.1 (default port 8090)
//   node _src/home/tools/serve-home.mjs [port] --lan [address]  other devices on the home network, at this Mac's address
// Only files are answered, never a folder, and nothing whose path has a part starting with "_" or "."
// python3 -m http.server also works for a quick look, but it has no byte ranges, which iPhone Safari needs to play sound.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".txt": "text/plain", ".xml": "application/xml", ".m4a": "audio/mp4" };

export function createSite(root = ROOT, indexHtml = null) {
  return http.createServer((req, res) => {
    let name;
    try {
      name = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
    } catch {
      return res.writeHead(400).end();
    }
    // As GitHub Pages does, /pricing serves pricing.html.
    if (!path.extname(name) && fs.existsSync(path.join(root, `${name}.html`))) name += ".html";
    const local = path.normalize(`/${name}`).slice(1);
    if (local === "index.html" && indexHtml !== null) {
      return res.writeHead(200, {"content-type":"text/html", "cache-control":"no-store"}).end(indexHtml);
    }
    const file = path.join(root, local);
    if (local.split(path.sep).some((part) => /^[._]/.test(part)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const head = { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store", "accept-ranges": "bytes" };
    const body = fs.readFileSync(file);
    // Safari asks for a recording in byte ranges, as GitHub Pages answers them
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    if (range && Number(range[1]) < body.length) {
      const from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
      res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${body.length}`, "content-length": to - from + 1 });
      return res.end(body.subarray(from, to + 1));
    }
    res.writeHead(200, { ...head, "content-length": body.length });
    res.end(body);
  });
}

// this Mac's address on the home network: a private IPv4 address, the built-in interfaces first
export function lanAddress(interfaces = os.networkInterfaces()) {
  const names = Object.keys(interfaces).sort((a, b) => (/^en\d/.test(b) - /^en\d/.test(a)) || a.localeCompare(b, "en", { numeric: true }));
  for (const name of names) {
    const found = interfaces[name].find((a) => a.family === "IPv4" && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address));
    if (found) return found.address;
  }
  return null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), lan = args.indexOf("--lan");
  const port = Number((lan === 0 ? undefined : args[0]) || 8090);
  const host = lan < 0 ? "127.0.0.1" : args[lan + 1] || lanAddress();
  if (!host) {
    console.error("No home network address found. Name it: --lan 192.168.x.x");
    process.exit(1);
  }
  createSite().listen(port, host, 1024, () => console.log(`http://${host}:${port}/`));
}
