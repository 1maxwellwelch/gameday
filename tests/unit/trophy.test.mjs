// Trophy Room "All games" board: a big league game must show even when that player's season best is a different game.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
const src = (html.match(/^function txAllGames\(PS, games, nn\) \{.*\}$/m) || [])[0];
assert.ok(src, "txAllGames not found in fantasy/index.html");
const txAllGames = vm.runInNewContext(`(${src})`);
const nn = x => String(x).toLowerCase();
const plain = x => JSON.parse(JSON.stringify(x));

test("a league game tied with the player's other best game is on the board, with its manager", () => {
  const PS = [{ n: "Test Center", t: "Test U", best: { fp: 65, date: "2026-12-12", opp: "Other A" } }, { n: "Test Guard", t: "Test St", best: { fp: 50, date: "2026-12-01", opp: "Other B" } }];
  const games = [{ player: "Test Center", team: "Test U", date: "2026-12-21", opp: "Other C", fp: 65, manager: "mw" }];
  const rows = plain(txAllGames(PS, games, nn));
  assert.deepEqual(rows.map(r => [r.name, r.date, r.fp]), [["Test Center", "2026-12-21", 65], ["Test Center", "2026-12-12", 65], ["Test Guard", "2026-12-01", 50]]);
  assert.equal(rows[0].own.manager, "mw");
  assert.equal(rows[1].own, null);
});

test("the same game from both sources shows once, as the league row", () => {
  const PS = [{ n: "Test Center", t: "Test U", best: { fp: 70, date: "2026-12-21", opp: "Other C" } }];
  const games = [{ player: "Test Center", team: "Test U", date: "2026-12-21", opp: "Other C", fp: 70, manager: "sv" }];
  const rows = plain(txAllGames(PS, games, nn));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].own.manager, "sv");
});
