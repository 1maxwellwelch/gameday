// Pac-12 rule (Max, Dec 11): from Jan 1 2027, P12 players can't be drafted or protected. The app applies it by each week's
// start date, so the boundary is between Week 9 (starts Mon Dec 28, P12 still allowed) and Week 10 (starts Mon Jan 4, no P12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), weekRange = app.get("weekRange");
const settings = { startDate: "2026-11-02", weeks: 20 };
const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");

test("Week 9 runs Dec 28 to Jan 3 and still allows P12; Week 10 starts Jan 4, the first week without P12", () => {
  const w9 = JSON.parse(JSON.stringify(weekRange(settings, 9))), w10 = JSON.parse(JSON.stringify(weekRange(settings, 10)));
  assert.equal(w9.start, "2026-12-28"); assert.equal(w9.end, "2027-01-03");
  assert.equal(w10.start, "2027-01-04");
  assert.equal(w9.start >= "2027-01-01", false);
  assert.equal(w10.start >= "2027-01-01", true);
});

test("every draft, protect and pool check uses the same week-start rule", () => {
  const uses = src.match(/\.start >= "2027-01-01"/g) || [];
  assert.ok(uses.length >= 6, `found ${uses.length}`);
  assert.doesNotMatch(src, /\.end >= "2027-01-01"/, "no check uses the week's end date instead");
  assert.match(src, /No P12 players after Jan 1/);
});
