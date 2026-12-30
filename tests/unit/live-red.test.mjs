// Default look: every rule that sets both a text color and its own background reaches WCAG AA 4.5:1 (Max, Dec 12: 4.5:1 for all text).
// The live red was #E5322D (4.35:1 under white text, 3.81:1 as text on the live pink); #CE2D29 is the same red, 10% darker.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// not text, or overridden by a later rule in the same look
const EXEMPT = new Set([".gcp:hover .gcp-ic", ".pv-f i"]);

test("no default-look rule pairs a text color with its own background under 4.5:1", () => {
  const bad = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " ");
    if (/data-skin|data-event|sw-|data-theme="dark"|kenpom|feast|xmas/.test(sel) || EXEMPT.has(sel)) continue;
    const c = m[2].match(/(?:^|[;\s{])color:\s*(#[0-9a-fA-F]{3,6})\b/), g = m[2].match(/background(?:-color)?:\s*(#[0-9a-fA-F]{3,6})\b/);
    if (c && g && ratio(c[1], g[1]) < 4.5) bad.push(`${sel} ${c[1]} on ${g[1]} ${ratio(c[1], g[1]).toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test("the exempt win/loss squares really are overridden later with ink text and no fill", () => {
  assert.match(css, /\.pv-f i\{ width:auto !important; height:auto !important; background:none !important;[^}]*color:var\(--ink\) !important; \}/);
});

test("live pill detail text (desktop only) reaches 4.5:1 on the live pink", () => {
  const c = css.match(/\.pl-live small \{[^}]*color: (#[0-9A-Fa-f]{6});/)[1];
  assert.ok(ratio(c, "#fdecec") >= 4.5, c);
});
