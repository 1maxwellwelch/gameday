// Max's one game row (v345): text colors at WCAG AA 4.5:1 (Max, Dec 12) on the light card, the dark player card and every dark team card.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const app = loadApp(), teamLook = app.get("teamLook"), SCHED = app.get("SCHED");
const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const W = [255, 255, 255], INK = [18, 20, 24];
const color = sel => { // the last color the stylesheet gives this exact selector list entry
  let out = null; for (const m of html.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1].replace(/\/\*[\s\S]*?\*\//g, "").split(",").map(x => x.trim()).includes(sel)) { const c = m[2].match(/(?<![-\w])color:\s*(#[0-9a-fA-F]{3,6})/); if (c) out = c[1]; }
  return out;
};

// the backgrounds these rows sit on, with the row hover
assert.match(html, /\.pcard\.uc\.bx\.tq\{ --pc-bg:color-mix\(in srgb, var\(--tf\) 26%, #07050c\); \}/);
assert.match(html, /\.pcard\.uc\.bx:not\(\.tq\)\{ --pc-bg:#0f0f12; \}/);
const darkBgs = [...Object.keys(SCHED).map(t => mix(hex((teamLook(t) || {}).fill || "#D9D9D9"), hex("#07050c"), 0.26)), hex("#0f0f12")];
const dark = darkBgs.flatMap(b => [b, mix(W, b, 0.08)]);
const light = [W, mix(INK, W, 0.05)];
const worst = (c, bgs) => Math.min(...bgs.map(b => ratio(hex(c), b)));

test("found all 88 teams' card colors", () => assert.equal(Object.keys(SCHED).length, 88));

test("dark: win, loss, live and ESPN fix text reach 4.5:1 on every team card and the player card", () => {
  for (const sel of ['html[data-theme="dark"] .grw-wl.w', 'html[data-theme="dark"] .grw-wl.l', 'html[data-theme="dark"] .grw-wl.lv', 'html[data-theme="dark"] .grw.lv .grw-d b', 'html[data-theme="dark"] .grw-fix']) {
    const c = color(sel); assert.ok(c, sel); assert.ok(worst(c, dark) >= 4.5, `${sel} ${c} ${worst(c, dark).toFixed(2)}`);
  }
});

test("light: live day and LIVE label reach 4.5:1 on white and on the row hover", () => {
  for (const sel of [".grw.lv .grw-d b", ".grw-wl.lv"]) { const c = color(sel); assert.ok(worst(c, light) >= 4.5, `${sel} ${c}`); }
});

test("muted detail text on the dark cards stays at 4.5:1 for every team", () => {
  assert.match(html, /\.pcard\.uc\.bx\{ --ink:#fff; --muted:rgba\(255,255,255,\.72\);/);
  assert.ok(Math.min(...dark.map(b => ratio(mix(W, b, 0.72), b))) >= 4.5);
  assert.ok(Math.min(...light.map(b => ratio(mix(INK, b, 0.64), b))) >= 4.5);
});
