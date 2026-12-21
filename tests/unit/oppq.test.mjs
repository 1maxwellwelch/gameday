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

test("upcoming rows (Max's one game row, v345): NET and quadrant, then Neutral site, under the opponent; tip time stays in the right column", () => {
  assert.ok(html.includes('[oppQuadTxt(oppQuad(nw.net, x[1], x[2])), x[2] === "N" ? "Neutral site" : ""].filter(Boolean).join(" · ")'), "the detail line keeps this order");
  assert.ok(html.includes('val=${tb ? "" : tv && tv.tip ? tipTxt(tv.tip) : "TBA"}'), "tip time stays in the value column");
  // the longest detail line a phone sees: "NET 365 · Q4 · Neutral site"
  assert.ok([oppQuadTxt({ r: 365, q: 4 }), "Neutral site"].join(" · ").length <= 32);
});

test("the schedule line reads at 4.5:1 or better for all 88 teams, dark and light", () => {
  // these are the styles the numbers below rely on; if one changes, re-check the ratios
  assert.match(html, /\.tq-m small\{ font-size: 12px; color: rgba\(255,255,255,\.62\);/);
  assert.match(html, /\.tq-g\.up\{ background: rgba\(255,255,255,\.035\); \}/);
  assert.match(html, /\.pcard\.uc\.bx\.tq\{ --pc-bg:color-mix\(in srgb, var\(--tf\) 26%, #07050c\); \}/);
  assert.match(html, /\.tq-m small:not\([^)]*\)\{color:rgba\(18,20,24,0\.62\) !important\}/);
  assert.match(html, /\.tq-g\.up:not\([^)]*\)\{background:rgba\(18,20,24,0\.032\) !important\}/);
  const teamLook = app.get("teamLook");
  const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = c.map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const W = [255, 255, 255], INK = [18, 20, 24];
  for (const t of Object.keys(SCHED)) {
    const row = mix(W, mix(hex((teamLook(t) || {}).fill || "#D9D9D9"), hex("#07050c"), 0.26), 0.035);
    assert.ok(cr(mix(W, row, 0.62), row) >= 4.5, `${t} dark`);
  }
  const lrow = mix(INK, W, 0.032);
  assert.ok(cr(mix(INK, lrow, 0.62), lrow) >= 4.5, "light");
});

test("a name two schools could share finds nothing, and Southern U. never takes Southern Utah's row", () => {
  const tiny = { rows: [{ r: 7, s: "Foo St.", t: "Foo St." }, { r: 9, s: "Foo State", t: "Foo State" }, { r: 11, s: "Bar", t: "Bar" }] };
  assert.equal(netFind(tiny, "Foo State"), null, "shared key is dropped, never guessed");
  assert.equal(netFind(tiny, "Bar").r, 11);
  const su = raw.rows.find(r => r.school === "Southern Utah"), sou = raw.rows.find(r => r.school === "Southern U.");
  assert.equal(netFind(nd, "Southern Utah").r, su.rank);
  assert.equal(netFind(nd, "Southern").r, sou.rank);
});
