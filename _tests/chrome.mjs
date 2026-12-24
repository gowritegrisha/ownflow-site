// Headless Chrome over the DevTools protocol, for the billing tests.
// The same driver as in analytics.test.mjs. Jekyll does not publish folders
// that start with "_", so this file is not on the site.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const HAVE_CHROME = fs.existsSync(CHROME);

export class Page {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.waiting = new Map();
    this.listeners = new Set();
    this.problems = [];
    ws.addEventListener("message", (message) => {
      const msg = JSON.parse(message.data);
      if (msg.id && this.waiting.has(msg.id)) {
        const { resolve, reject } = this.waiting.get(msg.id);
        this.waiting.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        this.problems.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(msg.params.type)) {
        this.problems.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        this.problems.push(`${msg.params.entry.text} ${msg.params.entry.url || ""}`);
      }
      for (const listener of this.listeners) listener(msg);
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }

  next(method) {
    return new Promise((resolve) => {
      const listener = (msg) => {
        if (msg.method === method) {
          this.listeners.delete(listener);
          resolve(msg.params);
        }
      };
      this.listeners.add(listener);
    });
  }

  async open(url) {
    const loaded = this.next("Page.loadEventFired");
    await this.send("Page.navigate", { url });
    await loaded;
    await this.wait(150);
  }

  async reload() {
    const loaded = this.next("Page.loadEventFired");
    await this.send("Page.reload");
    await loaded;
    await this.wait(150);
  }

  async js(expression) {
    const reply = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || "page error");
    return reply.result.value;
  }

  async until(condition, timeout = 3000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await this.js(`!!(${condition})`)) return true;
      await this.wait(25);
    }
    return false;
  }

  wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Chrome's helper processes can still be writing to the profile for a moment
// after the browser has exited, so removing it is tried again.
export async function removeProfile(profile) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
      return;
    } catch (e) {
      if (attempt >= 40) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

export async function launchChrome(prefix = "ownflow-site-chrome-", flags = []) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      ...flags,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const portFile = path.join(profile, "DevToolsActivePort");
  const end = Date.now() + 15000;
  while (!fs.existsSync(portFile) || fs.readFileSync(portFile, "utf8").split("\n").length < 2) {
    if (Date.now() > end) throw new Error("Chrome did not open its debugging port");
    await new Promise((r) => setTimeout(r, 100));
  }
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const page = new Page(ws);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Log.enable");
  return {
    page,
    async close() {
      ws.close();
      const exited = new Promise((resolve) => proc.once("exit", resolve));
      proc.kill();
      await exited;
      await removeProfile(profile);
    },
  };
}

