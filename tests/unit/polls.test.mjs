// AP poll from AP's own page (scraper.js nwApHub) and the Monday 1 PM Eastern rush window. Synthetic poll text.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const nwApHub = app.get("nwApHub"), nwMon1pmET = app.get("nwMon1pmET");
const T = ["Duke", "Kentucky", "Kansas", "Houston", "Gonzaga", "Arizona", "Purdue", "Baylor", "Texas", "UCLA", "Florida", "Auburn", "Tennessee", "Iowa St.", "Michigan", "Indiana", "Oregon", "Creighton", "Marquette", "Wisconsin", "Illinois", "Alabama", "Virginia", "Clemson", "Louisville", "BYU"];
const page = (order, others = "BYU 40, Utah 3") => ["AP TOP 25 COLLEGE BASKETBALL POLL", "Week 6 (Current)", "#", "TEAM", "THIS WEEK",
  ...order.flatMap((n, i) => [String(i + 1), i % 3 ? String(i % 4 + 1) : "-", `${n} 9-1`, "vs. Somebody", "12/20 7:00 PM EST"]),
  "OTHERS RECEIVING VOTES:", others, "TOP STORIES"].join("\n");
const prevRanks = T.slice(0, 25).map((t, i) => ({ r: i + 1, pv: 0, pts: 1000 - i, fv: 0, t: app.get("nwTeam")(t), tid: String(100 + i), rec: "8-1" }));
const pAp = { type: "ap", name: "AP Poll", label: "Week 6", date: "2026-12-07T08:00Z", ranks: prevRanks, others: [], drop: [] };

test("reads a new AP poll: 25 ranks, records, last week's ranks, ids, next week number, drops", () => {
  const order = [T[1], T[0], ...T.slice(2, 24), T[25]]; // Kentucky up to 1, BYU in, Louisville out
  const p = JSON.parse(JSON.stringify(nwApHub(page(order), pAp)));
  assert.equal(p.ranks.length, 25);
  assert.equal(p.src, "ap"); assert.equal(p.label, "Week 7");
  assert.equal(p.ranks[0].t, app.get("nwTeam")("Kentucky")); assert.equal(p.ranks[0].pv, 2); assert.equal(p.ranks[0].tid, "101"); assert.equal(p.ranks[0].rec, "9-1");
  assert.equal(p.ranks[24].pv, 0);
  assert.deepEqual(p.drop.map(x => x.t), [app.get("nwTeam")("Louisville")]);
  assert.deepEqual(p.others.map(x => [x.t, x.pts]), [[app.get("nwTeam")("BYU"), 40], [app.get("nwTeam")("Utah"), 3]]);
});

test("AP's page still showing last week's poll is not a new poll", () => {
  assert.equal(nwApHub(page(T.slice(0, 25)), pAp), null);
});

test("a page without a full top 25 gives nothing", () => {
  assert.equal(nwApHub(page(T.slice(0, 10)), pAp), null);
  assert.equal(nwApHub("", pAp), null);
});

test("Monday 1 PM Eastern: 18:00 UTC in December, 17:00 UTC under daylight time", () => {
  assert.equal(new Date(nwMon1pmET(new Date(2026, 11, 16, 9))).toISOString(), "2026-12-14T18:00:00.000Z");
  assert.equal(new Date(nwMon1pmET(new Date(2027, 2, 17, 9))).toISOString(), "2027-03-15T17:00:00.000Z");
});
