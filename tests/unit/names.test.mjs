// Name and team matching: the keys every box score, roster and news match goes through.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const normName = app.get("normName"), teamKey = app.get("teamKey"), gameKey = app.get("gameKey");

test("normName drops accents, punctuation, case and generational suffixes", () => {
  assert.equal(normName("José Núñez Jr."), "jose nunez");
  assert.equal(normName("  D'Andre   O'Neal III "), "dandre oneal");
  assert.equal(normName("Test Player II"), "test player");
  assert.equal(normName(null), "");
});

test("teamKey treats State/St. and Saint/St. alike", () => {
  assert.equal(teamKey("Michigan State"), teamKey("Michigan St."));
  assert.equal(teamKey("Saint Mary's"), teamKey("St. Mary's"));
  assert.equal(teamKey("Texas A&M"), "texasam");
});

test("gameKey is the same whichever side is listed first", () => {
  const g1 = { date: "2026-12-09", teams: [{ team: "Duke", total: 80 }, { team: "Kentucky", total: 70 }] };
  const g2 = { date: "2026-12-09", teams: [{ team: "Kentucky", total: 70 }, { team: "Duke", total: 80 }] };
  assert.equal(gameKey(g1), gameKey(g2));
  assert.notEqual(gameKey(g1), gameKey({ ...g1, date: "2026-12-10" }));
});

test("resolveTeam and sameTeam match common spellings", () => {
  const sameTeam = app.get("sameTeam"), resolveTeam = app.get("resolveTeam");
  assert.ok(resolveTeam("Duke"), "Duke resolves");
  assert.ok(sameTeam("Michigan State", "Michigan St."));
  assert.ok(!sameTeam("Michigan", "Michigan St."));
});

test("ESPN location names map to the app's school names", () => {
  const espnKp = app.get("espnKp");
  assert.equal(espnKp({ location: "UConn" }), "Connecticut");
  assert.equal(espnKp({ location: "Miami" }), "Miami FL");
  assert.equal(espnKp({ location: "Iowa State" }), "Iowa St.");
  assert.equal(espnKp({ location: "Duke" }), "Duke");
});
