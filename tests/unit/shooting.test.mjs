// Dec 28: true shooting and effective FG% on the player card's Stats tab (claude/shooting).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const shootEff = app.get("shootEff");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test("textbook formulas on summed totals", () => {
  const e = shootEff({ pts: 20, fgm: 7, fga: 15, tpm: 2, ftm: 4, fta: 5 });
  close(e.efg, 8 / 15); close(e.ts, 20 / (2 * (15 + 0.44 * 5)));
  assert.equal((e.ts * 100).toFixed(1), "58.1"); assert.equal((e.efg * 100).toFixed(1), "53.3");
  // a free-throw-only line has a TS% but no eFG%
  const ft = shootEff({ pts: 4, fgm: 0, fga: 0, tpm: 0, ftm: 4, fta: 4 }); assert.equal(ft.efg, null); close(ft.ts, 4 / (2 * 1.76));
});

test("fails closed: broken totals or no attempts give no number", () => {
  for (const t of [{ pts: 10, fgm: 6, fga: 5, tpm: 0, ftm: 0, fta: 0 }, { pts: 10, fgm: 3, fga: 5, tpm: 4, ftm: 0, fta: 0 },
    { pts: 10, fgm: 3, fga: 5, tpm: 1, ftm: 3, fta: 2 }, { pts: "x", fgm: 1, fga: 2, tpm: 0, ftm: 0, fta: 0 }, { pts: 2, fgm: 1, fga: 2, tpm: 0, ftm: -1, fta: 0 }, null])
    assert.deepEqual({ ...shootEff(t) }, { efg: null, ts: null });
  assert.deepEqual({ ...shootEff({ pts: 0, fgm: 0, fga: 0, tpm: 0, ftm: 0, fta: 0 }) }, { efg: null, ts: null });
});

test("Stats tab splits table gets eFG% and TS% columns after FT%, filled from the same games", () => {
  const a = html.indexOf("function PlSplits("), b = html.indexOf("\n}\n", a), src = html.slice(a, b);
  assert.match(src, /"FT%", "eFG%", "TS%", "FPTS"\]/);
  // the row cells follow the header order: FT% cell, then eFG%, TS%, then FPTS
  assert.match(src, /pc\("ftm", "fta"\), \.\.\.\(e => \[e\.efg, e\.ts\]/);
  // run the table's own row code on two games: totals 15-30 FG, 4 3PM, 8-10 FT, 42 PTS
  const rowSrc = src.slice(src.indexOf("const row = L =>"), src.indexOf("return html`<div>"));
  const row = new Function("shootEff", "hasMin", rowSrc + "; return row;")(shootEff, false);
  const G = [{ pts: 20, fgm: 7, fga: 15, tpm: 2, tpa: 5, ftm: 4, fta: 5, fp: 20 }, { pts: 22, fgm: 8, fga: 15, tpm: 2, tpa: 6, ftm: 4, fta: 5, fp: 22 }];
  const r = row(G);
  assert.equal(r[r.length - 3], ((17 / 30) * 100).toFixed(1));                 // eFG% 56.7
  assert.equal(r[r.length - 2], ((42 / (2 * (30 + 4.4))) * 100).toFixed(1));     // TS% 61.0
  assert.equal(r[r.length - 1], "21.0");
});

test("headers keep their casing and explain the formula", () => {
  assert.match(html, /\.sp-h \.c-eFGp\{ text-transform:none; \}/);
  assert.match(html, /const SHOOT_TIP = \{ "eFG%": "Effective field goal %: \(FGM \+ half of 3PM\) ÷ FGA", "TS%": "True shooting %: PTS ÷ \(2 × \(FGA \+ 0\.44 × FTA\)\)" \}/);
});
