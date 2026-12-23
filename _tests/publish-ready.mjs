// Run before publishing:
//
//   node _tests/publish-ready.mjs
//
// Fails while a page or a word file still holds a [[…]] mark: a sentence
// nobody has accepted yet, or a seller detail still to be typed in. It is not
// part of the ordinary tests (no .test in its name), and Jekyll publishes no
// folder that starts with "_".

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every page, text file and word file GitHub Pages publishes. */
function files(rel = "") {
  return fs.readdirSync(path.join(SITE, rel), { withFileTypes: true }).flatMap((entry) => {
    if (/^[._]/.test(entry.name) || entry.name === "node_modules" || entry.name === "third-party") return [];
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return files(name);
    return /\.(html|txt)$|^billing\/words\.[^/]*\.json$/.test(name) ? [name] : [];
  });
}

const marks = files().flatMap((file) =>
  fs
    .readFileSync(path.join(SITE, file), "utf8")
    .split("\n")
    .flatMap((line, i) => (line.includes("[[") ? [`${file}:${i + 1}: ${line.trim().slice(0, 120)}`] : []))
);

if (marks.length) {
  console.error(marks.join("\n"));
  console.error(`\nNot ready to publish: ${marks.length} lines with a [[…]] mark.`);
  process.exit(1);
}
console.log("Ready to publish: no [[…]] mark in a page or word file.");
