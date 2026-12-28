// 2027 conference tournaments card (Dec 25): dates and seed paths, all inside Week 19. Facts only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), CT27 = app.get("CT27"), ctPath = app.get("ctPath"), ctCheck = app.get("ctCheck"), ctRows = app.get("ctRows"), weekRange = app.get("weekRange");
const J = x => JSON.parse(JSON.stringify(x));

test("every bracket covers its seeds once, halves to one champion, and sits inside the league's Week 19", () => {
  assert.deepEqual(J(ctCheck()), []);
  const w19 = J(weekRange({ startDate: "2026-11-02", weeks: 20 }, 19));
  assert.deepEqual([w19.start, w19.end], ["2027-03-08", "2027-03-14"]);
});

test("first day and most games by seed, from each conference's format", () => {
  const p = (c, s) => { const x = J(ctPath(c, s)); return [x.first, x.max]; };
  assert.deepEqual(p("B10", 17), ["2027-03-09", 6]); assert.deepEqual(p("B10", 12), ["2027-03-10", 5]); assert.deepEqual(p("B10", 2), ["2027-03-12", 3]);
  assert.deepEqual(p("ACC", 15), ["2027-03-09", 5]); assert.deepEqual(p("ACC", 9), ["2027-03-10", 4]); assert.deepEqual(p("ACC", 4), ["2027-03-11", 3]);
  assert.deepEqual(p("B12", 16), ["2027-03-09", 5]); assert.deepEqual(p("B12", 1), ["2027-03-11", 3]);
  assert.deepEqual(p("SEC", 9), ["2027-03-10", 5]); assert.deepEqual(p("SEC", 4), ["2027-03-12", 3]);
});

test("fails closed: unconfirmed Big East split shows dates only; bad seeds and unknown conferences give nothing", () => {
  assert.equal(ctPath("BE", 1), null); assert.equal(ctPath("ACC", 16), null); assert.equal(ctPath("SEC", 0), null); assert.equal(ctPath("P12", 1), null);
  const be = J(ctRows()).find(r => r.k === "BE"); assert.equal(be.ok, false); assert.deepEqual(be.groups, []); assert.deepEqual([be.a, be.b], ["2027-03-10", "2027-03-13"]);
});

test("a broken table is caught (lost seed, day outside Week 19), and the card hides itself then", () => {
  const T = J(CT27); T.SEC.enter[0] = [10, 16, 0]; T.ACC.days.push("2027-03-15");
  const bad = J(ctCheck(T)); assert.ok(bad.includes("SEC: seed 9 missing")); assert.ok(bad.some(x => x.startsWith("ACC:")));
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /function ConfTourneys\(\) \{\n  if \(ctCheck\(\)\.length\) return null;/);
  assert.match(src, /<\$\{ConfTourneys\} \/>\n  <\/section>`;/);
});

test("card text reaches 4.5:1 on page and card backgrounds in every skin", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
  const block = css.slice(css.indexOf("/* Dec 25 conference tournaments card"), css.indexOf(".ff-boxes.c6"));
  assert.doesNotMatch(block, /color: var\(--muted\)/);
  const pct = Number(block.match(/color-mix\(in srgb, var\(--muted\) (\d+)%, var\(--ink\)\)/)[1]) / 100;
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
