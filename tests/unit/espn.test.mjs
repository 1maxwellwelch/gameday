// ESPN parsers (scraper.js section 2) against synthetic ESPN-shaped payloads.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";
import { scoreboard, boxBlock, boxBlockNoDreb } from "../fixtures/espn.mjs";

const app = loadApp();
const plan = JSON.parse(JSON.stringify(app.get("espnPlan")(scoreboard, "2026-12-09")));
const byId = Object.fromEntries(plan.map(g => [g.id, g]));

test("espnPlan reads every game on the scoreboard, away team first", () => {
  assert.equal(plan.length, 5);
  const g = byId["9001"];
  assert.equal(g.a, "Duke"); assert.equal(g.b, "Kentucky");
  assert.deepEqual(g.ids, ["150", "96"]);
  assert.equal(g.date, "2026-12-09");
  assert.equal(g.sc, "80-70");
  assert.deepEqual(g.tv, ["ESPN"]);
});

test("final, live, overtime and canceled games keep their state", () => {
  assert.equal(byId["9001"].done, true); assert.equal(byId["9001"].state, "post");
  assert.equal(byId["9002"].done, false); assert.equal(byId["9002"].state, "in");
  assert.equal(byId["9003"].done, true); assert.equal(byId["9003"].detail, "Final/OT"); assert.equal(byId["9003"].neutral, true);
  assert.equal(byId["9004"].done, false); assert.equal(byId["9004"].sname, "STATUS_CANCELED");
});

test("power games are flagged; a game with no D1 team is an exhibition", () => {
  assert.equal(byId["9001"].pw, true);
  assert.equal(byId["9001"].exh, false);
  assert.equal(byId["9005"].exh, true);
  assert.equal(byId["9005"].pw, false);
});

test("espnPlan tolerates empty or malformed payloads", () => {
  assert.equal(app.get("espnPlan")(null, "2026-12-09").length, 0);
  assert.equal(app.get("espnPlan")({ events: [{ id: "1", competitions: [{ competitors: [] }] }] }, "2026-12-09").length, 0);
});

test("espnPlayers reads a box score line and skips players who never got in", () => {
  const ps = JSON.parse(JSON.stringify(app.get("espnPlayers")(boxBlock)));
  assert.deepEqual(ps.map(p => p.name), ["Test Guard", "Bench Forward"]);
  assert.deepEqual(ps[0], { name: "Test Guard", min: 34, pts: 20, fgm: 7, fga: 15, tpm: 2, tpa: 5, ftm: 4, fta: 6, oreb: 3, dreb: 5, ast: 4, to: 3, blk: 1, stl: 2, pf: 2, eid: "1" });
});

test("espnPlayers derives defensive rebounds when ESPN sends only the total", () => {
  const [p] = app.get("espnPlayers")(boxBlockNoDreb);
  assert.equal(p.oreb, 2); assert.equal(p.dreb, 7); assert.equal(p.pts, 15);
  assert.equal(p.tpm, 1); assert.equal(p.tpa, 3);
});

test("a parsed ESPN line scores the same as the hand-built line", () => {
  const [p] = app.get("espnPlayers")(boxBlock);
  assert.equal(app.get("scoreLine")(p, "W").fp, 34);
});
