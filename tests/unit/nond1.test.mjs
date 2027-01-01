// Games against non-D1 schools always count (Max), including ones ESPN moves to another day.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const espn = app.get("espnPlan");
const game = { events: [{ id: "401929294", date: "2027-01-01T21:00Z", competitions: [{ status: { type: { name: "STATUS_FINAL", state: "post", completed: true } },
  competitors: [{ homeAway: "home", score: "100", team: { id: "328", location: "Utah State", conferenceId: "21" } }, { homeAway: "away", score: "60", team: { id: "224", location: "Westminster (UT)" } }] }] }] };

test("a power team's game against a non-D1 school is kept, not skipped as an exhibition", () => {
  const [e] = espn(game, "2027-01-01");
  assert.equal(e.nd, true); assert.equal(e.exh, false); assert.equal(e.pw, true);
});

test("when ESPN moves a game, the old day is dropped and everything else stays", () => {
  const g = (date, a, b) => ({ date, a, b });
  const list = { old: g("2026-12-31", "Utah St.", "Westminster (UT)"), other: g("2026-12-31", "Duke", "Army"), rematch: g("2027-01-09", "Westminster (UT)", "Utah St."), same: g("2027-01-01", "Utah St.", "Westminster (UT)") };
  app.get("dropMoved")(list, "2027-01-01", "Westminster (UT)", "Utah St.");
  assert.deepEqual(Object.keys(list).sort(), ["other", "rematch", "same"]);
});
