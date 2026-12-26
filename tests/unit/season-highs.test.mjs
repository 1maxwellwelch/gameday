// Player card season highs (Dec 26): best PTS/REB/AST/FPTS of the season and what the latest finished game set.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), highs = app.get("seasonHighs"), txt = app.get("seasonHighsTxt");
const J = x => JSON.parse(JSON.stringify(x));
const G = (date, pts, reb, ast, fp, extra = {}) => ({ date, pts, reb, ast, fp, result: "W", ...extra });
const season = [G("2026-11-03", 14, 5, 2, 25), G("2026-11-07", 20, 3, 4, 30), G("2026-11-10", 12, 8, 1, 24), G("2026-11-14", 27, 6, 4, 41.5), G("2026-11-18", 18, 11, 3, 35), G("2026-11-21", 31, 4, 5, 44)];

test("season bests and what the latest finished game set", () => {
  const h = J(highs(season));
  assert.equal(h.gp, 6); assert.deepEqual([h.best.pts, h.best.reb, h.best.ast, h.best.fp].map(b => b.v), [31, 11, 5, 44]);
  assert.deepEqual(h.last.map(t => [t.k, t.kind, t.v, t.prev]), [["pts", "high", 31, 27], ["ast", "high", 5, 4], ["fp", "high", 44, 41.5]]);
  assert.equal(txt(highs(season)), "Last game was a season high in points (31, was 27), assists (5, was 4), FPTS (44, was 41.5). Season highs: 31 PTS · 11 REB · 5 AST · 44 FPTS");
});

test("a tie is noted but not called a new high; no lead sentence without a new high", () => {
  const h = J(highs([...season.slice(0, 5), G("2026-11-21", 27, 2, 1, 20)]));
  assert.deepEqual(h.last.map(t => [t.k, t.kind]), [["pts", "ties"]]);
  assert.match(txt(highs([...season.slice(0, 5), G("2026-11-21", 27, 2, 1, 20)])), /^Season highs: 27 PTS/);
});

test("fails closed: fewer than 4 finished games, live or unfinished games, broken lines, duplicates", () => {
  assert.equal(highs(season.slice(0, 3)), null);
  const h = J(highs([...season.slice(0, 4), G("2026-11-30", 60, 20, 10, 90, { live: true }), G("2026-12-01", 70, 1, 1, 80, { result: "" }), { date: "2026-12-02", pts: "x", reb: 1, ast: 1, fp: 1, result: "W" }, season[3]]));
  assert.equal(h.gp, 4); assert.equal(h.best.pts.v, 27); assert.equal(h.lastDate, "2026-11-14");
  assert.equal(txt(null), "");
});

test("shown on the player card's Form tab, in the card's ink color, with no gendered words", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /const t = seasonHighsTxt\(seasonHighs\(games\)\); return t \? html`<p className="pc-hi">\$\{t\}<\/p>` : null;/);
  assert.match(src, /\.pc-hi\{[^}]*color: var\(--ink\)/);
  const fn = src.slice(src.indexOf("function seasonHighsTxt"), src.indexOf("function seasonWeeks"));
  assert.doesNotMatch(fn, /\b(his|her|he|she)\b/i);
});

test("the line takes the card's own ink in both themes (white on the dark card, near-black on the light card)", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /\n\.pcard\.uc\.bx\{ --ink:#fff;/);
  assert.match(src, /html:not\(\[data-theme="dark"\]\) \.pcard\.uc\.bx\{\n  --ink:#121418;/);
  assert.doesNotMatch(src.slice(src.indexOf("/* Dec 26 player card season highs"), src.indexOf(".pc-hi{") + 200), /color: (#|rgb|var\(--muted\))/);
});
