import {execFileSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

// Build the cached page from its existing sources without shipping another copy.
export function legacyHome() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "home-v7-"));
  try {
    const build = fileURLToPath(new URL("../_src/home/build.py", import.meta.url));
    execFileSync("python3", ["-I", build, out, "--legacy-v7"]);
    return fs.readFileSync(path.join(out, "legacy-v7.html"), "utf8");
  } finally {
    fs.rmSync(out, {recursive:true, force:true});
  }
}
