// Text contrast for the special-week tints that turn on by date (Christmas Week, the postseason), light theme.
// All text here is small, so --ink, --muted and --faint each need WCAG AA 4.5:1 against the page and card colors.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { appPath } from "../helpers/load.mjs";

const css = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const varsOf = sel => {
  const i = css.indexOf(sel + "{"); assert.ok(i >= 0, sel + " not found");
  return Object.fromEntries([...css.slice(i, css.indexOf("}", i)).matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map(m => [m[1], m[2]]));
};
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("contrast math matches known values", () => {
  assert.equal(ratio("#000000", "#FFFFFF").toFixed(1), "21.0");
  assert.equal(ratio("#767676", "#FFFFFF").toFixed(2), "4.54");
});

for (const week of ["xmas", "post"]) {
  test(`${week} tint: text passes on the page and on cards`, () => {
    const v = varsOf(`html.sw-${week}:not([data-skin])`);
    for (const bg of ["bg", "sf", "sf2"]) {
      for (const [fg, need] of [["ink", 4.5], ["muted", 4.5], ["faint", 4.5]]) {
        const r = ratio(v[fg], v[bg]);
        assert.ok(r >= need, `--${fg} ${v[fg]} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs ${need}:1`);
      }
    }
  });
}
