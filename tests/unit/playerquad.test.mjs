// Player card: FPTS per game by opponent quadrant (index.html playerQuads / pqLine). Real NET list (fixture), synthetic games.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), netData = app.get("netData"), playerQuads = app.get("playerQuads"), pqLine = app.get("pqLine");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const raw = JSON.parse(fs.readFileSync(appPath("tests/fixtures/net-2026-12-13.json"), "utf8"));
const nd = netData(raw);
const at = r => raw.rows.find(x => x.rank === r).school;
const site = { "2026-11-01": "H", "2026-11-05": "A", "2026-11-09": "N", "2026-11-12": "H", "2026-11-15": "H", "2026-11-20": "H" };
const siteOf = d => site[d] || "";
const games = [
  { date: "2026-11-01", opp: at(10), result: "W", fp: 30 },   // home vs 10 = Q1
  { date: "2026-11-05", opp: at(70), result: "L", fp: 20 },   // away at 70 = Q1
  { date: "2026-11-09", opp: at(90), result: "W", fp: 25 },   // neutral vs 90 = Q2
  { date: "2026-11-12", opp: at(300), result: "W", fp: 41 },  // home vs 300 = Q4
  { date: "2026-11-15", opp: "Westminster (UT)", result: "W", fp: 50 }, // not Division I
  { date: "2026-11-25", opp: at(5), result: "W", fp: 12 },    // no site on the schedule
  { date: "2026-11-20", opp: at(40), result: "", fp: 9, live: true },  // live
];

test("games group by the opponent's NCAA quadrant for that site; FPTS per game in each", () => {
  const pq = playerQuads(nd, games, siteOf);
  assert.equal(pq.n, 4); assert.equal(pq.other, 2);
  assert.equal(JSON.stringify(pq.rows.map(r => [r.q, r.g, r.avg])), JSON.stringify([[1, 2, 25], [2, 1, 25], [3, 0, null], [4, 1, 41]]));
  assert.equal(pqLine(pq), "Q1 25 (2 G) · Q2 25 (1 G) · Q3 – · Q4 41 (1 G)");
});

test("fails closed: no NET list, no games, or nothing placeable gives nothing", () => {
  assert.equal(playerQuads(null, games, siteOf), null);
  assert.equal(playerQuads(nd, [], siteOf), null);
  assert.equal(playerQuads(nd, games, () => ""), null);
  assert.equal(playerQuads(nd, games, null), null);
});

test("site decides the quadrant: rank 70 is Quadrant 1 away but Quadrant 2 at home", () => {
  const g = [{ date: "d", opp: at(70), result: "W", fp: 10 }];
  assert.equal(playerQuads(nd, g, () => "A").rows[0].g, 1);
  assert.equal(playerQuads(nd, g, () => "H").rows[1].g, 1);
});

test("display only, in the Form tab, every text color the card's ink", () => {
  const a = html.indexOf("function playerQuads("), b = html.indexOf("const pqLine");
  assert.ok(a > 0 && b > a);
  assert.doesNotMatch(html.slice(a, b), /\.set\(|\.add\(|setDoc|updateDoc|fbSet|fbWrite|writeBatch/);
  assert.match(html, /\$\{pq \? html`<p className="pc-quad" aria-label=\$\{"FPTS per game by opponent quadrant: " \+ pqLine\(pq\)\}><b>FPTS per game by opponent quadrant<\/b>/);
  assert.ok(html.indexOf("const pq = useMemo") > html.indexOf("const NWS = useNewsDocs(S), apR"), "reads NET after the news hook");
  const css = [...html.matchAll(/^\.pc-quad[^\n]*$/gm)].map(m => m[0]).join("\n");
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
  assert.doesNotMatch(html.slice(a, b), /project|likely|expect|chance/i);
});

test("phones: four even cells, one per quadrant, so a figure never splits across lines", () => {
  assert.match(html, /<span className="pc-qg">\$\{pq\.rows\.map\(r => html`<span key=\$\{r\.q\}><i>Q\$\{r\.q\}<\/i><strong>/);
  assert.match(html, /\.pc-qg\{ display:grid !important; grid-template-columns:repeat\(4,minmax\(0,1fr\)\);/);
  const css = [...html.matchAll(/^\.pc-qg[^\n]*$/gm)].map(m => m[0]).join("\n");
  for (const m of css.matchAll(/(?:^|[\s;{])color:\s*([^;}]+)/g)) assert.equal(m[1].trim(), "var(--ink)");
});
