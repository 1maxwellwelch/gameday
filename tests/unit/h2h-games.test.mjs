// Head-to-head games (Dec 27): this week's games where two managers' players are on opposite sides.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), h2h = app.get("h2hGames");
const J = x => JSON.parse(JSON.stringify(x));
const S = { Duke: [["2026-12-29", "North Carolina", "H"], ["2027-01-02", "Kansas", "N"]], "North Carolina": [["2026-12-29", "Duke", "A"]], Kansas: [["2027-01-02", "Duke", "N"], ["2027-01-03", "Iowa", "A"]], Iowa: [["2027-01-03", "Kansas", "H"]] };
const sched = t => S[t] || [], wk = { start: "2026-12-28", end: "2027-01-03" };

test("one row per game where two managers' players meet, in date order, with home or neutral", () => {
  const r = J(h2h({ mw: [{ name: "Cooper Foster", team: "Duke" }], sv: [{ name: "Ian Lee", team: "North Carolina" }, { name: "Ray Moss", team: "Kansas" }], pw: [{ name: "Tim Diaz", team: "Iowa" }] }, sched, wk));
  assert.deepEqual(r.map(x => [x.date, x.a, x.b, x.home, x.neutral]), [["2026-12-29", "Duke", "North Carolina", "Duke", false], ["2027-01-02", "Duke", "Kansas", null, true], ["2027-01-03", "Iowa", "Kansas", "Iowa", false]]);
  assert.deepEqual(r[0].sides.Duke.map(o => o.mid), ["mw"]); assert.deepEqual(r[0].sides["North Carolina"].map(o => o.mid), ["sv"]);
});

test("not listed: one manager on both sides, no rostered opponent, outside the week, empty slots", () => {
  assert.deepEqual(J(h2h({ mw: [{ name: "A B", team: "Duke" }, { name: "C D", team: "North Carolina" }], sv: [{ name: "E F", team: "Iowa" }, { name: "", team: "Kansas" }] }, sched, wk)), []);
  assert.deepEqual(J(h2h({ mw: [{ name: "A B", team: "Duke" }], sv: [{ name: "C D", team: "Kansas" }] }, sched, { start: "2026-12-28", end: "2027-01-01" })), []);
  assert.deepEqual(J(h2h(null, sched, wk)), []);
});

test("schedule names that differ from roster names still make one row (canon + same)", () => {
  const S2 = { Duke: [["2026-12-29", "UNC", "H"]], "North Carolina": [["2026-12-29", "Duke", "A"]] };
  const canon = t => (t === "UNC" ? "North Carolina" : t), same = (a, b) => canon(a) === canon(b);
  const r = J(h2h({ mw: [{ name: "A B", team: "Duke" }], sv: [{ name: "C D", team: "North Carolina" }] }, t => S2[t] || [], wk, same, canon));
  assert.equal(r.length, 1); assert.deepEqual([r[0].a, r[0].b], ["Duke", "North Carolina"]);
});

test("mounted in This week; gray text reaches 4.5:1 in every skin; stacks on phones", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
  assert.match(src, /<\$\{H2hGames\} S=\$\{S\} \/>\n  <\/section>`;\n\}\n/);
  const block = css.slice(css.indexOf("/* Dec 27 head-to-head games"), css.indexOf("@media (max-width: 640px){ .h2h-r{") + 80);
  assert.doesNotMatch(block, /color: var\(--muted\)/); assert.match(block, /@media \(max-width: 640px\)\{ \.h2h-r\{ grid-template-columns: 1fr;/);
  const pct = Number(block.match(/var\(--muted\) (\d+)%, var\(--ink\)/)[1]) / 100;
  const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
  const val = (b, v) => { const m = b.match(new RegExp(`(?:^|[;{\\s])${v}:\\s*(#[0-9a-fA-F]{3,6})\\b`)); return m && m[1]; };
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " "), body: m[2] }));
  const DEF = { bg: "#FAFAFB", sf: "#FFFFFF", muted: "#6A6A6A", ink: "#121212" };
  const base = { ...DEF }; rules.filter(r => r.sel === "html:not([data-skin])").forEach(r => ["bg", "sf", "muted", "ink"].forEach(k => { const v = val(r.body, "--" + k); if (v) base[k] = v; }));
  /* Dec 28: one scope per selector, later blocks override earlier ones as in the browser (Max's redesign, PR 88, split dark mode across two blocks) */
  const merged = new Map();
  for (const r of rules) { if (!/^html(\.sw-\w+|\[data-(skin|event|theme)="[\w-]+"\])(:not\(\[data-skin\]\))?$/.test(r.sel) || r.sel.includes("kenpom")) continue;
    const o = merged.get(r.sel) || { sel: r.sel, ...(r.sel.includes(":not([data-skin])") ? base : DEF), hit: false };
    for (const k of ["bg", "sf", "muted", "ink"]) { const v = val(r.body, "--" + k); if (v) { o[k] = v; if (k === "bg" || k === "muted") o.hit = true; } }
    merged.set(r.sel, o); }
  const scopes = [{ sel: "html:not([data-skin])", ...base }, ...[...merged.values()].filter(o => o.hit)];
  assert.ok(scopes.length >= 12);
  const bad = []; for (const s of scopes) for (const b of [s.bg, s.sf]) { const r = ratio(mix(hex(s.muted), hex(s.ink), pct), hex(b)); if (r < 4.5) bad.push(`${s.sel} ${r.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});

test("FPTS per player per date from the computed week; unplayed games absent; live marked", () => {
  const fp = app.get("h2hFp");
  const out = J(fp({ rosters: { mw: [{ name: "Cooper Foster", games: [{ date: "2026-12-29", fp: 32.5 }, { date: "2027-01-02", fp: 11, live: true }] }], sv: [{ name: "Ian Lee", games: [] }, { name: "", games: [{ date: "2026-12-29", fp: 9 }] }] } }));
  assert.deepEqual(Object.keys(out).sort(), ["cooper foster|2026-12-29", "cooper foster|2027-01-02"].map(k => k));
  assert.deepEqual(out["cooper foster|2027-01-02"], { fp: 11, live: true });
  assert.deepEqual(J(fp(null)), {});
});

test("phone fit (Dec 27 design): under 640px each school and its players take their own line, with vs or at leading the second", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /@media \(max-width: 640px\)\{ \.h2h-r\{ grid-template-columns: 1fr; gap: 2px; \} \.h2h-g\{ flex-direction: column; align-items: flex-start; gap: 2px; \} \}/);
  assert.match(src, /\$\{side\(r, r\.a\)\}\$\{side\(r, r\.b, r\.neutral \|\| r\.home === r\.a \? "vs" : "at"\)\}/);
  assert.match(src, /\.h2h-p\{ padding: 3px 0; \}/);
});
