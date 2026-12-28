// Injury report: Covers' page text (scraper.js covInjParse) and matching its "C. Name" entries to players (index.html injIndex). Synthetic names.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
// injIndex lives in the UI half of index.html; load just its block into the same sandbox
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const a = html.indexOf("const INJ_ST = "), b = html.indexOf("/** the headline:", a);
if (a < 0 || b < 0) throw new Error("injIndex block moved; update this test");
const tc = html.match(/^const teamCanon = .*$/m); if (!tc) throw new Error("teamCanon moved; update this test");
app.run(tc[0] + "\n" + html.slice(a, b));
const covInjParse = app.get("covInjParse"), injIndex = app.get("injIndex");

const page = [
  "College Basketball Injuries", "Expand All", "AC", "\t",
  "Kansas", "Jayhawks", "\t(2)\t", "Player\tPOS\tStatus\t",
  "Q. Testerman Jr.\tG\tOut - Knee", "( Fri, Dec 4)\t", "",
  "R. Placeholder\tF\tQuestionable - Ankle", "( Mon, Dec 14)\t", "\t",
  "Butler", "Bulldogs", "\t(0)\t", "Player\tPOS\tStatus\t", "No injuries to report.", "\t",
  "BYU", "Cougars", "\t(1)\t", "Player\tPOS\tStatus\t",
  "Q. Testerman\tC\tDoubtful - Illness", "( Sun, Dec 20)\t",
].join("\n");

test("reads every injured player with school, position, status, injury and the update date", () => {
  const a = JSON.parse(JSON.stringify(covInjParse(page, new Date("2026-12-21T12:00:00"))));
  assert.deepEqual(a, [
    { n: "Q. Testerman Jr.", t: "Kansas", pos: "G", inj: "Knee", st: "Out", d: "2026-12-04" },
    { n: "R. Placeholder", t: "Kansas", pos: "F", inj: "Ankle", st: "Questionable", d: "2026-12-14" },
    { n: "Q. Testerman", t: "BYU", pos: "C", inj: "Illness", st: "Doubtful", d: "2026-12-20" },
  ]);
});

test("a December update read in January belongs to last year", () => {
  const a = covInjParse(page, new Date("2027-01-03T12:00:00"));
  assert.equal(a[0].d, "2026-12-04");
});

test("a page with no report gives nothing", () => {
  assert.equal(covInjParse("", new Date()), null);
  assert.deepEqual(JSON.parse(JSON.stringify(covInjParse("Access denied", new Date()))), []);
});

test("Covers' short names match the full name only at the same school, suffixes ignored", () => {
  const doc = { src: "Covers", p: covInjParse(page, new Date("2026-12-21T12:00:00")) };
  const injOf = injIndex(doc, []);
  const k = injOf("Quinn Testerman Jr.", "Kansas");
  assert.equal(k && k.s, "Out"); assert.equal(k && k.why, "Knee"); assert.equal(k && k.d, "2026-12-04"); assert.equal(k && k.src, "Covers");
  assert.equal((injOf("Quinn Testerman", "BYU") || {}).s, "Doubtful"); // same short name, other school
  assert.equal((injOf("Rory Placeholder", "Kansas") || {}).s, "Questionable");
  assert.equal(injOf("Rory Placeholder", "Butler"), null);
  assert.equal(injOf("Sam Placeholder", "Kansas"), null); // other first initial
});
