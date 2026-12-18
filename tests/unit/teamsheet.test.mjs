// Team sheet (index.html teamSheet / sheetGame): every finished game in Quadrant 1-4 by the opponent's NET rank and site,
// best wins and worst losses, shown only when it equals the NCAA's own quadrant records. NET list through Dec 13 2026. Facts only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const netData = app.get("netData"), netFind = app.get("netFind"), quadOf = app.get("quadOf"), teamSheet = app.get("teamSheet"), sheetGame = app.get("sheetGame");
const SCHED = app.get("SCHED");
const plain = v => JSON.parse(JSON.stringify(v));
const raw = JSON.parse(fs.readFileSync(new URL("../fixtures/net-2026-12-13.json", import.meta.url), "utf8"));
const nd = netData(plain(raw));
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const at = r => raw.rows.find(x => x.rank === r).school;
const g = (d, o, site, r, a, b) => ({ d, o, site, r, a, b });

// Illinois through Dec 13: Q1 3-1, Q2 0-0, Q3 4-0, Q4 3-0 on the NCAA list
const ill = [
  g("2026-11-10", "Duke", "H", "W", 80, 71), g("2026-11-20", "Arizona", "N", "W", 77, 75), g("2026-12-06", "Michigan", "A", "W", 70, 64),
  g("2026-11-21", "Houston", "N", "L", 66, 70),
  g("2026-11-04", "Purdue", "H", "W", 81, 60), g("2026-11-07", "Stanford", "H", "W", 79, 62), g("2026-11-14", "Dayton", "H", "W", 75, 58), g("2026-11-26", "Rice", "N", "W", 88, 61),
  g("2026-11-01", at(200), "H", "W", 90, 50), g("2026-11-28", at(250), "H", "W", 91, 55), g("2026-12-02", at(300), "H", "W", 99, 48),
  g("2026-11-30", "Ozarks", "H", "W", 101, 40),
];

test("the team sheet matches Illinois' NCAA quadrant records and lists best wins and worst losses", () => {
  const me = nd.by["Illinois"]; assert.deepEqual(plain(me.q), ["3-1", "0-0", "4-0", "3-0"]);
  const s = plain(teamSheet(nd, me, ill));
  assert.ok(s, "sheet shows");
  assert.deepEqual(s.best.map(x => [x.o, x.net]), [["Arizona", 8], ["Duke", 10], ["Michigan", 73]]);
  assert.deepEqual(s.worst.map(x => [x.o, x.net]), [["Houston", 3]]);
  assert.equal(s.other, 1, "the non-Division I game is set apart, not counted");
});

test("games after the list's date, games in progress and unknown results are left out", () => {
  const me = nd.by["Illinois"];
  const more = [...ill, g("2026-12-20", "Duke", "H", "L", 60, 70), { ...g("2026-12-13", "Kansas", "N", "LIVE", 30, 31) }, g("2026-12-10", "Iowa", "H", "", 0, 0)];
  assert.ok(teamSheet(nd, me, more));
  const noDate = netData({ ...plain(raw), through: "" });
  assert.equal(teamSheet(noDate, noDate.by["Illinois"], more), null, "without a list date every final counts, so the later loss breaks the match");
});

test("anything that doesn't add up to the NCAA's records shows nothing (fails closed)", () => {
  const me = nd.by["Illinois"];
  assert.equal(teamSheet(nd, me, [...ill, g("2026-12-09", "Kansas", "N", "L", 60, 70)]), null, "an extra Q1 loss");
  assert.equal(teamSheet(nd, me, ill.map(x => (x.o === "Duke" ? { ...x, site: "" } : x))), null, "a game with no site");
  assert.equal(teamSheet(nd, me, ill.map(x => (x.o === "Purdue" ? { ...x, o: "Purdue Tech U" } : x))), null, "an opponent we can't place");
  assert.equal(teamSheet(nd, me, ill.filter(x => x.o !== "Rice")), null, "a missing game");
  assert.equal(teamSheet(null, me, ill), null); assert.equal(teamSheet(nd, null, ill), null); assert.equal(teamSheet(nd, me, null), null);
});

