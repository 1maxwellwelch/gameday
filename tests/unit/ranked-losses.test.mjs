// Ranked teams beaten (Dec 24): every loss by an AP-ranked team in the saved games, ranks from the poll in effect that day.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), losses = app.get("apRankedLosses"), pollOn = app.get("apPollOn");
const J = x => JSON.parse(JSON.stringify(x));
const hist = {
  "Preseason": { d: "2026-10-20", r: { Duke: 1, Houston: 2, Kansas: 3 } },
  "Week 2": { d: "2026-11-17", r: { Houston: 1, Duke: 2, Kansas: 5, Arizona: 9 } },
};
const g = (id, date, a, as, b, bs) => ({ id, date, teams: [{ team: a, total: as, result: as > bs ? "W" : "L" }, { team: b, total: bs, result: bs > as ? "W" : "L" }] });

test("uses the latest poll dated on or before the game; nothing before the first poll", () => {
  assert.equal(pollOn(hist, "2026-11-16").k, "Preseason");
  assert.equal(pollOn(hist, "2026-11-17").k, "Week 2");
  assert.equal(pollOn(hist, "2026-10-19"), null);
});

test("a ranked team losing to an unranked or lower-ranked team is listed with both ranks, newest first", () => {
  const out = J(losses([
    g("1", "2026-11-10", "Duke", 70, "Arizona", 74),      // No. 1 Duke (preseason) to unranked Arizona
    g("2", "2026-11-20", "Kansas", 80, "Arizona", 81),    // No. 5 Kansas to No. 9 Arizona
    g("3", "2026-11-21", "Houston", 60, "Duke", 66),      // No. 1 Houston to No. 2 Duke
  ], hist));
  assert.deepEqual(out.map(x => [x.d, x.l, x.lr, x.w, x.wr, x.ws, x.ls]), [
    ["2026-11-21", "Houston", 1, "Duke", 2, 66, 60],
    ["2026-11-20", "Kansas", 5, "Arizona", 9, 81, 80],
    ["2026-11-10", "Duke", 1, "Arizona", null, 74, 70],
  ]);
});

test("not listed: higher-ranked winner, unranked loser, unfinished or tied game, duplicate saved game, game before any poll", () => {
  const out = J(losses([
    g("4", "2026-11-20", "Arizona", 70, "Houston", 80),   // No. 9 lost to No. 1
    g("5", "2026-11-20", "Oregon", 50, "Iowa", 60),       // neither ranked
    { id: "6", date: "2026-11-22", teams: [{ team: "Duke", total: 30, result: null }, { team: "Iowa", total: 31, result: null }] },
    g("7", "2026-10-15", "Duke", 50, "Iowa", 60),         // before preseason poll
    g("8", "2026-11-25", "Duke", 50, "Iowa", 60), g("8", "2026-11-25", "Duke", 50, "Iowa", 60),
  ], hist));
  assert.deepEqual(out.map(x => x.d + x.l), ["2026-11-25Duke"]);
});

test("the list sits under the AP poll and its secondary text reaches 4.5:1 on the sheet background in every skin", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
  assert.match(src, /<\$\{ApLosses\} S=\$\{S\} hist=\$\{hist\} \/>/);
  const block = css.slice(css.indexOf("/* Dec 24 ranked losses"), css.indexOf(".apl-lm{"));
  assert.doesNotMatch(block, /color: var\(--muted\)[;}]/);
  const pct = Number(block.match(/color-mix\(in srgb, var\(--muted\) (\d+)%, var\(--ink\)\)/)[1]) / 100;
  const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
  const val = (b, v) => { const m = b.match(new RegExp(`(?:^|[;{\\s])${v}:\\s*(#[0-9a-fA-F]{3,6})\\b`)); return m && m[1]; };
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " "), body: m[2] }));
  const DEF = { bg: "#FAFAFB", muted: "#6A6A6A", ink: "#121212" };
  const scopes = rules.filter(r => /^html(\.sw-\w+|\[data-(skin|event|theme)="[\w-]+"\])(:not\(\[data-skin\]\))?$/.test(r.sel) && (val(r.body, "--bg") || val(r.body, "--muted")) && !r.sel.includes("kenpom"))
    .map(r => ({ sel: r.sel, bg: val(r.body, "--bg") || DEF.bg, muted: val(r.body, "--muted") || DEF.muted, ink: val(r.body, "--ink") || DEF.ink }));
  assert.ok(scopes.length >= 14, `${scopes.length} skins`);
  const bad = scopes.map(s => [s.sel, ratio(mix(hex(s.muted), hex(s.ink), pct), hex(s.bg))]).filter(([, r]) => r < 4.5).map(([s, r]) => `${s} ${r.toFixed(2)}`);
  assert.deepEqual(bad, []);
});

test("phone fit: one column under 760px, rows and the Show all button at least 40px tall, long names can wrap", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const block = src.slice(src.indexOf("/* Dec 24 ranked losses"), src.indexOf(".apl-lg, .apl-lg img"));
  assert.match(block, /@media \(max-width: 760px\)\{ \.apl-lrs\{ grid-template-columns: 1fr; \} \}/);
  for (const cls of ["apl-lr", "apl-lm"]) {
    const m = block.match(new RegExp(`\\.${cls}\\{[^}]*min-height: (\\d+)px`)); assert.ok(m && Number(m[1]) >= 40, cls);
  }
  assert.match(block, /\.apl-lt\{ min-width: 0; \}/);
  assert.doesNotMatch(block, /white-space: nowrap/);
});
