/* Quick logic smoke-test (not shipped). Run: node tools/selftest.mjs */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const loadGlobal = (rel, name) =>
  new Function(readFileSync(join(root, rel), "utf8") + `\nreturn ${name};`)();

const SRS = loadGlobal("js/srs.js", "SRS");
const Data = loadGlobal("js/data.js", "Data");

let pass = 0, fail = 0;
const ok = (cond, msg) => (cond ? (pass++, console.log("  ok  " + msg)) : (fail++, console.log(" FAIL " + msg)));

// --- CSV parse + index ---
const csv = readFileSync(join(root, "data", "vocabulary.csv"), "utf8");
const rows = Data.parseCSV(csv);
ok(rows.length >= 900, `parseCSV -> ${rows.length} rows (expected 900+)`);
Data.setCards(rows);
ok(Data.count() === rows.length, `setCards -> ${Data.count()} cards`);
ok(Data.topics().length >= 20, `topics -> ${Data.topics().length} (expected 20+)`);
const drought = Data.byId("u36-drought");
ok(drought && /^\/.+\/$/.test(drought.ipa) && drought.ipa.includes("aʊ"), "drought has IPA through CSV round-trip");

// --- SRS learning -> graduation ---
let p = SRS.fresh();
p = SRS.review(p, 3); // Good (step 0 -> 1)
ok(p.status === "learning" && p.step === 1, "new + Good -> learning step 1");
p = SRS.review(p, 3); // Good -> graduate
ok(p.status === "review" && p.interval === 1, "learning + Good -> review, 1 day");
const before = p.interval;
p = SRS.review(p, 3); // Good review
ok(p.interval > before, `review + Good grows interval (${before} -> ${p.interval})`);

// --- Again causes intraday re-queue ---
let q = SRS.review(SRS.fresh(), 1);
ok(SRS.comesBackThisSession(q), "Again -> comes back this session");
ok(SRS.isDue(q, Date.now() + 2 * 60000) === true, "Again due within ~1 min");

// --- Easy graduates far ---
let e = SRS.review(SRS.fresh(), 4);
ok(e.status === "review" && e.interval === 4, "new + Easy -> review, 4 days");

// --- preview labels ---
const hints = SRS.preview(SRS.fresh());
ok(typeof hints[1] === "string" && typeof hints[4] === "string", "preview returns labels for all buttons");

// --- mastery threshold ---
let m = SRS.fresh();
m.status = "review"; m.interval = 25; m.seen = true; m.due = Date.now();
ok(SRS.isMastered(m) && SRS.status(m) === "mastered", "interval >= 21 -> mastered");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
