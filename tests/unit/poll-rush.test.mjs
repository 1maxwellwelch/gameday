// AP poll check cadence (claude/poll-rush): every minute only in the 12 hours after Monday 1 PM Eastern.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), rush = app.get("nwPollRush"), mon1 = app.get("nwMon1pmET");
const at = s => Date.parse(s);

test("Monday after 1 PM Eastern counts as rush; before it does not", () => {
  const t = mon1(new Date(at("2026-12-28T20:00:00Z")));
  assert.equal(new Date(t).toISOString(), "2026-12-28T18:00:00.000Z"); // 1 PM EST
  assert.equal(rush(at("2026-12-28T17:59:00Z"), new Date(at("2026-12-28T17:59:00Z"))), false);
  assert.equal(rush(at("2026-12-28T18:00:00Z"), new Date(at("2026-12-28T18:00:00Z"))), true);
  assert.equal(rush(at("2026-12-29T05:59:00Z"), new Date(at("2026-12-29T05:59:00Z"))), true);   // 12:59 AM ET Tuesday
});

test("a skipped week stops the every-minute check after 12 hours", () => {
  for (const s of ["2026-12-29T06:00:00Z", "2026-12-29T13:44:00Z", "2026-12-31T20:00:00Z", "2027-01-03T23:00:00Z"])
    assert.equal(rush(at(s), new Date(at(s))), false, s);
  // the next Monday starts a new window
  assert.equal(rush(at("2027-01-04T18:30:00Z"), new Date(at("2027-01-04T18:30:00Z"))), true);
});

test("the poll check uses the window, and the 1- and 20-minute gaps are unchanged", () => {
  const src = readFileSync(appPath("fantasy/scraper.js"), "utf8");
  assert.match(src, /const fresh = N\.pollHave >= mon\.getTime\(\) - 36 \* 3600e3, rush = nwPollRush\(now, dt\);/);
  assert.match(src, /\(rush \? 1 : 20\) \* 60e3/);
});
