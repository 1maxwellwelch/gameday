// Compare sheet FPTS per 40 minutes and minutes per game (Jan 1): rates from pstats season totals; facts only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), p40 = app.get("fpPer40"), mpg = app.get("pstMpg");

test("per-40 and minutes per game from totals, rounded", () => {
  assert.equal(p40({ gp: 10, min: 200, fp: 150 }), 30);
  assert.equal(p40({ gp: 10, min: 140, fp: 120 }), 34.29);
  assert.equal(mpg({ gp: 10, min: 205 }), 20.5);
});

test("fails closed: under 5 games, under 10 minutes a game, broken totals", () => {
  assert.equal(p40({ gp: 4, min: 100, fp: 50 }), null);
  assert.equal(p40({ gp: 10, min: 99, fp: 50 }), null);
  assert.equal(p40({ gp: 10, min: "x", fp: 50 }), null);
  assert.equal(p40({ gp: 10, min: 0, fp: 0 }), null);
  assert.equal(p40(null), null);
  assert.equal(mpg(null), null); assert.equal(mpg({ gp: 0, min: 0 }), null);
});

test("shown in Compare after Games, with labels that fit the phone row", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /\["Games", pa && pa\.gp, pb && pb\.gp\], \["Minutes \/ game", pstMpg\(pa\), pstMpg\(pb\)\], \["FPTS per 40 minutes", fpPer40\(pa\), fpPer40\(pb\)\], /);
  assert.ok("FPTS per 40 minutes".length <= "Games left this week".length);
});
