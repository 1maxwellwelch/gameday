// 2027 NCAA tournament dates on the March page (index.html MM27_ROUNDS / mm27Rows / mmDays). Dates from NCAA.com (checked Dec 12-13).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), rows = app.get("mm27Rows"), R = app.get("MM27_ROUNDS"), mmDays = app.get("mmDays"), weekRange = app.get("weekRange");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const J = x => JSON.parse(JSON.stringify(x));

test("the 2027 calendar: Selection Sunday Mar 14, Opening Round Mar 16-17, Final Four Apr 3, title Apr 5; in order", () => {
  assert.deepEqual(J(R.map(r => r[0])), ["Selection Sunday", "Opening Round", "First Round", "Second Round", "Sweet 16", "Elite Eight", "Final Four", "Championship"]);
  assert.deepEqual(J(R[0]), ["Selection Sunday", "2027-03-14", "2027-03-14"]);
  assert.deepEqual(J(R[1]), ["Opening Round", "2027-03-16", "2027-03-17"]);
  assert.deepEqual(J(R[6]), ["Final Four", "2027-04-03", "2027-04-03"]);
  assert.deepEqual(J(R[7]), ["Championship", "2027-04-05", "2027-04-05"]);
  for (let i = 1; i < R.length; i++) assert.ok(R[i][1] > R[i - 1][2], R[i][0]);
  for (const r of R) assert.ok(r[1] <= r[2]);
});

test("rounds inside the league's Week 20 (from settings) are marked; Selection Sunday never is", () => {
  const settings = { weeks: 20, startDate: "2026-11-02" }; // Week 20 = Mar 15-21 with this start
  const w = J(weekRange(settings, 20)); assert.deepEqual(w, { start: "2027-03-15", end: "2027-03-21" });
  const r = rows(settings, "2026-12-20");
  assert.deepEqual(J(r.filter(x => x.wk20).map(x => x.k)), ["Opening Round", "First Round", "Second Round"]);
  assert.ok(r.every(x => x.st === "next"));
});

test("no Week 20 in settings means nothing is marked (never assumed)", () => {
  assert.ok(rows({ weeks: 19, startDate: "2026-11-02" }, "2026-12-20").every(x => !x.wk20));
  assert.ok(rows({}, "2026-12-20").every(x => !x.wk20));
  assert.ok(rows(null, "2026-12-20").every(x => !x.wk20));
});

test("past, current and upcoming rounds", () => {
  const r = rows({ weeks: 20, startDate: "2026-11-02" }, "2027-03-19");
  assert.deepEqual(J(r.map(x => x.st)), ["done", "done", "now", "next", "next", "next", "next", "next"]);
});

test("dates read as weekday and day; a two-day round reads as a range", () => {
  assert.equal(mmDays("2027-03-14", "2027-03-14"), "Sun, Mar 14");
  assert.equal(mmDays("2027-03-16", "2027-03-17"), "Tue, Mar 16 to Mar 17");
  assert.equal(mmDays("2027-04-03", "2027-04-03"), "Sat, Apr 3");
});

test("display only, on the March page, all text in ink", () => {
  assert.match(html, /<section className="mm-27"><div className="mm-sh"><span className="mm-k">2027 tournament<\/span>/);
  const css = [...html.matchAll(/^\.mm-27[^\n]*$/gm)].map(m => m[0]).join("\n");
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
  const a = html.indexOf("const MM27_ROUNDS"), b = html.indexOf("const mmDays");
  assert.doesNotMatch(html.slice(a, b), /\.set\(|setDoc|updateDoc|writeBatch|seed|project|favorite/i);
});

test("the round under way says so, in words and for screen readers; not by color alone", () => {
  assert.match(html, /aria-current=\$\{r\.st === "now" \? "date" : null\}/);
  assert.match(html, /r\.st === "now" \? "Under way" : ""/);
  assert.match(html, /\.mm-27l li\.now \{ box-shadow: inset 3px 0 0 var\(--ink\);/);
});
