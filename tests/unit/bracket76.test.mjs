// 2027 NCAA bracket model (76 teams, 12 Opening Round games). Synthetic bracket with invented team names.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), bkCheck = app.get("bkCheck"), bkGames = app.get("bkGames");
const J = x => JSON.parse(JSON.stringify(x));
const OPEN = { 0: [16, 11], 1: [16, 11], 2: [16, 15, 12, 11], 3: [16, 15, 12, 11] }; // 12 pairs
function fake() {
  const regions = ["East", "West", "South", "Midwest"].map((name, ri) => { const lines = {};
    for (let sd = 1; sd <= 16; sd++) lines[sd] = OPEN[ri].includes(sd) ? [`${name} ${sd}a`, `${name} ${sd}b`] : `${name} ${sd}`;
    return { name, lines }; });
  return { regions, ff: [[0, 1], [2, 3]] };
}

test("a full 76-team bracket checks out: 64 lines, 12 Opening Round games, 75 games in all", () => {
  const b = fake();
  assert.deepEqual(J(bkCheck(b)), []);
  const g = bkGames(b, {});
  assert.equal(g.length, 75);
  assert.equal(g.filter(x => x.round === 0).length, 12);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(r => g.filter(x => x.round === r).length), [32, 16, 8, 4, 2, 1]);
});

test("first-round pairs follow the bracket order 1-16, 8-9, 5-12, 4-13, 6-11, 3-14, 7-10, 2-15", () => {
  const g = bkGames(fake(), {}).filter(x => x.round === 1 && x.region === 0);
  assert.deepEqual(J(g.map(x => x.seeds)), [[1, 16], [8, 9], [5, 12], [4, 13], [6, 11], [3, 14], [7, 10], [2, 15]]);
  assert.equal(g[0].a, "East 1"); assert.equal(g[0].b, null, "the 16 line waits on its Opening Round game");
});

test("results fill the next game; a winner who wasn't in the game is ignored", () => {
  const b = fake();
  let g = bkGames(b, { "O-0-16": "East 16b", "R1-0-0": "East 16b", "R1-0-1": "East 9", "R1-0-2": "Nobody" });
  const byId = Object.fromEntries(J(g).map(x => [x.id, x]));
  assert.equal(byId["R1-0-0"].b, "East 16b");
  assert.deepEqual([byId["R2-0-0"].a, byId["R2-0-0"].b], ["East 16b", "East 9"]);
  assert.equal(byId["R1-0-2"].winner, null);
  assert.deepEqual([byId["C"].a, byId["C"].b], [null, null]);
});

test("a full set of results crowns one champion through the Final Four pairing", () => {
  const b = fake(), res = {};
  for (let pass = 0; pass < 8; pass++) for (const x of bkGames(b, res)) if (!res[x.id] && x.a && x.b) res[x.id] = x.a; // favor side a
  const g = J(bkGames(b, res)), c = g.find(x => x.id === "C");
  assert.equal(c.winner, "East 1");
  assert.deepEqual(g.filter(x => x.round === 5).map(x => [x.a, x.b]), [["East 1", "West 1"], ["South 1", "Midwest 1"]]);
});

test("bracket check names what's wrong", () => {
  const b = fake(); b.regions[1].lines[11] = "West 11"; delete b.regions[2].lines[5];
  b.regions[3].lines[1] = "East 1"; b.ff = [[0, 1], [1, 2]];
  const e = J(bkCheck(b)).join(" | ");
  assert.match(e, /South 5 seed missing/); assert.match(e, /11 Opening Round games/); assert.match(e, /East 1 appears twice/);
  assert.match(e, /teams \(need 76\)/); assert.match(e, /Final Four pairing/);
  assert.match(J(bkCheck(null)).join(" "), /0 regions/);
});

test("the bracket view shows only once a complete bracket is loaded, and shows no picks or odds", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.ok(src.includes("${S.bk27 && S.bk27.b && !bkCheck(S.bk27.b).length ? html`<${Bracket76} b=${S.bk27.b} res=${S.bk27.res} />` : null}"));
  const at = src.indexOf("function Bracket76("), c = src.slice(at, src.indexOf("\n}\n", at));
  assert.doesNotMatch(c, /odds|predict|project|pick|chance/i);
});
