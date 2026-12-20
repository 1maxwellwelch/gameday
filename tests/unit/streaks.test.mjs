// Player card scoring streaks (index.html fpRuns / runTxt). Synthetic games (invented), never league exports.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), fpRuns = app.get("fpRuns"), runTxt = app.get("runTxt");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const G = (d, fp, o = {}) => ({ date: d, fp, result: "W", ...o });
const J = x => JSON.parse(JSON.stringify(x));
const a = [G("2026-11-03", 30), G("2026-11-06", 26), G("2026-11-10", 18), G("2026-11-13", 27), G("2026-11-17", 25), G("2026-11-20", 31), G("2026-11-24", 29), G("2026-11-27", 40, { live: true, result: "" })];

test("runs at or above a mark, in date order; live games skipped", () => {
  const r = J(fpRuns(a.slice().reverse(), 25));
  assert.equal(r.games, 7);
  assert.deepEqual(r.current, { n: 4, from: "2026-11-13", to: "2026-11-24" });
  assert.deepEqual(r.longest, { n: 4, from: "2026-11-13", to: "2026-11-24" });
});

test("the default mark is the average of finished games, to one decimal", () => {
  const r = fpRuns(a);
  assert.equal(r.mark, 26.6); // (30+26+18+27+25+31+29)/7 = 26.57
  assert.equal(r.current.n, 2); assert.equal(r.longest.n, 2);
});

test("under the mark ends a run; exactly the mark counts; bad lines are skipped", () => {
  assert.equal(fpRuns([G("d1", 25), G("d2", 24.99), G("d3", 25)], 25).current.n, 1);
  const r = fpRuns([G("d1", NaN), G("d2", 30), G("", 30), null, G("d3", 30, { result: "" })], 25);
  assert.equal(r.games, 1);
  assert.equal(fpRuns([], 25), null); assert.equal(fpRuns(null), null);
});

test("one plain line; nothing under two straight games except the season best", () => {
  assert.equal(runTxt(fpRuns(a, 25)), "4 games in a row at or above the 25 FPTS average · season best");
  assert.equal(runTxt(fpRuns([G("d1", 30), G("d2", 30), G("d3", 30), G("d4", 1), G("d5", 30), G("d6", 30)], 20)), "2 games in a row at or above the 20 FPTS average · season best 3");
  assert.equal(runTxt(fpRuns([G("d1", 30), G("d2", 30), G("d3", 1)], 20)), "Season best: 2 games in a row at or above the 20 FPTS average");
  assert.equal(runTxt(null), "");
  assert.doesNotMatch(runTxt(fpRuns(a, 25)), /\b(will|likely|expect|chance|due|his)\b/i);
});

test("display only, under the Form chart, card ink color", () => {
  const s = html.indexOf("function fpRuns("), e = html.indexOf("const runTxt");
  assert.ok(s > 0 && e > s);
  assert.doesNotMatch(html.slice(s, e), /\.set\(|\.add\(|setDoc|updateDoc|fbSet|fbWrite|writeBatch/);
  assert.match(html, /const r = fpRuns\(games\); const t = runTxt\(r\); return t && r\.games >= 3 \? html`<p className="pc-run">/);
  const css = /^\.pc-run\{[^\n]*$/m.exec(html)[0];
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
});

test("short enough for one or two lines on a phone", () => {
  const long = runTxt(fpRuns([G("d1", 30), G("d2", 30), G("d3", 30), G("d4", 1), G("d5", 30), G("d6", 30)], 20.5));
  assert.ok(long.length <= 70, long);
});
