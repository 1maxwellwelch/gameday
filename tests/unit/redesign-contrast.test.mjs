// Max's redesign (PR 88) default look: every gray text color reaches WCAG AA 4.5:1 on every surface, light and dark (Max, Dec 12: 4.5:1 for all text).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), css = src.slice(0, src.indexOf("/* ==== league core"));
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " "), body: m[2] }));
const KEYS = ["bg", "panel", "sf", "sf2", "sf3", "ink", "muted", "faint"];
// later blocks with the same selector override earlier ones, as in the browser
const cascade = (sels, start) => { const o = { ...start }; for (const r of rules) if (sels.includes(r.sel)) for (const k of KEYS) { const m = r.body.match(new RegExp(`(?:^|[;{\\s])--${k}:\\s*(#[0-9a-fA-F]{3,6})\\b`)); if (m) o[k] = m[1]; } return o; };
const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const light = cascade(["html:not([data-skin])"], { sf: "#FFFFFF" });
const dark = cascade(["html:not([data-skin])", 'html[data-theme="dark"]:not([data-skin])'], { sf: "#FFFFFF" });

test("the redesign's own blocks set the colors this test reads", () => {
  for (const o of [light, dark]) for (const k of ["bg", "sf2", "sf3", "muted", "faint"]) assert.match(o[k] || "", /^#/, k);
  assert.equal(dark.sf, "#16181B");
});

test("muted and faint text reach 4.5:1 on page, card and shaded surfaces, light and dark", () => {
  const bad = [];
  for (const [n, o] of [["light", light], ["dark", dark]]) for (const t of ["muted", "faint"]) for (const s of ["bg", "panel", "sf", "sf2", "sf3"]) if (o[s]) { const r = ratio(o[t], o[s]); if (r < 4.5) bad.push(`${n} ${t} on ${s} ${r.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});

test("faint stays lighter than muted in light mode, so the two gray levels still read as two", () => {
  assert.ok(ratio(light.faint, light.bg) < ratio(light.muted, light.bg));
  assert.ok(ratio(dark.faint, dark.bg) < ratio(dark.muted, dark.bg));
});
