// Schedule grid panel (Players tab, display only): games per school per fantasy week from the built-in schedule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const S = app.get("mergeSettings")(null);
const schedGrid = app.get("schedGrid"), schedWeeks = app.get("schedWeeks"), weekRange = app.get("weekRange"), weekNo = app.get("weekNo");
const SCHED = app.get("SCHED");
const plain = x => JSON.parse(JSON.stringify(x)); // values from the app's sandbox come from another realm

test("counts each school's games inside each week, both ends included", () => {
  const sched = { Alpha: [["2026-12-21", "X"], ["2026-12-27", "Y"], ["2026-12-28", "Z"]], Beta: [] };
  const w = weekNo(S, "2026-12-21");
  assert.equal(weekRange(S, w).start, "2026-12-21");
  const g = schedGrid(sched, S, [w, w + 1]);
  assert.deepEqual(plain(g.rows.map(r => [r.team, r.counts])), [["Alpha", [2, 1]], ["Beta", [0, 0]]]);
  assert.deepEqual(plain(g.sum.map(x => [x.off, x.two])), [[1, 1], [1, 0]]);
});

test("Christmas Week from the real schedule: every school listed, counts add up", () => {
  const w = weekNo(S, "2026-12-23");
  const g = schedGrid(SCHED, S, [w]);
  assert.equal(g.rows.length, Object.keys(SCHED).length);
  const games = g.rows.reduce((n, r) => n + r.counts[0], 0);
  const direct = Object.values(SCHED).flat().filter(x => x[0] >= "2026-12-21" && x[0] <= "2026-12-27").length;
  assert.equal(games, direct);
  assert.ok(g.sum[0].off > 0, "some schools are off over Christmas");
});

test("weeks shown: this week and up to five more, none past the regular season", () => {
  const last = S.weeks || 20;
  const w = weekNo(S, "2026-12-23");
  assert.deepEqual(plain(schedWeeks(S, "2026-12-23", 6)), [w, w + 1, w + 2, w + 3, w + 4, w + 5]);
  assert.deepEqual(plain(schedWeeks(S, weekRange(S, last).start, 6)), [last]);
  assert.deepEqual(plain(schedWeeks(S, "2027-06-01", 6)), []);
  assert.equal(schedWeeks(S, "2026-10-01", 6)[0], 1);
});

test("the panel sits in the Players tab and writes nothing", async () => {
  const fs = await import("node:fs");
  const { appPath } = await import("../helpers/load.mjs");
  const src = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
  const a = src.indexOf("function SchedGrid("), b = src.indexOf("function Players(");
  assert.ok(a > 0 && b > a);
  const body = src.slice(a, b);
  assert.ok(!/db\.|\.set\(|\.update\(|\.delete\(|api\./.test(body), "no writes in the panel");
  assert.ok(src.slice(b, src.indexOf("\n}\n", b)).includes("<${SchedGrid} S=${S} />"));
});
