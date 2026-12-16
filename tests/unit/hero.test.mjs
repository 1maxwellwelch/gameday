// Team page hero text (index.html heroInk): every Power team's hero text at WCAG AA 4.5:1 on its own color.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp();
const heroInk = app.get("heroInk"), teamLook = app.get("teamLook");
const plain = v => JSON.parse(JSON.stringify(v));
const teams = Object.keys(plain(app.run("POWER_COLORS")));
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");

// independent contrast math (WCAG 2.x relative luminance)
const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(1).slice(i, i + 2), 16));
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const L = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// the hero gradient under the text: from the highlight (18% white) to the color to the darker edge (80%, or 90% behind dark text)
const under = (f, e = 0.8) => [f.map(v => v * 0.82 + 255 * 0.18), f, f.map(v => v * e)];

test("all 88 Power teams: hero text passes 4.5:1 everywhere under it", () => {
  assert.equal(teams.length, 88);
  const fails = [];
  for (const n of teams) {
    const h = plain(heroInk(teamLook(n).fill)), ink = rgb(h.ink);
    const worst = Math.min(...under(rgb(h.fill), parseFloat(h.edge) / 100).map(bg => ratio(ink, bg)));
    if (worst < 4.5) fails.push(`${n} ${worst.toFixed(2)}`);
  }
  assert.deepEqual(fails, []);
});

test("photo heroes: white text passes over the deepened color", () => {
  for (const n of teams) {
    const h = plain(heroInk(teamLook(n).fill));
    assert.ok(ratio([255, 255, 255], rgb(h.deep).map(v => v * 0.82 + 255 * 0.18)) >= 4.5, n);
  }
});

test("dark teams keep their color and white text", () => {
  for (const n of ["Duke", "Kansas", "Kentucky", "Michigan"]) {
    const f = teamLook(n).fill, h = plain(heroInk(f));
    assert.equal(h.ink, "#FFFFFF", n); assert.equal(h.fill.toUpperCase(), f.toUpperCase(), n);
  }
});

test("gold, light blue and orange teams keep their own color with dark text and a lighter edge", () => {
  for (const n of ["Arizona St.", "Purdue", "Missouri", "North Carolina", "West Virginia", "Illinois", "Clemson", "Tennessee"]) {
    const f = teamLook(n).fill, h = plain(heroInk(f));
    assert.equal(h.ink, "#121212", n); assert.equal(h.fill.toUpperCase(), f.toUpperCase(), n); assert.equal(h.edge, "90%", n);
  }
});

test("teams neither text color fits keep white text on a color deepened only as far as needed", () => {
  for (const n of ["Oregon", "Texas", "Oregon St."]) {
    const f = rgb(teamLook(n).fill), h = plain(heroInk(teamLook(n).fill)), d = rgb(h.fill);
    assert.equal(h.ink, "#FFFFFF", n);
    const m = f.indexOf(Math.max(...f)), k = d[m] / f[m];
    assert.ok(k < 1 && k > 0.5, `${n} deepened, not black (${k.toFixed(2)})`);
    d.forEach((v, i) => assert.ok(Math.abs(v - f[i] * k) <= 1, `${n} same hue`));
    const lighter = f.map(v => v * Math.min(1, k + 0.03));
    assert.ok(ratio([255, 255, 255], lighter.map(v => v * 0.82 + 255 * 0.18)) < 4.5, `${n} no darker than needed`);
  }
});

test("a missing or odd color falls back to the gray hero with white text", () => {
  for (const f of [null, "", "red", "#12"]) assert.equal(plain(heroInk(f)).ink, "#FFFFFF");
});

test("the hero uses the chosen colors, photos force white text, and no hero text is faded", () => {
  assert.match(html, /"--tfh": hk\.fill, "--tfd": hk\.deep, "--thi": hk\.ink, "--tfx": hk\.edge/);
  assert.match(html, /color-mix\(in srgb,var\(--tfh, var\(--tf\)\) var\(--tfx, 80%\),#000\) 100%\)/);
  assert.match(html, /style=\$\{arena && arena\.url \|\| heroV \? \{ "--thi": "#FFFFFF" \} : null\}/);
  assert.match(html, /\.pcard\.tq \.bx-hero\{ background:radial-gradient\(80% 90% at 75% 30%, color-mix\(in srgb,var\(--tfh, var\(--tf\)\) 70%,#fff 18%\)/);
  assert.match(html, /\.tq-arena::after\{[^}]*var\(--tfd, var\(--tf\)\)/);
  const hero = html.split("\n").filter(l => /\.tq \.tq-(idt|idk|idn|idr)\b/.test(l) && /color:/.test(l));
  assert.ok(hero.length >= 4);
  for (const l of hero) assert.doesNotMatch(l, /rgba\(255,\s*255,\s*255,\s*\.\d+\)|color:#fff;/, l.slice(0, 80));
});
