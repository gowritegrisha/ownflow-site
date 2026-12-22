// The app's version on the download page and in the two text copies of that page. _src/version.py writes it from the
// latest release, which is the one the download button serves, so a number that falls behind fails here.
// The last test asks GitHub. Set OWNFLOW_OFFLINE=1 to skip it.
// Jekyll does not publish folders that start with "_", so this file is not on the site.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const versions = (name) => [...read(name).matchAll(/\bOwnflow (\d+\.\d+\.\d+)/g)].map((m) => m[1]);

test("the download page and its text copies name the same version, once each", () => {
  const shown = versions("download.html");
  assert.equal(shown.length, 1, "download.html");
  for (const name of ["llms.txt", "llms-full.txt"]) assert.deepEqual(versions(name), shown, name);
});

test("no version number is typed into the comment beside the download button", () => {
  const [comment] = read("download.html").match(/<!-- DMG URL\.[\s\S]*?-->/);
  assert.doesNotMatch(comment, /\d+\.\d+\.\d+/);
});

test("the version is the latest release, the one the button serves", async (t) => {
  if (process.env.OWNFLOW_OFFLINE === "1") return t.skip("OWNFLOW_OFFLINE=1");
  let release;
  try {
    const answer = await fetch("https://api.github.com/repos/gowritegrisha/ownflow-releases/releases/latest", {
      headers: { accept: "application/vnd.github+json", "user-agent": "ownflow-site-tests" },
      signal: AbortSignal.timeout(10000),
    });
    if (!answer.ok) return t.skip(`GitHub answered ${answer.status}`);
    release = await answer.json();
  } catch (e) {
    return t.skip(`GitHub not reached: ${e.message}`);
  }
  assert.equal(versions("download.html")[0], release.tag_name.replace(/^v/, ""), "run python3 -I _src/version.py");
});
