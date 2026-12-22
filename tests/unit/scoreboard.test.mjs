// Scoreboard (P2.1): sbParse / sbFilter on synthetic ESPN-shaped scoreboard data (invented games).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), sbParse = app.get("sbParse"), sbFilter = app.get("sbFilter");
const J = x => JSON.parse(JSON.stringify(x));
const team = (loc, rank, score, win, ha) => ({ homeAway: ha, team: { location: loc, shortDisplayName: loc }, curatedRank: { current: rank }, score, winner: win });
const ev = (id, date, state, detail, away, home, extra = {}) => ({ id, date, competitions: [{ status: { type: { state, shortDetail: detail } }, competitors: [away, home], broadcasts: extra.tv ? [{ names: extra.tv }] : [], neutralSite: !!extra.n, odds: [{ details: "DUKE -7.5", overUnder: 150 }] }] });
const feed = { events: [
  ev("1", "2026-12-22T19:00Z", "post", "Final", team("Kansas", 6, "70", false, "away"), team("Duke", 3, "75", true, "home"), { tv: ["ESPN"] }),
  ev("2", "2026-12-23T02:00Z", "pre", "12/22 - 7:00 PM EST", team("Gonzaga", 99, "0", false, "away"), team("Arizona", 12, "0", false, "home"), { tv: ["FS1", "Fox Sports App"], n: true }),
  ev("3", "2026-12-22T23:30Z", "in", "2nd - 12:34", team("Bryant", 99, "41", false, "away"), team("Rhode Island", 99, "38", false, "home")),
  ev("4", "2026-12-23T00:00Z", "pre", "TBD", team("Purdue", 9, "", false, "away"), team("Texas", 99, "", false, "home")),
  { id: "5", competitions: [{ competitors: [team("Solo", 0, "1", true, "home")] }] },
] };
const power = n => ["Kansas", "Duke", "Arizona", "Purdue", "Texas"].includes(n);
const ros = [{ m: { id: "mw" }, name: "Player A", team: "Duke" }, { m: { id: "sv" }, name: "Player B", team: "Arizona" }];

test("order: live first, then upcoming by tip, then finals; bad events dropped", () => {
  const g = J(sbParse(feed, ros, power));
  assert.deepEqual(g.map(x => x.id), ["3", "4", "2", "1"]);
  assert.deepEqual(g.map(x => x.state), ["live", "pre", "pre", "final"]);
});

test("facts per game: ranks 1-25 only, scores only when played, winner, TV, neutral site; no betting lines", () => {
  const g = Object.fromEntries(J(sbParse(feed, ros, power)).map(x => [x.id, x]));
  assert.equal(g["1"].home.rank, 3); assert.equal(g["2"].away.rank, 0);
  assert.equal(g["1"].home.score, 75); assert.equal(g["1"].home.win, true); assert.equal(g["1"].away.win, false);
  assert.equal(g["4"].away.score, null);
  assert.deepEqual(g["2"].tv, ["FS1", "Fox Sports App"]); assert.equal(g["2"].neutral, true);
  assert.equal(g["3"].detail, "2nd - 12:34");
  assert.doesNotMatch(JSON.stringify(g), /DUKE -7\.5|overUnder|odds/);
});

test("our rostered players are attached to their schools' games", () => {
  const g = Object.fromEntries(J(sbParse(feed, ros, power)).map(x => [x.id, x]));
  assert.deepEqual(g["1"].ours.map(p => p.name), ["Player A"]);
  assert.deepEqual(g["2"].ours.map(p => p.name), ["Player B"]);
  assert.equal(g["3"].ours.length, 0);
});

test("filters: ours, Top 25, Power, all", () => {
  const g = sbParse(feed, ros, power);
  assert.deepEqual(J(sbFilter(g, "ours")).map(x => x.id).sort(), ["1", "2"]);
  assert.deepEqual(J(sbFilter(g, "top25")).map(x => x.id).sort(), ["1", "2", "4"]);
  assert.deepEqual(J(sbFilter(g, "power")).map(x => x.id).sort(), ["1", "2", "4"]);
  assert.equal(sbFilter(g, "all").length, 4);
  assert.equal(sbParse(null).length, 0);
});

test("the Stats tab shows Scores first; rows open the Game sheet; it refreshes only while a game is live", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.ok(src.includes('return html`<div className="pl">\n    <${Scoreboard} S=${S} />'));
  const at = src.indexOf("function Scoreboard("), c = src.slice(at, src.indexOf("\n}\n", at));
  assert.match(c, /gsOpen\(\{ id: g\.id \}\)/);
  assert.match(c, /=== "in"\)\) t = setTimeout\(run, 30000\)/);
  assert.doesNotMatch(c, /odds|spread|overUnder|predict/i);
});
