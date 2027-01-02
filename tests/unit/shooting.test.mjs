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
  // Max's redesign (PR 88) no longer uppercases these headers, so eFG% reads as written
  assert.match(html, /\.sp-h\{ font:600 11px\/1 var\(--font\); letter-spacing:0; text-transform:none;/);
  assert.match(html, /const SHOOT_TIP = \{ "eFG%": "Effective field goal %: \(FGM \+ half of 3PM\) ÷ FGA", "TS%": "True shooting %: PTS ÷ \(2 × \(FGA \+ 0\.44 × FTA\)\)" \}/);
});

// Players page: TS% column (Dec 28 product)
const plSrc = (() => { const a = html.indexOf("function Players({ S })"), b = html.indexOf("\n}\n", a); return html.slice(a, b); })();

test("Players table: TS% from finished games only, qualified at 5+ games and 5+ shots a game", () => {
  const line = plSrc.match(/const sh = shootEff\(s0\), g0 = s0\.gp \|\| 0, tsQ = [^;]+;/);
  assert.ok(line, "qualification line reads the finished totals (s0), not the live-merged ones");
  const q = new Function("shootEff", "s0", line[0] + " return { ts: sh.ts, tsQ };").bind(null, shootEff);
  const base = { pts: 100, fgm: 35, fga: 60, tpm: 10, ftm: 20, fta: 25 };
  assert.equal(q({ ...base, gp: 6 }).tsQ, true);
  assert.equal(q({ ...base, gp: 4 }).tsQ, false);                   // too few games
  assert.equal(q({ ...base, gp: 13 }).tsQ, false);                  // 60 shots over 13 games is under 5 a game
  assert.equal(q({ ...base, fgm: 70, gp: 6 }).tsQ, false);          // broken totals never qualify
  assert.equal(q({}).ts, null);
});

test("Players table: TS% sorts qualified shooters first, then the rest, blanks last", () => {
  const g = plSrc.match(/const g = r => (.+?);\n\s+const va = g\(a\)/s);
  assert.ok(g);
  const key = new Function("sort", "teamLook", "return r => " + g[1])({ k: "ts" }, () => ({}));
  const rows = [{ name: "one-game wonder", ts: 1.0, tsQ: false }, { name: "steady", ts: 0.61, tsQ: true }, { name: "none", ts: null, tsQ: false }, { name: "best", ts: 0.66, tsQ: true }];
  const order = [...rows].sort((a, b) => key(b) - key(a)).map(r => r.name);
  assert.deepEqual(order, ["best", "steady", "one-game wonder", "none"]);
});

test("Players table: TS% header and cell sit after AST, hidden on phones like the other stats, formula on hover", () => {
  assert.match(plSrc, /<\$\{H\} k="apg" label="AST" num cls="hm" \/><\$\{H\} k="ts" label="TS%" num cls="hm c-ts" tip=\$\{SHOOT_TIP\["TS%"\]/);
  assert.match(plSrc, /\(\+r\.apg\)\.toFixed\(1\) : "—"\}<\/td><td className="num hm c-ts" title=\$\{r\.ts != null \? SHOOT_TIP\["TS%"\] : null\}>\$\{r\.ts != null \? \(r\.ts \* 100\)\.toFixed\(1\) : "—"\}<\/td>/);
  assert.match(plSrc, /const H = \(\{ k, label, num, cls, tip \}\) => html`<th className=\$\{\(num \? "num " : ""\) \+ \(cls \|\| ""\)\} title=\$\{tip \|\| null\}>/);
  // header and body keep the same column count (11 with TS%; more when other branches add columns)
  const head = plSrc.slice(plSrc.indexOf("<thead><tr>"), plSrc.indexOf("</tr></thead>"));
  const body = plSrc.slice(plSrc.indexOf("<tbody>${slice.length"), plSrc.indexOf("</tr>`)", plSrc.indexOf("<tbody>${slice.length")));
  const nh = (head.match(/<th |<\$\{H\}/g) || []).length, nb = (body.match(/<td[ >]/g) || []).length;
  assert.ok(nh >= 11, `header cells ${nh}`);
  assert.equal(nb, nh, "every header cell has a body cell");
});

test("Players table: TS% only shows from 1180px, so the clipped desktop table never loses its right edge", () => {
  assert.match(html, /@media \(max-width: 1179px\)\{ \.pl-t \.c-ts\{ display: none; \} \}/);
  // header and body cell both carry c-ts, so they hide together and the columns stay aligned
  assert.match(plSrc, /label="TS%" num cls="hm c-ts"/);
  assert.match(plSrc, /<td className="num hm c-ts"/);
  // the 900px+ wrapper clips rather than scrolls (the reason for the rule)
  assert.match(html, /@media \(min-width: 900px\)\{ \.pl-tw\{ overflow: clip; \} \.pl-tw \.tscroll\{ overflow: visible; \}/);
});
