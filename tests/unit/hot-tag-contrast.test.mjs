// My board "Hot · shooting" tag: text on its chip (--sf3) at WCAG AA 4.5:1 in every skin and special week (Max, Dec 12: 4.5:1 for all small text).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { appPath } from "../helpers/load.mjs";

const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const css = html.slice(0, html.indexOf("/* ==== league core"));
const hex = s => { s = s.slice(1); if (s.length === 3) s = [...s].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
const val = (body, v) => { const m = body.match(new RegExp(`(?:^|[;{\\s])${v}:\\s*(#[0-9a-fA-F]{3,6})\\b`)); return m && m[1]; };
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/?style[^>]*>/g, "").trim().replace(/\s+/g, " "), body: m[2] }));
const DEF = { muted: "#6A6A6A", ink: "#121212", sf3: "#F1F2F5" };

const fix = rules.find(r => r.sel.includes(".wr-hot.shooting") && /color-mix/.test(r.body));
const pct = fix ? Number(fix.body.match(/var\(--muted\)\s*(\d+)%/)[1]) / 100 : 1;
// which scopes the fix names (each "html..." token of its selector)
const covered = s => !!fix && (() => {
  const key = s.replace(/^html/, "").replace(/:not\(\[data-skin\]\)/, "").trim();
  return fix.sel.includes(key.startsWith(".") ? "html" + key : `html${key}`);
})();

function scopes() {
  const out = [];
  for (const r of rules) {
    if (!/^html(\.sw-\w+|\[data-(skin|event|theme)="[\w-]+"\])(:not\(\[data-skin\]\))?$/.test(r.sel)) continue;
    const sf3 = val(r.body, "--sf3"); if (!sf3) continue;
    out.push({ sel: r.sel, muted: val(r.body, "--muted") || DEF.muted, ink: val(r.body, "--ink") || DEF.ink, sf3 });
  }
  return out;
}

const effective = s => covered(s.sel) ? mix(hex(s.muted), hex(s.ink), pct) : hex(s.muted);

test("the tag's chip and text colors are where the test expects them", () => {
  assert.match(css, /\.wr-hot\.shooting\{ color:var\(--muted\); background:var\(--sf3\); \}/);
  assert.ok(scopes().length >= 15, "found the skin and special-week color blocks");
});

test("every skin and special week: Hot · shooting text reaches 4.5:1 on its chip", () => {
  const bad = scopes().filter(s => ratio(effective(s), hex(s.sf3)) < 4.5).map(s => `${s.sel} ${ratio(effective(s), hex(s.sf3)).toFixed(2)}`);
  assert.deepEqual(bad, []);
});

test("still holds with the darker grays waiting in the Christmas (PR 59) and skins (PR 61) fixes", () => {
  for (const [sel, muted, sf3, ink] of [["html.sw-xmas:not([data-skin])", "#63756B", "#E8F1EA", "#14261C"], ["html.sw-post:not([data-skin])", "#607094", "#E7EDF9", "#0B1F44"],
    ["html[data-skin=\"wii\"]", "#6C7177", "#E9ECEE", "#4A4F54"], ["html[data-skin=\"espn\"]", "#6B6C6E", "#EDEEF0", "#151515"]])
    assert.ok(ratio(effective({ sel, muted, ink }), hex(sf3)) >= 4.5, sel);
});

test("skins that already passed keep Max's muted gray, and kenpom (whose ink is a fill color) is left alone", () => {
  for (const s of scopes()) if (ratio(hex(s.muted), hex(s.sf3)) >= 4.6) assert.ok(!covered(s.sel), `${s.sel} unchanged`);
  assert.doesNotMatch(fix.sel, /kenpom/);
});
