// NET rankings and Quad 1-4 records (index.html netData / netLine / netTop): the public NCAA list through Dec 13 2026.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const netData = app.get("netData"), netLine = app.get("netLine"), netTop = app.get("netTop"), resolveTeam = app.get("resolveTeam");
const plain = v => JSON.parse(JSON.stringify(v));
const raw = JSON.parse(fs.readFileSync(new URL("../fixtures/net-2026-12-13.json", import.meta.url), "utf8"));
const fresh = () => JSON.parse(JSON.stringify(raw));
const name = s => (resolveTeam(s) || { name: s }).name;
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");

test("a complete list is read: every rank, the date, and rows keyed by the app's school names", () => {
  const nd = plain(netData(fresh()));
  assert.equal(nd.through, "2026-12-13");
  assert.equal(nd.rows.length, raw.rows.length);
  assert.deepEqual(nd.rows.slice(0, 3).map(x => x.r), [1, 2, 3]);
  const ill = nd.by[name("Illinois")];
  assert.ok(ill, "Illinois maps to the app's name");
  assert.equal(ill.r, 1); assert.equal(ill.rec, "10-1"); assert.deepEqual(ill.q, ["3-1", "0-0", "4-0", "3-0"]);
});

test("short names match: St. becomes State, and Utah St. is not Utah", () => {
  const nd = plain(netData(fresh()));
  const us = nd.rows.find(x => x.r === 4);
  assert.equal(us.t, name("Utah State"));
  assert.notEqual(us.t, name("Utah"));
});

test("Miami (OH) never takes Miami's row", () => {
  const nd = plain(netData(fresh()));
  const fl = raw.rows.find(r => /^Miami \(FL\)$/.test(r.school)), oh = raw.rows.find(r => /^Miami \(OH\)$/.test(r.school));
  assert.ok(fl && oh, "both Miamis are in the list");
  const hit = nd.by[name("Miami")];
  assert.ok(hit, "Miami (FL) maps to the app's Miami");
  assert.equal(hit.r, fl.rank);
  assert.notEqual(hit.r, oh.rank);
});

test("an incomplete list is ignored, so nothing shows", () => {
  const f = fresh(); f.rows = f.rows.slice(0, 200);
  assert.equal(netData(f), null);
  const g = fresh(); g.rows.splice(10, 1);
  assert.equal(netData(g), null, "a missing rank breaks the 1..N run");
  assert.equal(netData(null), null); assert.equal(netData({}), null); assert.equal(netData({ rows: "x" }), null);
});

test("a row whose quadrants or road/neutral/home don't add up to its record is dropped, which fails the list", () => {
  const f = fresh(); f.rows[5].q = ["9-0", "0-0", "0-0", "0-0"];
  assert.equal(netData(f), null);
  const g = fresh(); g.rows[5].home = "0-0";
  assert.equal(netData(g), null);
});

test("the facts line: rank, move since the last list, quadrant records", () => {
  assert.equal(netLine({ r: 9, pv: 21, q: ["3-0", "2-0", "1-0", "5-0"] }), "NET 9 (up 12) · Q1 3-0 · Q2 2-0 · Q3 1-0 · Q4 5-0");
  assert.equal(netLine({ r: 9, pv: 4, q: ["1-1", "0-0", "0-0", "8-0"] }), "NET 9 (down 5) · Q1 1-1 · Q2 0-0 · Q3 0-0 · Q4 8-0");
  assert.equal(netLine({ r: 9, pv: 9, q: ["0-0", "0-0", "0-0", "0-0"] }), "NET 9 · Q1 0-0 · Q2 0-0 · Q3 0-0 · Q4 0-0");
  assert.equal(netLine({ r: 9, pv: null, q: ["0-0", "0-0", "0-0", "0-0"] }), "NET 9 · Q1 0-0 · Q2 0-0 · Q3 0-0 · Q4 0-0");
  assert.equal(netLine(null), "");
});

test("the NET tab shows the top 25 in the poll sheet's shape, with AP ranks and real movement", () => {
  const nd = netData(fresh()), t = plain(netTop(nd, [{ r: 7, t: name("Illinois") }]));
  assert.equal(t.name, "NET"); assert.equal(t.label, "Through games Dec 13");
  assert.equal(t.rows.length, 25);
  assert.equal(t.rows[0].ap, 7); assert.equal(t.rows[1].ap, null);
  assert.deepEqual(t.others, []); assert.deepEqual(t.drop, []);
  const r = raw.rows[1]; assert.equal(t.rows[1].d, r.prev - r.rank);
  assert.ok(t.rows.every(x => x.nu === false && x.pts === null));
  assert.equal(netTop(null, []), null);
});

test("the sheet offers NET only when the list passed its checks, and the team card shows it only then", () => {
  assert.match(html, /\.\.\.\(nt \? \[\["net", "NET"\]\] : \[\]\)/);
  assert.match(html, /const net = useMemo\(\(\) => netData\(polls && polls\.net\), \[polls\]\);/);
  assert.match(html, /<\$\{ApSheet\} ap=\$\{NWS\.ap\} net=\$\{NWS\.net\}/);
  assert.match(html, /const myNet = nw\.net \? nw\.net\.by\[name\] \|\| null : null;/);
  assert.match(html, /\$\{net \? html`<p className="ts-net">\$\{netLine\(net\)\}/);
});

test("NET is display only: the helpers write nothing and the scraper is unchanged", () => {
  const i = html.indexOf("function netData("), j = html.indexOf("function netTop(");
  const block = html.slice(i, html.indexOf("\n}\n", j));
  assert.ok(i > 0 && j > i);
  assert.doesNotMatch(block, /\.(set|update|add|delete)\(/);
  assert.doesNotMatch(fs.readFileSync(appPath("fantasy/scraper.js"), "utf8"), /\bnet\s*:/);
});

test("NET text uses full-strength ink", () => {
  assert.match(html, /\.ts-net\{[^}]*color:var\(--ink\)/);
});

test("phones keep the NET record and Q1 line (other polls hide it), in full-strength ink", () => {
  assert.match(html, /className=\$\{"apb apl" \+ \(isNet \? " apl-net" : ""\)\}/);
  assert.match(html, /\.apl-net \.apl-nm small\{ color: var\(--ink\);/);
  assert.match(html, /@media \(max-width: 760px\)\{ \.apl-net \.apl-nm small\{ display: block;[^}]*\} \.apl-net \.apl-r\{ height: 46px !important; \} \}/);
  // the phone rule that hides the line for AP and Coaches comes first, so the NET rule (more specific) wins
  assert.ok(html.indexOf(".apl-nm small{ display: none; }") < html.indexOf(".apl-net .apl-nm small{ display: block;"));
});

test("every one of the app's 88 Power schools gets its own NET row, so every team card can show it", () => {
  const nd = plain(netData(fresh())), SCHED = plain(app.run("SCHED")), teams = Object.keys(SCHED);
  assert.equal(teams.length, 88);
  const missing = teams.filter(t => !nd.by[name(t)]);
  assert.deepEqual(missing, []);
  const ranks = teams.map(t => nd.by[name(t)].r);
  assert.equal(new Set(ranks).size, 88, "no two schools share a row");
});
