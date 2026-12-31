// Compare sheet recent form (Dec 31): FPTS per game over the last 3 finished weeks, from pstats per-week totals.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const rf = loadApp().get("recentFpg");
const S = wk => ({ n: "A", t: "X", gp: 9, fp: 200, wk });

test("last 3 finished weeks only; the live week and older weeks are left out", () => {
  const s = S({ 4: { f: 100, g: 2 }, 5: { f: 30, g: 2 }, 6: { f: 45, g: 3 }, 7: { f: 25, g: 1 }, 8: { f: 90, g: 2 } });
  assert.equal(rf(s, 8), 16.67);
  assert.equal(rf(s, 8, 1), 25);
});

test("skips weeks with no games, rounds to 2 places, and gives nothing without games", () => {
  assert.equal(rf(S({ 5: { f: 20, g: 3 }, 7: { f: 21, g: 3 } }), 8), 6.83);
  assert.equal(rf(S({ 8: { f: 40, g: 2 } }), 8), null);
  assert.equal(rf(S({}), 8), null);
  assert.equal(rf(null, 8), null);
  assert.equal(rf(S({ 1: { f: 9, g: 1 } }), 1), null);
  assert.equal(rf(S({ 1: { f: 9, g: 1 } }), 2), 9);
});

test("fails closed on a broken week", () => {
  assert.equal(rf(S({ 6: { f: "x", g: 2 }, 7: { f: 20, g: 2 } }), 8), null);
  assert.equal(rf(S({ 6: { f: 10, g: 1.5 }, 7: { f: 20, g: 2 } }), 8), null);
});

test("shown in the Compare sheet between Best game and Last week", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /\["Best game", [^\]]+\], \["Last 3 weeks, per game", recentFpg\(pa, current\.week\), recentFpg\(pb, current\.week\)\], \["Last week"/);
});

test("the row label is no longer than the longest existing label, so the phone layout keeps its width", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const rows = src.slice(src.indexOf("const rows = [[\"FPTS / game\""), src.indexOf("return html`<div className=\"cmp\">"));
  const labels = [...rows.matchAll(/\["([^"]+)", /g)].map(m => m[1]);
  assert.ok(labels.includes("Last 3 weeks, per game"));
  assert.ok("Last 3 weeks, per game".length <= Math.max(...labels.filter(l => l !== "Last 3 weeks, per game").map(l => l.length)) + 2);
});
