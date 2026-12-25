// Conference races on Standings (Dec 25): the five Power tables through useConfStand, rostered managers per school.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8"), app = loadApp(), sameTeam = app.get("sameTeam");
const fnSrc = name => { const a = src.indexOf(`function ${name}(`); return src.slice(a, src.indexOf("\n}\n", a) + 2); };
const crOwners = new Function("sameTeam", `${fnSrc("crOwners")}; return crOwners;`)(sameTeam);

test("managers with a player from the school this week, in league order; empty slots and other schools ignored", () => {
  const settings = { managers: [{ id: "mw", abbr: "MW" }, { id: "sv", abbr: "SV" }, { id: "pw", abbr: "PW" }] };
  const current = { rosters: { mw: [{ name: "A", team: "Duke" }, { name: "", team: "UNC" }], sv: [{ name: "B", team: "North Carolina" }], pw: [{ name: "C", team: "Duke" }] } };
  assert.deepEqual(crOwners(settings, current, "Duke").map(m => m.id), ["mw", "pw"]);
  assert.deepEqual(crOwners(settings, current, "Kansas"), []);
  assert.deepEqual(crOwners(null, null, "Duke"), []);
});

test("places come from useConfStand (same rule as the team card), five Power conferences, this season only", () => {
  const body = fnSrc("ConfRaces");
  assert.match(body, /useConfStand\("", c\)/);
  assert.doesNotMatch(body, /\.sort\(/, "no ranking of its own");
  assert.match(src, /const CR_CONFS = \[\["ACC", "ACC"\], \["B10", "Big Ten"\], \["B12", "Big 12"\], \["SEC", "SEC"\], \["BE", "Big East"\]\];/);
  assert.match(src, /\$\{season === "now" \? html`<\$\{ConfRaces\} S=\$\{S\} \/>` : null\}/);
  const TQ = src.match(/const TQ_CONF = \{([^}]*)\}/)[1]; for (const k of ["ACC", "B10", "B12", "SEC", "BE"]) assert.match(TQ, new RegExp(`\\b${k}:`));
});

test("gray text reaches 4.5:1 in every skin; school buttons are 40px tall; overall column folds on phones", () => {
  const css = src.slice(0, src.indexOf("/* ==== league core")), block = css.slice(css.indexOf("/* Dec 25 conference races"), css.indexOf(".ff-boxes{ display: grid;"));
  assert.doesNotMatch(block, /color: var\(--muted\)/); assert.match(block, /\.cr-tm\{[^}]*min-height: 40px/); assert.match(block, /@media \(max-width: 640px\)\{ \.cr-t th:nth-child\(4\)/);
  const pct = Number(block.match(/var\(--muted\) (\d+)%, var\(--ink\)/)[1]) / 100;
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
  assert.ok(scopes.length >= 14);
  assert.deepEqual(scopes.map(s => [s.sel, ratio(mix(hex(s.muted), hex(s.ink), pct), hex(s.bg))]).filter(([, r]) => r < 4.5), []);
});

test("phone fit (Dec 25 design): place column fits T-12, fixed widths leave the school column the room, conference switch scrolls instead of wrapping", () => {
  const css = src.slice(0, src.indexOf("/* ==== league core")), block = css.slice(css.indexOf("/* Dec 25 conference races"), css.indexOf(".ff-boxes{ display: grid;"));
  const w = sel => { const k = block.indexOf(sel + "{ width: "); return k < 0 ? NaN : parseInt(block.slice(k + sel.length + 9), 10); };
  assert.ok(w(".cr-t th:first-child") >= 44, "T-12 needs about 44px with padding");
  assert.ok(w(".cr-t th:nth-child(3), .cr-t th:nth-child(4)") <= 70 && w(".cr-t th:nth-child(5)") <= 100);
  assert.match(block, /\.cr-sw\{[^}]*overflow-x: auto;[^}]*flex-wrap: nowrap;/);
  assert.match(block, /\.cr-t tbody tr\{ cursor: default; \}/);
});
