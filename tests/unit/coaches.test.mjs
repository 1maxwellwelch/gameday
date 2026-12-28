// Coaches Poll beside the AP poll (index.html coachesPoll): ESPN rankings feed shape, synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const coachesPoll = app.get("coachesPoll"), resolveTeam = app.get("resolveTeam");
const plain = v => JSON.parse(JSON.stringify(v));
const team = (loc, logo = "") => ({ id: loc.length, location: loc, displayName: loc + " Team", logos: logo ? [{ href: logo }] : [] });
const rk = (loc, current, previous, points, fv = 0) => ({ current, previous, points, firstPlaceVotes: fv, recordSummary: "9-1", team: team(loc) });
const feed = (coach, extra = {}) => ({ rankings: [
  { id: "1", name: "AP Top 25", shortName: "AP Poll", type: "ap", ranks: [rk("Kansas", 1, 1, 1500)] },
  { id: "2", name: "Coaches Poll", shortName: "Coaches Poll", type: "usa", occurrence: { displayValue: "Week 7" }, date: "2026-12-14T08:00Z", ranks: coach, ...extra }] });
const name = s => (resolveTeam(s) || { name: s }).name;

test("picks the Coaches Poll (type usa), not the AP poll, and keeps rank order", () => {
  const p = plain(coachesPoll(feed([rk("Duke", 2, 3, 700), rk("Kentucky", 1, 1, 800, 30)])));
  assert.equal(p.name, "Coaches Poll"); assert.equal(p.label, "Week 7"); assert.equal(p.date, "2026-12-14T08:00Z");
  assert.deepEqual(p.rows.map(x => [x.r, x.t]), [[1, name("Kentucky")], [2, name("Duke")]]);
  assert.equal(p.rows[0].fv, 30); assert.equal(p.rows[0].pts, 800); assert.equal(p.rows[0].rec, "9-1");
});

test("movement: up, down, same, new to the poll", () => {
  const p = plain(coachesPoll(feed([rk("Kentucky", 1, 2, 800), rk("Duke", 2, 1, 700), rk("Kansas", 3, 3, 600), rk("Purdue", 4, 0, 500), rk("Texas", 5, 31, 400)])));
  assert.deepEqual(p.rows.map(x => x.d), [1, -1, 0, null, 26]);
  assert.deepEqual(p.rows.map(x => x.nu), [false, false, false, true, true]);
});

test("preseason poll shows no movement", () => {
  const f = feed([rk("Duke", 1, 4, 800)]); f.rankings[1].occurrence.displayValue = "Preseason";
  const p = plain(coachesPoll(f));
  assert.equal(p.rows[0].d, null); assert.equal(p.rows[0].nu, false);
});

test("each team carries its AP rank, or none when it isn't in the AP poll", () => {
  const ap = [{ r: 4, t: name("Duke") }, { r: 1, t: name("Kentucky") }];
  const p = plain(coachesPoll(feed([rk("Kentucky", 1, 1, 800), rk("Duke", 2, 2, 700), rk("Kansas", 3, 3, 600)]), ap));
  assert.deepEqual(p.rows.map(x => x.ap), [1, 4, null]);
});

test("ESPN 'State' names resolve to the app's school names, and the ESPN logo is kept as a fallback", () => {
  const f = feed([{ ...rk("Iowa State", 1, 1, 800), team: team("Iowa State", "https://a.espncdn.com/x.png") }]);
  const p = plain(coachesPoll(f));
  assert.equal(p.rows[0].t, name("Iowa St.")); assert.equal(p.rows[0].lg, "https://a.espncdn.com/x.png");
});

test("others receiving votes and dropped out come through", () => {
  const p = plain(coachesPoll(feed([rk("Duke", 1, 1, 800)], { others: [rk("BYU", 0, 0, 40)], droppedOut: [rk("Utah", 0, 22, 0)] })));
  assert.deepEqual(p.others.map(x => [x.t, x.pts]), [[name("BYU"), 40]]);
  assert.deepEqual(p.drop.map(x => x.t), [name("Utah")]);
});

test("fails quietly: no feed, no Coaches Poll, or an empty one gives null", () => {
  assert.equal(coachesPoll(null), null);
  assert.equal(coachesPoll({}), null);
  assert.equal(coachesPoll({ rankings: [{ type: "ap", ranks: [rk("Duke", 1, 1, 9)] }] }), null);
  assert.equal(coachesPoll(feed([])), null);
});

test("the poll sheet only offers the switch once the Coaches Poll loads, and reads it in the browser", () => {
  const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
  const a = html.indexOf("function ApSheet("), b = html.indexOf("\nfunction ", a + 10), sheet = html.slice(a, b);
  assert.match(sheet, /espnJ\(EB2 \+ "rankings"\)/);
  assert.match(sheet, /\.\.\.\(co \? \[\["co", "Coaches Poll"\]\] : \[\]\)/, "the Coaches tab joins only once the poll loads");
  assert.match(sheet, /\$\{tabs\.length > 1 \? html`<div className="apl-tb"/, "no switch with only one poll");
  assert.doesNotMatch(sheet, /\.set\(|\.update\(|\.add\(/, "no database writes in the poll sheet");
});

test("phone layout: the switch uses full-strength text and the AP-rank line cuts off instead of wrapping", () => {
  const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
  const css = html.slice(html.indexOf('<style id="apl-v1">'), html.indexOf("</style>", html.indexOf('<style id="apl-v1">')));
  assert.match(css, /\.apl-tb button\{[^}]*color: var\(--ink\)/, "unselected switch text is ink, not muted");
  assert.match(css, /\.apl-tb button\[aria-pressed="true"\]\{[^}]*background: var\(--ink\); color: var\(--bg\)/);
  assert.match(css, /\.apl-nm small\{[^}]*white-space: nowrap;[^}]*overflow: hidden;[^}]*text-overflow: ellipsis/);
  const a = html.indexOf("function ApSheet("), sheet = html.slice(a, html.indexOf("\nfunction ", a + 10));
  assert.match(sheet, /aria-pressed=\$\{/, "each switch button reports its state");
});
