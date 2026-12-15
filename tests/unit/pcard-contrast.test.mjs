// Player card text contrast: WCAG AA 4.5:1 for every text color (Max, Dec 12), light card and dark card.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { appPath } from "../helpers/load.mjs";

const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const css = html.slice(0, html.indexOf("/* ==== league core"));
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const mix = (fg, a, bg) => fg.map((v, i) => v * a + bg[i] * (1 - a));
const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const INK = [18, 20, 24], WHITE = [255, 255, 255], CARD = [15, 15, 18], KENPOM = [0xf2, 0xfa, 0xfd];
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim().replace(/\s+/g, " "), body: m[2] }));

test("light player card: the last color for each selector reaches 4.5:1 on white, on the KenPom card and on tile fills", () => {
  const last = new Map();
  for (const r of rules) {
    if (!r.sel.includes("pcard") || !r.sel.includes('not([data-theme="dark"])')) continue;
    const m = r.body.match(/(?<![-\w])color:\s*rgba\(18,\s*20,\s*24,\s*([\d.]+)\)/); if (m) last.set(r.sel, Number(m[1]));
  }
  assert.ok(last.size > 30, "found the light card rules");
  const bad = [];
  for (const [sel, a] of last) for (const bg of [WHITE, KENPOM]) for (const t of [0, 0.045]) {
    const under = mix(INK, t, bg); if (ratio(mix(INK, a, under), under) < 4.5) bad.push(`${sel} (${a})`);
  }
  assert.deepEqual([...new Set(bad)], []);
});

test("light and dark card --faint reach 4.5:1", () => {
  const blk = html.slice(html.indexOf('<style id="pcard-aa">'), html.indexOf("</style>", html.indexOf('<style id="pcard-aa">')));
  assert.ok(blk.length > 100, "contrast block present");
  const lf = Number(blk.match(/not\(\[data-theme="dark"\]\) \.pcard\.uc\.bx\{ --faint:rgba\(18,20,24,([\d.]+)\)/)[1]);
  const df = Number(blk.match(/html\[data-theme="dark"\] \.pcard\.uc\.bx\{ --faint:rgba\(255,255,255,([\d.]+)\)/)[1]);
  assert.ok(ratio(mix(INK, lf, WHITE), WHITE) >= 4.5);
  const tap = mix(WHITE, 0.07, CARD); assert.ok(ratio(mix(WHITE, df, tap), tap) >= 4.5);
});

test("dark card labels (chart days, week tiles, captions) reach 4.5:1 and keep state colors", () => {
  const blk = html.slice(html.indexOf('<style id="pcard-aa">'));
  for (const [cls, a, t] of [["gc-x span", 0.6, 0], ["bx-wt", 0.6, 0.04], ["bx-wkc", 0.6, 0.05], ["bc-cap", 0.6, 0], ["bx-wt.fut", 0.5, 0.025]]) {
    assert.ok(blk.includes(`:where(html[data-theme="dark"] .pcard.uc.bx) .${cls}`), cls);
    const under = mix(WHITE, t, CARD); assert.ok(ratio(mix(WHITE, a, under), under) >= 4.5, cls);
  }
  const darkLines = blk.slice(0, blk.indexOf("</style>")).split("\n").filter(l => l.startsWith(":where("));
  assert.ok(darkLines.length >= 2); for (const l of darkLines) assert.doesNotMatch(l, /\.(own|sel|on|fa)\b/, "state variants are left alone");
});
