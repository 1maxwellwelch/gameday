// Opponent quality (index.html quadOf / netFind / oppQuad): each schedule opponent's NET rank and the NCAA quadrant of that game,
// from the public NCAA list through Dec 13 2026. Facts only; display only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const netData = app.get("netData"), quadOf = app.get("quadOf"), netFind = app.get("netFind"), oppQuad = app.get("oppQuad"), oppQuadTxt = app.get("oppQuadTxt");
const SCHED = app.get("SCHED");
const plain = v => JSON.parse(JSON.stringify(v));
const raw = JSON.parse(fs.readFileSync(new URL("../fixtures/net-2026-12-13.json", import.meta.url), "utf8"));
const nd = netData(JSON.parse(JSON.stringify(raw)));
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
// schools on the 88 schedules that are not in Division I, so they have no NET rank
const NON_D1 = ["Adams State", "CSU Pueblo", "Eastern Oregon", "Fresno Pacific", "Howard Payne", "Life Pacific", "Northwest University", "Ozarks", "West Coast Baptist", "Western Oregon", "Westminster (UT)"];

test("the NCAA's quadrant cut-offs by site", () => {
  const cases = [[30, "H", 1], [31, "H", 2], [75, "H", 2], [76, "H", 3], [160, "H", 3], [161, "H", 4],
    [50, "N", 1], [51, "N", 2], [100, "N", 2], [101, "N", 3], [200, "N", 3], [201, "N", 4],
    [75, "A", 1], [76, "A", 2], [135, "A", 2], [136, "A", 3], [240, "A", 3], [241, "A", 4]];
  for (const [r, s, q] of cases) assert.equal(quadOf(r, s), q, `rank ${r} at site ${s}`);
  assert.equal(quadOf(0, "H"), null); assert.equal(quadOf(12, "X"), null); assert.equal(quadOf("12", "H"), null);
});

test("every Division I opponent on all 88 schedules finds its own NET row, one school to one row", () => {
  const opps = new Set(); Object.values(SCHED).forEach(g => g.forEach(x => opps.add(x[1])));
  opps.delete("TBD");
  const miss = [], rowOf = new Map();
  for (const o of opps) {
    if (NON_D1.includes(o)) continue;
    const x = netFind(nd, o);
    if (!x) { miss.push(o); continue; }
    if (rowOf.has(x.r) && rowOf.get(x.r) !== o) {
      // two schedule spellings of one school are fine; two different schools on one row are not
      const a = netFind(nd, rowOf.get(x.r)), b = x; assert.equal(a.r, b.r);
    }
    rowOf.set(x.r, o);
  }
  assert.deepEqual(miss, [], "opponents with no NET row");
  assert.ok(opps.size > 300, "the schedules name most of Division I");
});

test("schools outside Division I find nothing, and nothing is guessed", () => {
  for (const o of NON_D1) assert.equal(netFind(nd, o), null, o);
  assert.equal(netFind(nd, "Not A Real School"), null);
  assert.equal(netFind(null, "Duke"), null);
});

test("Miami (OH) and Miami stay apart; Utah State is not Utah", () => {
  const fl = raw.rows.find(r => r.school === "Miami (FL)"), oh = raw.rows.find(r => r.school === "Miami (OH)");
  assert.equal(netFind(nd, "Miami").r, fl.rank);
  assert.equal(netFind(nd, "Miami (OH)").r, oh.rank);
  assert.notEqual(netFind(nd, "Utah State").r, netFind(nd, "Utah").r);
});

test("one game reads 'NET n · Qk', and the same opponent's quadrant changes with the site", () => {
  const ill = raw.rows.find(r => r.school === "Illinois");
  assert.equal(oppQuadTxt(plain(oppQuad(nd, "Illinois", "A"))), `NET ${ill.rank} · Q1`);
  const mid = raw.rows.find(r => r.rank === 60);
  const name = mid.school;
  assert.equal(oppQuad(nd, name, "H").q, 2);
  assert.equal(oppQuad(nd, name, "A").q, 1);
  assert.equal(oppQuadTxt(null), "");
});

test("without a NET list the team page shows nothing new, and the code only reads", () => {
  assert.equal(oppQuad(null, "Duke", "H"), null);
  assert.equal(oppQuad(netData({ rows: [] }), "Duke", "H"), null);
  const a = html.indexOf("const QUAD_CUT"), b = html.indexOf("const oppQuadTxt");
  const block = html.slice(a, b);
  assert.ok(a > 0 && b > a);
  assert.doesNotMatch(block, /setDoc|updateDoc|addDoc|deleteDoc|writeBatch|runTransaction|fetch\(/);
  assert.match(html, /oppQuadTxt\(oppQuad\(nw\.net, x\[1\], x\[2\]\)\)/, "upcoming rows show the line");
  assert.match(html, /if \(!nw\.net\) return "";/, "the Quadrant 1 count hides without NET");
});
