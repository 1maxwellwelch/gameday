// rosterCheck: roster size, guards and forwards minimums, the per-conference cap.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const S = app.get("mergeSettings")(null);
const check = r => app.get("rosterCheck")(S, r);
const p = (name, pos, conf) => ({ name, pos, team: "", conf, prot: false });
const legal = [p("A One", "G", "ACC"), p("B Two", "G", "B10"), p("C Three", "F", "B12"), p("D Four", "F", "SEC"),
  p("E Five", "G", "BE"), p("F Six", "F", "ACC"), p("G Seven", "C", "B10"), p("H Eight", "G", "SEC")];

test("a full legal roster passes", () => {
  const r = check(legal);
  assert.equal(r.legal, true, r.issues.join(", "));
  assert.equal(r.n, 8);
});

test("short rosters, too few guards or forwards, and a 4th player from one conference fail", () => {
  assert.match(check(legal.slice(0, 7)).issues.join("|"), /7\/8 picks/);
  const noG = legal.map(x => (x.pos === "G" ? { ...x, pos: "F" } : x));
  assert.match(check(noG).issues.join("|"), /0 G \(need 2\)/);
  const fourAcc = legal.map((x, i) => (i < 4 ? { ...x, conf: "ACC" } : x));
  assert.match(check(fourAcc).issues.join("|"), /\d from ACC/);
  assert.equal(check(fourAcc).legal, false);
});

test("three from one conference is allowed", () => {
  const threeAcc = legal.map((x, i) => (i < 3 ? { ...x, conf: "ACC" } : i === 5 ? { ...x, conf: "BE" } : x));
  assert.equal(check(threeAcc).legal, true, check(threeAcc).issues.join(", "));
});

test("empty slots are ignored, not counted", () => {
  const r = check([...legal.slice(0, 6), p("", "", ""), p("", "", "")]);
  assert.equal(r.n, 6);
  assert.equal(r.legal, false);
});

test("only the six power conferences are draftable", () => {
  assert.deepEqual([...app.get("POWER")].sort(), ["ACC", "B10", "B12", "BE", "P12", "SEC"]);
});
