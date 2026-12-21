// Career milestones (index.html careerTotals / nextMilestones / msLine). Synthetic ESPN-shaped feeds (invented players).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), careerTotals = app.get("careerTotals"), nextMilestones = app.get("nextMilestones"), msLine = app.get("msLine");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const J = x => JSON.parse(JSON.stringify(x));
const L = ["GP", "GS", "MIN", "FG", "PTS", "REB", "AST", "BLK", "STL"];
const feed = (rows, totals) => ({ categories: [{ name: "averages", labels: L, statistics: [] }, { name: "totals", labels: L, totals, statistics: rows.map(s => ({ stats: s })) }] });
const rows = [["31", "30", "900", "150-320", "412", "190", "60", "22", "30"], ["33", "33", "1010", "200-410", "551", "240", "88", "31", "41"]];

test("career totals: ESPN's career row when sent, else the seasons added up", () => {
  assert.deepEqual(J(careerTotals(feed(rows))), { PTS: 963, REB: 430, AST: 148, BLK: 53, STL: 71 });
  assert.deepEqual(J(careerTotals(feed(rows, ["64", "63", "1910", "350-730", "1,001", "430", "148", "53", "71"]))), { PTS: 1001, REB: 430, AST: 148, BLK: 53, STL: 71 });
});

test("fails closed: no totals category, a bad value or a blank leaves that stat out", () => {
  assert.equal(careerTotals({ categories: [{ name: "averages", labels: L, statistics: [{ stats: ["31", "30", "29", "", "13.3", "6.1", "1.9", "0.7", "1.0"] }] }] }), null);
  assert.equal(careerTotals(null), null);
  const bad = careerTotals(feed([["31", "30", "900", "150-320", "412", "x", "60", "", "30"]]));
  assert.equal("REB" in bad, false); assert.equal("BLK" in bad, false); assert.equal(bad.PTS, 412);
});

test("next milestone and distance; within 5% counts as in reach", () => {
  const m = J(nextMilestones({ PTS: 963, REB: 430, AST: 148 }));
  assert.equal(m[0].k, "PTS"); assert.equal(m[0].away, 37); assert.equal(m[0].near, true);
  assert.equal(m.find(x => x.k === "REB").near, false);
  assert.equal(nextMilestones({ PTS: 3050 }).length, 0);
  assert.equal(nextMilestones(null).length, 0);
});

test("one facts line, no forecast words", () => {
  assert.equal(msLine({ k: "PTS", have: 963, next: 1000, away: 37 }), "37 points from 1,000 career points (963 now)");
  assert.doesNotMatch(msLine({ k: "REB", have: 480, next: 500, away: 20 }), /\b(will|likely|expect|chance|pace|projected|his)\b/i);
});

test("display only, in the career panel, only milestones in reach, card ink color", () => {
  const a = html.indexOf("const MS_STEPS"), b = html.indexOf("const msLine");
  assert.ok(a > 0 && b > a);
  assert.doesNotMatch(html.slice(a, b), /\.set\(|setDoc|updateDoc|writeBatch|averages\b(?!")/);
  assert.match(html, /const ms = nextMilestones\(careerTotals\(st\)\)\.filter\(m => m\.near\)\.slice\(0, 2\);/);
  const css = [...html.matchAll(/^\.cr-ms[^\n]*$/gm)].map(m => m[0]).join("\n");
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
});

test("phone fit: the longest line in reach stays under 52 characters, wraps, and uses full-strength text", () => {
  const steps = app.get("MS_STEPS"), long = [];
  for (const [k, list] of Object.entries(steps)) for (const next of list) {
    const away = Math.ceil(next * 0.05); long.push(msLine({ k, have: next - away, next, away }).length);
  }
  assert.ok(Math.max(...long) <= 52, `longest ${Math.max(...long)}`);
  const rule = html.match(/\.cr-ms\{([^}]*)\}/)[1];
  assert.doesNotMatch(rule, /nowrap|overflow/);
  assert.match(rule, /color:var\(--ink\)/);
  assert.ok(Number(rule.match(/font:\d+ ([\d.]+)px/)[1]) >= 12);
});
