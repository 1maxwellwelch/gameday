// Form tab's spread line: facts about games already played (no projection).
import test from "node:test"; import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";
import { readFileSync } from "node:fs";
const app = loadApp(), plain = v => JSON.parse(JSON.stringify(v));
const gameSpread = app.get("gameSpread"), typicalGame = app.get("typicalGame");
const G = fps => fps.map((fp, i) => ({ date: `2026-11-${String(i + 3).padStart(2, "0")}`, fp }));
const wk = (live, fps) => ({ live, rosters: { a: [{ games: fps.map(fp => ({ fp })) }], b: [] } });
test("low, median and high count finished games only", () => {
  assert.deepEqual(plain(gameSpread([...G([10, 30, 20]), { date: "2026-12-01", fp: 99, live: true }], null)), { gp: 3, low: 10, med: 20, high: 30, typical: null, above: null });
});
test("median of an even count is the mean of the middle two", () => assert.equal(gameSpread(G([10, 20, 30, 40]), null).med, 25));
test("above counts games strictly over the typical game", () => assert.equal(gameSpread(G([10, 20, 30]), 20).above, 1));
test("no finished games gives nothing to show", () => { assert.equal(gameSpread([], 5), null); assert.equal(gameSpread([{ date: "2026-12-01", fp: 9, live: true }], 5), null); });
test("typical game is the median over finished weeks' rostered games", () => {
  assert.equal(typicalGame([wk(false, [10, 20]), wk(false, [30]), wk(true, [500])]), 20);
  assert.equal(typicalGame([]), null); assert.equal(typicalGame([wk(true, [5])]), null);
});
test("negative games count as real games", () => assert.equal(gameSpread(G([-3, 4, 9]), 0).low, -3));
test("the Form tab shows the line only with 3 or more games and says nothing about the future", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const i = src.indexOf('id="gc-sum"'); assert.ok(i > 0);
  const chunk = src.slice(i - 400, i + 400);
  assert.match(chunk, /sp\.gp < 3/); assert.doesNotMatch(chunk, /project|expect|forecast|will /i);
});
