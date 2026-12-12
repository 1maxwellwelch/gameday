// Christmas Week (Week 8, Dec 21-27): the boundaries, and the built-in schedule's shape that week.
// Schedule facts checked against official team schedules on Dec 12 (Gonzaga, Houston, Tennessee have no games that week).
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const S = app.get("mergeSettings")(null);
const weekRange = app.get("weekRange"), weekNo = app.get("weekNo"), SCHED = app.get("SCHED");
const inXmas = d => d >= "2026-12-21" && d <= "2026-12-27";

test("Week 8 is Christmas Week, Monday Dec 21 to Sunday Dec 27", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(weekRange(S, 8))), { start: "2026-12-21", end: "2026-12-27" });
  assert.equal(weekNo(S, "2026-12-20"), 7);
  assert.equal(weekNo(S, "2026-12-21"), 8);
  assert.equal(weekNo(S, "2026-12-25"), 8);
  assert.equal(weekNo(S, "2026-12-27"), 8);
  assert.equal(weekNo(S, "2026-12-28"), 9);
});

test("no team in the built-in schedule plays Dec 24-27, and none plays more than twice that week", () => {
  for (const [team, games] of Object.entries(SCHED)) {
    const wk = games.filter(g => inXmas(g[0]));
    assert.ok(wk.length <= 2, `${team} has ${wk.length} games`);
    wk.forEach(g => assert.ok(g[0] <= "2026-12-23", `${team} plays on ${g[0]}`));
  }
});

test("teams with no Christmas Week game have games on both sides of it", () => {
  for (const t of ["Gonzaga", "Houston", "Tennessee"]) {
    const g = SCHED[t].map(x => x[0]);
    assert.equal(g.filter(inXmas).length, 0, `${t} is off that week`);
    assert.ok(g.some(d => d >= "2026-12-14" && d < "2026-12-21"), `${t} plays the week before`);
    assert.ok(g.some(d => d > "2026-12-27" && d <= "2027-01-03"), `${t} plays the week after`);
  }
});
