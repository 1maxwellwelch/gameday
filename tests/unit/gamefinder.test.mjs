// Game finder (index.html gameFinder / gfLine / TrGames): every final game a drafted player scored for a roster, searchable.
// Synthetic games in the shape allGames returns (invented players), never league exports.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), gameFinder = app.get("gameFinder"), gfLine = app.get("gfLine");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const G = (player, team, fp, o = {}) => ({ player, team, fp, date: "2026-12-01", opp: "Rice", result: "W", week: 5, manager: "a", pts: 20, reb: 5, ast: 3, dd: 0, td: 0, ...o });
const games = [
  G("Ann One", "Duke", 52, { dd: 1, reb: 11 }),
  G("Ben Two", "Kansas", 61, { manager: "b", week: 6, date: "2026-12-08", td: 1, dd: 0, reb: 10, ast: 10 }),
  G("Cal Three", "Duke", 52, { date: "2026-11-28", week: 4 }),
  G("Dee Four", "Iowa", 30, { result: "L", manager: "b" }),
  G("Eve Live", "Duke", 80, { live: true, result: "" }),
  G("Fay Bad", "Duke", NaN),
  G("Gus Nodate", "Duke", 40, { date: "" }),
];

test("finals only, ranked by FPTS; ties go to the earlier date, then the name; broken games are counted, not shown", () => {
  const r = gameFinder(games, {});
  assert.deepEqual(r.top.map(g => g.player), ["Ben Two", "Cal Three", "Ann One", "Dee Four"]);
  assert.equal(r.total, 4); assert.equal(r.bad, 3); assert.equal(r.more, 0);
  assert.deepEqual(gameFinder(games.slice().reverse(), {}).top.map(g => g.player), r.top.map(g => g.player));
});

test("filters: manager, week, school (name or part of it), double-doubles", () => {
  assert.deepEqual(gameFinder(games, { manager: "b" }).top.map(g => g.player), ["Ben Two", "Dee Four"]);
  assert.deepEqual(gameFinder(games, { week: 5 }).top.map(g => g.player), ["Ann One", "Dee Four"]);
  assert.deepEqual(gameFinder(games, { school: "duk" }).top.map(g => g.player), ["Cal Three", "Ann One"]);
  assert.deepEqual(gameFinder(games, { school: "  KANSAS " }).top.map(g => g.player), ["Ben Two"]);
  const d = gameFinder(games, { dd: true });
  assert.deepEqual(d.top.map(g => g.player), ["Ben Two", "Ann One"]); assert.equal(d.dd, 1); assert.equal(d.td, 1);
  assert.equal(gameFinder(games, { school: "nowhere" }).total, 0);
  assert.equal(JSON.stringify(gameFinder(null, {})), JSON.stringify({ total: 0, bad: 0, dd: 0, td: 0, top: [], more: 0 }));
});

test("shows 25 at a time and says how many more", () => {
  const many = Array.from({ length: 60 }, (_, i) => G("P" + String(i).padStart(2, "0"), "Duke", 100 - i));
  const r = gameFinder(many, {});
  assert.equal(r.top.length, 25); assert.equal(r.more, 35);
  assert.equal(gameFinder(many, { limit: 50 }).more, 10);
});

test("one facts line per game", () => {
  assert.equal(gfLine(G("Ben Two", "Kansas", 61, { td: 1, reb: 10, ast: 10, week: 6 })), "Kansas beat Rice | 20 pts, 10 reb, 10 ast, triple-double | Wk 6");
  assert.equal(gfLine(G("Dee Four", "Iowa", 30, { result: "L" })), "Iowa lost to Rice | 20 pts, 5 reb, 3 ast | Wk 5");
});

test("display only, in Max's Trophy Room section style; its own text colors are the theme's ink or gray", () => {
  const a = html.indexOf("function gameFinder("), b = html.indexOf("const fmtN = ");
  assert.ok(a > 0 && b > a);
  const c = html.indexOf("function TrGames("), d = html.indexOf("\n}\n", c);
  for (const part of [html.slice(a, b), html.slice(c, d)]) assert.doesNotMatch(part, /\.set\(|\.add\(|setDoc|updateDoc|fbSet|fbWrite|writeBatch|deleteDoc/);
  assert.match(html.slice(c, d), /<section className="tr-gx">\n    <div className="sec-head"><div><h2>Every game on our rosters<\/h2>/);
  assert.match(html.slice(c, d), /<table className="pl-t tx-t tr-gxt">/);
  assert.match(html, /<\$\{TrGames\} S=\$\{S\} games=\$\{games\} \/>/);
  const css = [...html.matchAll(/^(?:\.tr-gx|@media \(max-width: 640px\)\{ \.tr-gxf)[^\n]*$/gm)].map(m => m[0]).join("\n");
  assert.ok(css.length > 0);
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.ok(["var(--ink)", "var(--muted)"].includes(m[1].trim()), m[1]);
  assert.doesNotMatch(html.slice(c, d), /SgMono/, "the manager is a dot plus ink text, not white text on the manager's color");
});

test("phones: fields are 16px so iPhone Safari doesn't zoom, controls are at least 40px tall", () => {
  const m = /@media \(max-width: 640px\)\{ \.tr-gxf select\{[^\n]*\}/.exec(html);
  assert.ok(m, "phone rule for the game list");
  assert.match(m[0], /\.tr-gxf select\{ flex: 1 1 45%; font-size: 16px; min-height: 40px; \}/);
  assert.match(m[0], /\.tr-gxf \.pl-q\{ max-width: none; font-size: 16px; min-height: 40px; \}/);
  assert.match(html, /\.tr-gxm\{ margin-top: 10px; min-height: 40px;/);
});

test("each game row opens the Game sheet for that date and those two schools; player and school links inside keep their own action", () => {
  const src = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
  const c = src.indexOf("function TrGames("), body = src.slice(c, src.indexOf("\n}\n", c));
  assert.match(body, /const open = g => gsOpen\(\{ d: g\.date, a: g\.team, b: g\.opp \}\);/);
  const at = body.indexOf('<tr key=${g.player + g.date}'), row = body.slice(at, body.indexOf("</tr>`", at));
  assert.match(row, /closest\("\[data-player\],\[data-tcard\],\.tm-card"\)\) return; open\(g\);/);
  assert.match(row, /role="button" tabIndex="0"/);
  assert.ok(src.includes("function GameSheetHost("), "the Game sheet is on this branch");
});
