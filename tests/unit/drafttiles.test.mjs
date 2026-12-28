// Draft board tiles: every draftable school keeps its own hue and its name is readable (WCAG AA, 4.5:1).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { appPath } from "../helpers/load.mjs";

const src = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const a = src.indexOf("const DX_BASE = "), b = src.indexOf("\n", src.indexOf("const dxVars = ", a));
const pc = src.match(/^const POWER_COLORS=.*$/m)[0];
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pc + "\n" + src.slice(a, b) + "\n;globalThis.x = { POWER_COLORS, dxLook, dxCr, dxDark, DX_BASE, DX_INK, DX_WHITE };", ctx);
const { POWER_COLORS, dxLook, dxCr, dxDark, DX_BASE, DX_INK, DX_WHITE } = ctx.x;

test("every school's name reaches 4.5:1 on its tile", () => {
  for (const [name, c] of Object.entries(POWER_COLORS)) { const t = dxLook({ name, fill: c.fill }); assert.ok(dxCr(t.bg, t.ink) >= 4.5, `${name} ${t.bg} ${t.ink}`); }
});
test("tiles stay the school's own color", () => {
  for (const [name, c] of Object.entries(POWER_COLORS)) { const base = (DX_BASE[name] || c.fill).toLowerCase(), t = dxLook({ name, fill: c.fill });
    if (t.ink === DX_INK) assert.equal(t.bg.toLowerCase(), base, name);
    else assert.ok([...Array(13)].some((_, i) => (i ? dxDark(base, i * 0.005) : base).toLowerCase() === t.bg.toLowerCase()), name); }
});
test("bad or missing colors fall back to a readable gray", () => {
  for (const fill of [undefined, "", "red"]) { const t = dxLook({ name: "Nowhere", fill }); assert.ok(dxCr(t.bg, t.ink) >= 4.5); }
});
test("white-logo schools are real school names", () => {
  for (const n of DX_WHITE) assert.ok(POWER_COLORS[n], n);
});
