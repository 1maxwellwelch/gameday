// Text contrast for the default light theme and the ESPN, Wii and YouTube skins.
// All of this text is small, so --ink, --muted and --faint each need WCAG AA 4.5:1 against the page and card colors.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { appPath } from "../helpers/load.mjs";

const css = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const varsIn = body => Object.fromEntries([...body.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map(m => [m[1], m[2]]));
const varsOf = sel => {
  const i = css.indexOf(sel + "{"); assert.ok(i >= 0, sel + " not found");
  return varsIn(css.slice(i, css.indexOf("}", i)));
};
const rootVars = () => {
  for (const m of css.matchAll(/:root\s*\{([^}]*)\}/g)) { const v = varsIn(m[1]); if (v.muted) return v; }
  assert.fail(":root block with --muted not found");
};
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const themes = { default: rootVars, espn: () => varsOf('html[data-skin="espn"]'), wii: () => varsOf('html[data-skin="wii"]'), youtube: () => varsOf('html[data-skin="youtube"]') };
for (const [name, get] of Object.entries(themes)) {
  test(`${name}: text passes 4.5:1 on the page and on cards`, () => {
    const v = get();
    for (const bg of ["bg", "sf", "sf2"]) {
      for (const fg of ["ink", "muted", "faint"]) {
        const r = ratio(v[fg], v[bg]);
        assert.ok(r >= 4.5, `--${fg} ${v[fg]} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs 4.5:1`);
      }
    }
  });
}
