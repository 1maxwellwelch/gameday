// scoreLine and weekly totals. Box lines are synthetic (invented players), never league exports.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const scoreLine = app.get("scoreLine"), DEFAULT_SCORING = app.get("DEFAULT_SCORING");
const line = o => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, to: 0, blk: 0, stl: 0, pf: 0, min: 20, ...o });

test("DEFAULT_SCORING is unchanged (the live values in league/settings win in the app)", () => {
  assert.deepEqual({ ...DEFAULT_SCORING }, { pts: 1, tpm: 1, fgMiss: -1, ftMiss: -1, reb: 1, ast: 2, stl: 3, blk: 3, to: -2, dd: 3, td: 5, win: 3 });
});

test("each category scores on its own", () => {
  const one = (o, want, result = "L") => assert.equal(scoreLine(line(o), result).fp, want, JSON.stringify(o));
  one({ pts: 10, fgm: 5, fga: 5 }, 10);
  one({ pts: 3, fgm: 1, fga: 1, tpm: 1, tpa: 1 }, 4);
  one({ fga: 3 }, -3);
  one({ fta: 2 }, -2);
  one({ oreb: 2, dreb: 3 }, 5);
  one({ ast: 4 }, 8);
  one({ stl: 2 }, 6);
  one({ blk: 2 }, 6);
  one({ to: 3 }, -6);
  one({}, 3, "W");
  one({}, 0, "T");
});

test("double-double needs exactly two categories at 10+; three or more is a triple-double only", () => {
  const dd = scoreLine(line({ pts: 10, fgm: 5, fga: 5, oreb: 4, dreb: 6 }), "L");
  assert.equal(dd.dd, 1); assert.equal(dd.td, 0); assert.equal(dd.fp, 10 + 10 + 3);
  const td = scoreLine(line({ pts: 10, fgm: 5, fga: 5, oreb: 4, dreb: 6, ast: 10 }), "L");
  assert.equal(td.dd, 0); assert.equal(td.td, 1); assert.equal(td.fp, 10 + 10 + 20 + 5);
  const four = scoreLine(line({ pts: 10, fgm: 5, fga: 5, dreb: 10, ast: 10, stl: 10 }), "L");
  assert.equal(four.td, 1); assert.equal(four.dd, 0);
  const nine = scoreLine(line({ pts: 9, fgm: 4, fga: 4, ftm: 1, fta: 1, dreb: 10 }), "L");
  assert.equal(nine.dd, 0);
});

test("a full stat line adds up and rounds to 2 decimals", () => {
  // 20 pts on 7-15 FG (2-5 3PT), 4-6 FT, 3+5 reb, 4 ast, 2 stl, 1 blk, 3 TO, win
  const r = scoreLine(line({ pts: 20, fgm: 7, fga: 15, tpm: 2, tpa: 5, ftm: 4, fta: 6, oreb: 3, dreb: 5, ast: 4, stl: 2, blk: 1, to: 3 }), "W");
  assert.equal(r.reb, 8);
  assert.equal(r.fp, 20 + 2 - 8 - 2 + 8 + 8 + 6 + 3 - 6 + 3);
  const frac = scoreLine(line({ pts: 1 }), "L", { ...DEFAULT_SCORING, pts: 0.335 });
  assert.equal(frac.fp, 0.34);
});

test("live settings override the defaults", () => {
  assert.equal(scoreLine(line({ ast: 3 }), "L", { ...DEFAULT_SCORING, ast: 1.5 }).fp, 4.5);
});

// ---- the week: only the first maxGames count, team mismatches don't score, excluded games don't count ----
const settings = app.get("mergeSettings")(null);
const side = (team, total, players) => ({ team, total, players: players.map(p => ({ key: app.get("normName")(p.name), ...line(p) })) });
function game(id, date, a, b, extra = {}) {
  const [x, y] = [a, b]; x.result = x.total > y.total ? "W" : "L"; y.result = y.total > x.total ? "W" : "L"; x.opp = y.team; y.opp = x.team;
  return { id, date, teams: [x, y], ...extra };
}
const roster = (mid, picks) => ({ week: 6, rosters: Object.fromEntries(settings.managers.map(m => [m.id, (m.id === mid ? picks : []).concat(Array(8).fill(0).map(() => ({ name: "", pos: "", team: "", conf: "", prot: false }))).slice(0, 8)])) });

test("only a player's first 4 games in the week count", () => {
  const games = {};
  ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-11", "2026-12-12"].forEach((d, i) => {
    games["g" + i] = game("g" + i, d, side("Duke", 80, [{ name: "Test Guard", pts: 10, fgm: 5, fga: 5 }]), side("Kentucky", 70, [{ name: "Other Player", pts: 2, fgm: 1, fga: 1 }]));
  });
  const wk = app.get("computeWeek")(settings, roster("mw", [{ name: "Test Guard", pos: "G", team: "Duke", conf: "ACC", prot: false }]), games);
  const p = wk.mw.players[0];
  assert.equal(p.gp, 4);
  assert.equal(p.extra.length, 1);
  assert.equal(p.fp, 4 * (10 + 3));
  assert.equal(wk.mw.fp, 52);
});

test("games outside the week, excluded games and the wrong team's namesake don't count", () => {
  const games = {
    in: game("in", "2026-12-09", side("Duke", 80, [{ name: "Test Guard", pts: 10, fgm: 5, fga: 5 }]), side("Kentucky", 70, [])),
    out: game("out", "2026-12-14", side("Duke", 80, [{ name: "Test Guard", pts: 30, fgm: 15, fga: 15 }]), side("Kentucky", 70, [])),
    off: game("off", "2026-12-10", side("Duke", 80, [{ name: "Test Guard", pts: 30, fgm: 15, fga: 15 }]), side("Kentucky", 70, []), { include: false }),
    twin: game("twin", "2026-12-10", side("Baylor", 90, [{ name: "Test Guard", pts: 40, fgm: 20, fga: 20 }]), side("Texas", 60, [])),
  };
  games.in.teams[1].players = [{ key: "x", ...line({ name: "x" }) }];
  const wk = app.get("computeWeek")(settings, roster("mw", [{ name: "Test Guard", pos: "G", team: "Duke", conf: "ACC", prot: false }]), games);
  const p = wk.mw.players[0];
  assert.equal(p.gp, 1);
  assert.equal(p.fp, 13);
  assert.deepEqual([...p.mismatch], ["Baylor"]);
});
