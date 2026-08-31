/*
 * build-csv.mjs — regenerate data/vocabulary.csv from data/vocab-data.js
 *
 * The JS file is the built-in dataset (works offline). This tool emits an
 * Excel-friendly CSV (UTF-8 with BOM) with the identical rows so you can
 * edit vocabulary in Excel and re-import it from the app.
 *
 * Usage:  node tools/build-csv.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Execute the classic data scripts in a sandbox that provides a fake `window`.
// vocab-advanced.js appends to the array defined by vocab-data.js.
const win = {};
for (const file of ["vocab-data.js", "vocab-advanced.js"]) {
  const src = readFileSync(join(root, "data", file), "utf8");
  new Function("window", src)(win);
}
const rows = win.VOCAB_DATA || [];

const cols = ["id", "word", "pos", "ipa", "definition", "example", "unit", "topic", "category"];
const esc = (v) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const lines = [cols.join(",")];
for (const r of rows) lines.push(cols.map((c) => esc(r[c])).join(","));

// Prepend a UTF-8 BOM so Excel renders the phonetic characters correctly.
writeFileSync(join(root, "data", "vocabulary.csv"), "\uFEFF" + lines.join("\r\n") + "\r\n", "utf8");
console.log(`Wrote ${rows.length} rows to data/vocabulary.csv`);
