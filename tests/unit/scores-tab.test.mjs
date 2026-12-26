// Scores section on the Stats tab (renamed from scoreboard.test.mjs, which Max uses for the Home scoreboard).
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

test("Scores text reaches 4.5:1 in every skin and special week, light and dark (Max, Dec 12)", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
  const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
  const val = (b, v) => { const m = b.match(new RegExp(`(?:^|[;{\\s])${v}:\\s*(#[0-9a-fA-F]{3,6})\\b`)); return m && m[1]; };
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " "), body: m[2] }));
  const mixRule = rules.find(r => r.body.includes("--sb-mu: color-mix")), liveRule = rules.find(r => r.body.includes("--sb-live: #FFB4AE"));
  assert.ok(mixRule && liveRule, "the Scores color rules are present");
  const pct = Number(mixRule.body.match(/var\(--muted\) (\d+)%/)[1]) / 100;
  const inSel = (rule, sel) => { const k = sel.replace(/:not\(\[data-skin\]\)/, "").replace(/^html/, ""); return rule.sel.includes("html" + k); };
  const DEF = { bg: "#FAFAFB", sf2: "#F6F7F9", muted: "#6A6A6A", ink: "#121212" };
  const scopes = rules.filter(r => /^html(\.sw-\w+|\[data-(skin|event|theme)="[\w-]+"\])(:not\(\[data-skin\]\))?$/.test(r.sel) && (val(r.body, "--bg") || val(r.body, "--muted")) && !r.sel.includes("kenpom"))
    .map(r => ({ sel: r.sel, bg: val(r.body, "--bg") || DEF.bg, sf2: val(r.body, "--sf2") || DEF.sf2, muted: val(r.body, "--muted") || DEF.muted, ink: val(r.body, "--ink") || DEF.ink }));
  // the darker grays waiting in the Christmas (PR 59) and skins (PR 61) fixes
  scopes.push({ sel: "html.sw-xmas:not([data-skin])", bg: "#F7FAF7", sf2: "#F2F7F3", muted: "#63756B", ink: "#14261C" }, { sel: 'html[data-skin="wii"]', bg: "#F4F5F6", sf2: "#F3F5F6", muted: "#6C7177", ink: "#4A4F54" });
  assert.ok(scopes.length >= 14);
  const bad = [];
  for (const s of scopes) {
    const mu = inSel(mixRule, s.sel) ? mix(hex(s.muted), hex(s.ink), pct) : hex(s.muted), live = hex(inSel(liveRule, s.sel) ? "#FFB4AE" : "#C81E1E");
    for (const b of [s.bg, s.sf2]) { if (ratio(mu, hex(b)) < 4.5) bad.push(`${s.sel} gray`); if (ratio(live, hex(b)) < 4.5) bad.push(`${s.sel} live`); }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test("Top 25 matchups ahead (Dec 26): both teams ranked, not final, one row per game, soonest first", async () => {
  const { loadApp } = await import("../helpers/load.mjs");
  const ahead = loadApp().get("sbRankedAhead");
  const G = (id, at, ar, hr, state = "pre") => ({ id, at, state, away: { name: "A" + id, rank: ar }, home: { name: "H" + id, rank: hr } });
  const out = JSON.parse(JSON.stringify(ahead([[G("1", "2026-12-28T02:00Z", 4, 9), G("2", "2026-12-27T19:00Z", 3, 0), G("3", "2026-12-27T17:00Z", 12, 1, "final")], [G("4", "2026-12-27T21:00Z", 20, 25, "live"), G("1", "2026-12-28T02:00Z", 4, 9)], []])));
  assert.deepEqual(out.map(g => g.id), ["4", "1"]);
  assert.deepEqual(JSON.parse(JSON.stringify(ahead(null))), []);
});

test("Top 25 matchups strip sits above the filters and uses only ink and the Scores gray", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /<\$\{SbAhead\} rosters=\$\{rosters\} \/>\n    <div className="pl-seg sm sb-f">/);
  const block = src.slice(src.indexOf("/* Dec 26 Top 25 matchups ahead"), src.indexOf(":is(html.sw-xmas, html.sw-post, html.sw-feast):not([data-skin]) .sb,"));
  assert.doesNotMatch(block, /var\(--muted\)/); assert.match(block, /color: var\(--sb-mu\)/); assert.match(block, /\.sb-ahr\{[^}]*min-height: 40px/);
});

test("Top 25 strip on phones (Dec 26 design): one column under 640px so day, teams and TV stack instead of squeezing", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /@media \(max-width: 640px\)\{ \.sb-ahr\{ grid-template-columns: 1fr; gap: 2px; \} \}/);
  assert.match(src, /\.sb-aht\{ min-width: 0; \}/);
});
