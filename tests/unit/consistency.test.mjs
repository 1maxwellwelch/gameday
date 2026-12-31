// Player card typical game (Dec 31): median FPTS, middle half, low and high from finished games; facts only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp(), cons = app.get("fpConsistency"), txt = app.get("fpConsistencyTxt");
const J = x => JSON.parse(JSON.stringify(x));
const G = (date, fp, extra = {}) => ({ date, fp, result: "W", ...extra });
const days = ["2026-11-03", "2026-11-07", "2026-11-10", "2026-11-14", "2026-11-18", "2026-11-21", "2026-11-25"];

test("median, middle half, low and high from finished games only", () => {
  const c = J(cons([10, 20, 30, 40, 50].map((fp, i) => G(days[i], fp)).concat([G(days[5], 99, { live: true }), G(days[6], 98, { result: "" })])));
  assert.deepEqual([c.n, c.med, c.p25, c.p75, c.lo, c.hi, c.skew], [5, 30, 20, 40, 10, 50, 0]);
  const e = J(cons([10, 20, 30, 40, 50, 60].map((fp, i) => G(days[i], fp)))); assert.equal(e.med, 35); assert.equal(e.p25, 22.5);
});

test("fails closed: under 5 games, a broken FPTS value, and duplicates counted once", () => {
  assert.equal(cons([10, 20, 30, 40].map((fp, i) => G(days[i], fp))), null);
  assert.equal(cons([10, 20, 30, 40, 50, "x"].map((fp, i) => G(days[i], fp))), null);
  assert.equal(cons([10, 20, null, 40, 50, 60].map((fp, i) => G(days[i], fp))), null);
  assert.equal(cons([10, 20, 30, 40, 40].map((fp, i) => G(i === 4 ? days[3] : days[i], fp))), null);
  assert.equal(txt(null), "");
});

test("the line names the typical game and says when a few big nights lift the average", () => {
  const t = txt(cons([12, 14, 15, 16, 18, 52].map((fp, i) => G(days[i], fp))));
  assert.equal(t, "Typical game 15.5 FPTS. The middle half of 6 games fall between 14.3 and 17.5 (low 12, high 52). The average sits above the typical game because of a few big nights.");
  assert.equal(txt(cons([10, 20, 30, 40, 50].map((fp, i) => G(days[i], fp)))), "Typical game 30 FPTS. The middle half of 5 games fall between 20 and 40 (low 10, high 50).");
  assert.doesNotMatch(t, /\b(will|expect|project|likely|his|her|he|she)\b/i);
});

test("shown on the player card's Form tab, in the card's ink color", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.match(src, /const t = fpConsistencyTxt\(fpConsistency\(games\)\); return t \? html`<p className="pc-cons">\$\{t\}<\/p>` : null;/);
  assert.match(src, /\.pc-cons\{[^}]*color: var\(--ink\)/);
  assert.doesNotMatch(src.slice(src.indexOf(".pc-cons{"), src.indexOf(".pc-cons{") + 200), /color: (#|rgb|var\(--muted\))/);
});
