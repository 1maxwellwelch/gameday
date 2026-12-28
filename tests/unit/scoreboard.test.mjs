// Home scoreboard: a manager's box may not say "Final" while one of his players is still in a game.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
const src = (html.match(/^function tcLeft\(.*\}$/m) || [])[0];
assert.ok(src, "tcLeft not found in fantasy/index.html");
const tcLeft = vm.runInNewContext(`(${src})`);

test("last games in progress: still playing, not Final", () => {
  assert.equal(tcLeft(false, 0, 2, true), "2 still playing");
});
test("in progress with more games to come shows both", () => {
  assert.equal(tcLeft(false, 3, 2, true), "2 playing · 3 left");
});
test("Final once nothing is left and nobody is playing", () => {
  assert.equal(tcLeft(false, 0, 0, true), "Final");
  assert.equal(tcLeft(true, 0, 0, true), "Final");
});
test("before any games, and between games, it counts what's left", () => {
  assert.equal(tcLeft(false, 0, 0, false), "0 left");
  assert.equal(tcLeft(false, 4, 0, true), "4 left");
});
