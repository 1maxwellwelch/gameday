// Week boundaries, named weeks, the P12 boundary, draft order, places and protect streaks.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const S = app.get("mergeSettings")(null);
const weekRange = app.get("weekRange"), weekNo = app.get("weekNo");
const plain = o => JSON.parse(JSON.stringify(o));

test("weeks run Monday to Sunday; Week 1 opens on the open date", () => {
  assert.deepEqual(plain(weekRange(S, 1)), { start: "2026-11-01", end: "2026-11-08" });
  assert.deepEqual(plain(weekRange(S, 2)), { start: "2026-11-09", end: "2026-11-15" });
  assert.deepEqual(plain(weekRange(S, 6)), { start: "2026-12-07", end: "2026-12-13" });
  assert.deepEqual(plain(weekRange(S, 20)), { start: "2027-03-15", end: "2027-03-21" });
  for (let w = 2; w <= 20; w++) {
    const r = weekRange(S, w);
    assert.equal(new Date(r.start + "T12:00:00Z").getUTCDay(), 1, `week ${w} starts on a Monday`);
    assert.equal(new Date(r.end + "T12:00:00Z").getUTCDay(), 0, `week ${w} ends on a Sunday`);
  }
});

test("weekNo puts each date in exactly one week, Sunday night belongs to the old week", () => {
  assert.equal(weekNo(S, "2026-11-01"), 1);
  assert.equal(weekNo(S, "2026-12-13"), 6);
  assert.equal(weekNo(S, "2026-12-14"), 7);
  assert.equal(weekNo(S, "2026-10-31"), 0);
});

test("Feast Week and Christmas Week go by their names", () => {
  app.run("CURW = { s: mergeSettings(null) }");
  const wkName = app.get("wkName");
  assert.equal(wkName(4), "Feast Week");
  assert.equal(wkName(8), "Christmas Week");
  assert.equal(wkName(7), "Week 7");
  assert.equal(wkName(9), "Week 9");
  app.run("CURW = null");
  assert.equal(wkName(4), "Week 4", "falls back to a number before settings load");
});

test("weekRange at the P12 cutoff: Week 10 is the first week starting on or after 2027-01-01", () => {
  // The app blocks P12 players when weekRange(settings, week).start >= "2027-01-01".
  const blocked = w => weekRange(S, w).start >= "2027-01-01";
  assert.equal(blocked(9), false, "Week 9 (Dec 28 - Jan 3) still allows P12");
  assert.equal(blocked(10), true, "Week 10 (Jan 4 - 10) is the first without P12");
});

test("snake draft order rotates the first pick each week", () => {
  const order = w => [...app.get("draftOrder")(S, w)].map(m => m.id);
  const ids = order(1);
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(order(2), [ids[1], ids[2], ids[0]]);
  assert.deepEqual(order(4), ids);
});

test("places: highest score is 1st and ties share a place", () => {
  const places = scores => plain(app.get("places")(S, scores));
  assert.deepEqual(places({ mw: 300, sv: 250, pw: 100 }), { mw: 1, sv: 2, pw: 3 });
  assert.deepEqual(places({ mw: 200, sv: 200, pw: 100 }), { mw: 1, sv: 1, pw: 3 });
  assert.deepEqual(places({ mw: 0, sv: 0, pw: 0 }), { mw: null, sv: null, pw: null });
});

test("protStreak counts consecutive prior weeks a player was protected", () => {
  const wk = prot => ({ rosters: { mw: [{ name: "Test Guard", prot }], sv: [], pw: [] } });
  const history = { weeks: { 3: wk(true), 4: wk(false), 5: wk(true), 6: wk(true) } };
  const protStreak = app.get("protStreak");
  assert.equal(protStreak(history, "mw", "Test Guard", 7), 2);
  assert.equal(protStreak(history, "mw", "Test Guard", 6), 1);
  assert.equal(protStreak(history, "mw", "Test Guard", 5), 0);
  assert.equal(protStreak(history, "sv", "Test Guard", 7), 0);
});

test("mergeSettings keeps live values and fills gaps from the defaults", () => {
  const m = app.get("mergeSettings")({ weeks: 18, scoring: { ast: 1.5 } });
  assert.equal(m.weeks, 18);
  assert.equal(m.scoring.ast, 1.5);
  assert.equal(m.scoring.pts, 1);
  assert.equal(m.rosterSize, 8);
  assert.equal(m.managers.length, 3);
});
