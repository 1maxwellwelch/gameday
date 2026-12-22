// Conference table places (team card): win %, level teams share a place (T-), and 0-0 is not level with 0-2.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
const at = src.indexOf("function confPlaces("), body = src.slice(at, src.indexOf("\n}\n", at) + 2);
const confPlaces = new Function(body + "; return confPlaces;")();
const row = (t, cr, ov) => { const p = s => { const [w, l] = s.split("-").map(Number); return w + l ? w / (w + l) : 0; }; return { t, cr, ov, cwp: p(cr), wp: p(ov) }; };
const view = R => R.map(r => `${r.tie ? "T-" : ""}${r.pl} ${r.t}`);

test("early conference play: 0-0 teams rank ahead of winless teams and are not tied with them", () => {
  const R = confPlaces([row("C", "0-2", "8-3"), row("A", "2-0", "10-1"), row("B", "0-0", "9-2"), row("D", "1-1", "7-4"), row("E", "0-0", "6-5")], "conf");
  assert.deepEqual(view(R), ["1 A", "2 D", "T-3 B", "T-3 E", "5 C"]);
});

test("teams with the same record still share a place", () => {
  const R = confPlaces([row("A", "3-1", "12-2"), row("B", "3-1", "11-3"), row("C", "2-2", "9-5")], "conf");
  assert.deepEqual(view(R), ["T-1 A", "T-1 B", "3 C"]);
});

test("before any conference game, places come from the overall record, same rule", () => {
  const R = confPlaces([row("A", "0-0", "9-1"), row("B", "0-0", "9-1"), row("C", "0-0", "4-6")], "overall");
  assert.deepEqual(view(R), ["T-1 A", "T-1 B", "3 C"]);
});

test("the team card's standings use this function", () => {
  assert.match(src, /const basis = R\.some\(r => gp\(r\.cr\) > 0\) \? "conf" : "overall"; confPlaces\(R, basis\); R\.basis = basis; return R;/);
});
