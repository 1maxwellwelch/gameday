// A synthetic league for the smoke tests: invented players on real schools, invented box scores.
// It is not a league export and holds no real results or personal data.
const PICKS = {
  mw: [["Test Guard One", "G", "Duke", "ACC"], ["Test Guard Two", "G", "Kansas", "B12"], ["Test Forward One", "F", "Purdue", "B10"], ["Test Forward Two", "F", "Kentucky", "SEC"],
    ["Test Center One", "C", "UConn", "BE"], ["Test Guard Three", "G", "Arizona", "B12"], ["Test Forward Three", "F", "Michigan St.", "B10"], ["Test Guard Four", "G", "Auburn", "SEC"]],
  sv: [["Sample Guard One", "G", "North Carolina", "ACC"], ["Sample Guard Two", "G", "Houston", "B12"], ["Sample Forward One", "F", "Illinois", "B10"], ["Sample Forward Two", "F", "Alabama", "SEC"],
    ["Sample Center One", "C", "Marquette", "BE"], ["Sample Guard Three", "G", "Iowa St.", "B12"], ["Sample Forward Three", "F", "Wisconsin", "B10"], ["Sample Guard Four", "G", "Tennessee", "SEC"]],
  pw: [["Mock Guard One", "G", "Virginia", "ACC"], ["Mock Guard Two", "G", "Baylor", "B12"], ["Mock Forward One", "F", "Indiana", "B10"], ["Mock Forward Two", "F", "Florida", "SEC"],
    ["Mock Center One", "C", "Creighton", "BE"], ["Mock Guard Three", "G", "Texas Tech", "B12"], ["Mock Forward Three", "F", "Ohio St.", "B10"], ["Mock Guard Four", "G", "Arkansas", "SEC"]],
};
const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim();
const pick = ([name, pos, team, conf]) => ({ name, pos, team, conf, prot: false });
const line = (name, pts) => ({ name, key: norm(name), min: 30, pts, fgm: Math.floor(pts / 2.5), fga: Math.floor(pts / 2.5) + 5, tpm: 1, tpa: 4, ftm: 2, fta: 3, oreb: 1, dreb: 4, ast: 3, to: 2, blk: 1, stl: 1, pf: 2 });

function games(weekStart) {
  const out = {}; let n = 0;
  Object.values(PICKS).flat().forEach(([name, , team], i) => {
    const date = new Date(weekStart + "T12:00:00Z"); date.setUTCDate(date.getUTCDate() + (i % 5)); const d = date.toISOString().slice(0, 10);
    const id = `fx${++n}`, pts = 8 + (i * 7) % 23, win = i % 3 !== 0;
    const a = { team, total: win ? 80 : 70, players: [line(name, pts)] }, b = { team: "Fixture Opponent", total: win ? 70 : 80, players: [line("Opponent Player " + n, 10)] };
    a.result = win ? "W" : "L"; b.result = win ? "L" : "W"; a.opp = b.team; b.opp = a.team;
    out["games/" + id] = { date: d, teams: [a, b], source: "espn", espnId: "f" + n, pk: [a.players[0].key, b.players[0].key] };
  });
  return out;
}

export function leagueFixture({ week = 6, weekStart = "2026-12-07", owner = false } = {}) {
  const rosters = Object.fromEntries(Object.entries(PICKS).map(([m, ps]) => [m, ps.map(pick)]));
  const hist = {};
  for (let w = 1; w < week; w++) hist[w] = { week: w, scores: { mw: 200 + w * 3, sv: 210 + w, pw: 190 + w * 5 }, places: { mw: 2, sv: 1, pw: 3 }, rosters, seventy: [], endedAt: 1 };
  return {
    user: { uid: "test-uid", email: owner ? "owner@example.test" : "manager@example.test", name: "Test Manager", owner },
    docs: {
      "league/current": { week, rosters },
      "league/history": { weeks: hist },
      ...games(weekStart),
    },
  };
}
