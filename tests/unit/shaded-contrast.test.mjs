// Small muted text on shaded cells (--sf3: tags, chips, close buttons) needs WCAG AA 4.5:1 in every light theme and
// special week, like text on the page and on cards. Feast Week's faint text gets the same on its page and cards.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { appPath } from "../helpers/load.mjs";

const css = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const varsIn = body => Object.fromEntries([...body.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)].map(m => [m[1], m[2]]));
const block = sel => { const i = css.indexOf(sel); assert.ok(i >= 0, sel + " not found"); return varsIn(css.slice(i, css.indexOf("}", i))); };
const root = (() => { for (const m of css.matchAll(/:root\s*\{([^}]*)\}/g)) { const v = varsIn(m[1]); if (v.muted && v.sf3) return v; } assert.fail(":root not found"); })();
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const THEMES = {
  default: () => root,
  wii: () => ({ ...root, ...block('html[data-skin="wii"]{') }),
  espn: () => ({ ...root, ...block('html[data-skin="espn"]{') }),
  youtube: () => ({ ...root, ...block('html[data-skin="youtube"]{') }),
  "feast event": () => ({ ...root, ...block('html[data-event="feast"]:not([data-skin]) {') }),
  "feast week": () => ({ ...root, ...block("html.sw-feast:not([data-skin]){") }),
  "christmas week": () => ({ ...root, ...block("html.sw-xmas:not([data-skin]){") }),
  postseason: () => ({ ...root, ...block("html.sw-post:not([data-skin]){") }),
};
for (const [name, get] of Object.entries(THEMES)) {
  test(`${name}: muted text passes 4.5:1 on shaded cells and everywhere else`, () => {
    const v = get();
    for (const bg of ["bg", "sf", "sf2", "sf3"]) {
      if (!v[bg]) continue;
      const r = ratio(v.muted, v[bg]);
      assert.ok(r >= 4.5, `--muted ${v.muted} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1`);
    }
  });
}
test("feast week: faint text passes 4.5:1 on the page and cards", () => {
  const v = THEMES["feast week"]();
  for (const bg of ["bg", "sf", "sf2"]) assert.ok(ratio(v.faint, v[bg]) >= 4.5, `--faint on --${bg} is ${ratio(v.faint, v[bg]).toFixed(2)}:1`);
});
