// Synthetic payloads shaped like ESPN's public scoreboard and summary JSON.
// Players are invented; only the structure mirrors ESPN, so the parsers can be tested offline.
const team = (id, location, conferenceId) => ({ id, location, displayName: location, shortDisplayName: location, abbreviation: location.slice(0, 4).toUpperCase(), ...(conferenceId ? { conferenceId } : {}) });
const comp = ({ id, away, home, state, completed, name, detail, score = ["", ""], neutral = false, tv = [] }) => ({
  id, date: "2026-12-10T02:00Z",
  competitions: [{
    date: "2026-12-10T02:00Z", neutralSite: neutral,
    status: { type: { state, completed, name, shortDetail: detail } },
    broadcasts: tv.length ? [{ names: tv }] : [],
    competitors: [
      { homeAway: "home", team: home, score: score[1] },
      { homeAway: "away", team: away, score: score[0] },
    ],
  }],
});

export const scoreboard = {
  events: [
    comp({ id: "9001", away: team("150", "Duke", "2"), home: team("96", "Kentucky", "23"), state: "post", completed: true, name: "STATUS_FINAL", detail: "Final", score: ["80", "70"], tv: ["ESPN"] }),
    comp({ id: "9002", away: team("2", "Auburn", "23"), home: team("2509", "Purdue", "7"), state: "in", completed: false, name: "STATUS_IN_PROGRESS", detail: "8:12 - 2nd Half", score: ["41", "44"] }),
    comp({ id: "9003", away: team("41", "UConn", "4"), home: team("2305", "Kansas", "8"), state: "post", completed: true, name: "STATUS_FINAL", detail: "Final/OT", score: ["91", "88"], neutral: true }),
    comp({ id: "9004", away: team("12", "Arizona", "8"), home: team("26", "UCLA", "7"), state: "post", completed: false, name: "STATUS_CANCELED", detail: "Canceled" }),
    comp({ id: "9005", away: team("99999", "Test Tech College"), home: team("99998", "Another Test College"), state: "post", completed: true, name: "STATUS_FINAL", detail: "Final", score: ["60", "50"] }),
  ],
};

const KEYS = ["minutes", "fieldGoalsMade-fieldGoalsAttempted", "threePointFieldGoalsMade-threePointFieldGoalsAttempted", "freeThrowsMade-freeThrowsAttempted",
  "offensiveRebounds", "defensiveRebounds", "rebounds", "assists", "steals", "blocks", "turnovers", "fouls", "points"];
const ath = (id, displayName, stats) => ({ athlete: { id, displayName }, stats });
export const boxBlock = {
  keys: KEYS,
  athletes: [
    ath("1", "Test Guard", ["34", "7-15", "2-5", "4-6", "3", "5", "8", "4", "2", "1", "3", "2", "20"]),
    ath("2", "Bench Forward", ["12", "1-2", "0-0", "0-0", "1", "2", "3", "0", "0", "0", "1", "4", "2"]),
    ath("3", "Did Not Play", []),
    ath("4", "Listed Zero", ["0", "0-0", "0-0", "0-0", "0", "0", "0", "0", "0", "0", "0", "0", "0"]),
  ],
};
// an older payload shape: total rebounds only, no defensive split
export const boxBlockNoDreb = {
  keys: ["minutes", "points", "fieldGoalsMade-fieldGoalsAttempted", "threePointFieldGoalsMade-threePointFieldGoalsAttempted", "freeThrowsMade-freeThrowsAttempted", "rebounds", "offensiveRebounds", "assists", "turnovers", "blocks", "steals", "fouls"],
  athletes: [ath("5", "Old Shape", ["30", "15", "6-10", "1-3", "2-2", "9", "2", "3", "1", "0", "1", "2"])],
};