test("ties: a road win ranks above a home win against the same NET rank", () => {
  const me = { q: ["2-0", "0-0", "0-0", "0-0"] };
  const s = teamSheet(nd, me, [g("2026-11-10", "Duke", "H", "W", 1, 0), g("2026-12-01", "Duke", "A", "W", 1, 0)]);
  assert.deepEqual(plain(s.best).map(x => x.site), ["A", "H"]);
});

test("one game reads as a plain fact", () => {
  assert.equal(sheetGame({ r: "W", site: "A", o: "Duke", net: 10, a: 78, b: 70 }), "W at Duke (NET 10) 78-70");
  assert.equal(sheetGame({ r: "L", site: "N", o: "Houston", net: 3, a: 66, b: 70 }), "L vs Houston (NET 3, neutral) 66-70");
  assert.equal(sheetGame({ r: "W", site: "H", o: "Rice", net: 124 }), "W vs Rice (NET 124)");
});

test("real schedules: a sheet shows exactly for the schools whose games fall in the same quadrants as the NCAA's", () => {
  let shown = 0, same = 0;
  for (const [t, games] of Object.entries(SCHED)) {
    const me = nd.by[t]; if (!me) continue;
    const want = me.q.map(s => s.split("-").map(Number)), byQ = [[], [], [], []], res = [];
    games.filter(x => x[0] <= "2026-12-13" && x[1] !== "TBD").forEach(x => { const o = netFind(nd, x[1]), q = o && quadOf(o.r, x[2]); (q ? byQ[q - 1] : res).push(x); });
    const fits = byQ.every((L, i) => L.length === want[i][0] + want[i][1]);
    byQ.forEach((L, i) => L.forEach((x, j) => res.push(g(x[0], x[1], x[2], j < want[i][0] ? "W" : "L", 70, 60))));
    const s = teamSheet(nd, me, res.map(x => (Array.isArray(x) ? g(x[0], x[1], x[2], "W", 70, 60) : x)));
    if (fits) same++;
    if (s) shown++;
    assert.equal(!!s, fits, t);
  }
  assert.ok(same >= 40, `schools whose schedule fits: ${same}`);
  assert.equal(shown, same);
});

test("display only, behind the NET line, in the readable ink color", () => {
  const a = html.indexOf("function teamSheet("), b = html.indexOf("const sheetGame");
  assert.ok(a > 0 && b > a);
  assert.doesNotMatch(html.slice(a, b), /\.set\(|\.add\(|setDoc|updateDoc|fbSet|fbWrite|writeBatch/);
  assert.match(html, /\$\{net && sheet && \(sheet\.best\.length \|\| sheet\.worst\.length\) \? html`<div className="ts-sheet">/);
  assert.match(html, /sheet=\$\{sheet\} \/>/);
  const css = /\.ts-sheet\{[^\n]*/.exec(html)[0];
  for (const m of css.matchAll(/color:([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
  const net = /\.ts-net\{[^}]*color:([^;}]+)/.exec(html); assert.equal(net[1].trim(), "var(--ink)");
  for (const m of html.matchAll(/\.ts-sh-g[^{]*\{([^}]*)\}/g)) for (const c of m[1].matchAll(/(?:^|[;\s])color:([^;}]+)/g)) assert.equal(c[1].trim(), "var(--ink)");
});

test("phones: one game per line, the label stacks above the games", () => {
  assert.match(html, /className="ts-sh-g"><b>\$\{k\}<\/b><ul>\$\{L\.map\(x => html`<li key=\$\{x\.d \+ x\.o\}>\$\{sheetGame\(x\)\}<\/li>`\)\}<\/ul>/);
  assert.doesNotMatch(html, /sheet\.(best|worst)\.map\(sheetGame\)\.join/);
  const phone = /@media \(max-width:640px\)\{ \.ts-sh-g\{ grid-template-columns:minmax\(0,1fr\); \}/.exec(html);
  assert.ok(phone, "phone rule stacks the label above the games");
  assert.match(html, /\.ts-sh-g li\{[^}]*overflow-wrap:anywhere/);
});
