/* ===================== Fantasy CBB — scraper.js =====================
   EVERY outside-data read in the app lives in this file; index.html only calls it.
   Loaded by index.html BEFORE the app script, as a classic script, so its top-level
   names are shared globals. Rules:
   - Top level here may only define things (no calls into index.html at load time).
     App helpers (resolveTeam, normName, STAT_FIELDS, round2, S1_ALIAS, NW_SKIP, teamLook,
     useState/useEffect/useRef, html …) are used only inside functions, at call time.
   - Don't rename anything listed below without changing its callers in index.html.
   Sections:
     1. Browser plumbing (EB / ebCall / ebFetch / ebJson) — the built-in browser, one tab
     2. ESPN box scores + live scoring parsers (espnPlan, espnPlayers, espnBox, rawFromSides)
     3. NBA alumni (nbaRefresh, NBA_TEAMS)
     4. News, AP poll, College Poll Tracker, RotoWire injuries (newsPass, nwArticle …)
     5. Sync engine hook (useEspnSync) — schedule + db writes for 1–4
     6. KenPom (bbKpPage, bbKpFF, scrapeKenPom)
     7. My board matchups: BPI, Vegas lines, ESPN news/injuries/team ids, opponents (bbFetchMore, bbFetchExtras)
   Called from index.html: useEspnSync, nbaRefresh (via engine), nwArticle (news reader),
   bbFetchMore, bbFetchExtras, scrapeKenPom, plus shared helpers espnKp, ESPN_TO_KP, ESPN_B,
   isoLocal, ymd, sleep, LIVE_STALE_MS, EB_HARD, NW_W_NAMES, nwTeam, nwKey, nwDec.
   ===================================================================== */

/* ==== ESPN auto-sync + live scoring (v125) ====
   Runs only on the owner's page in the Claude desktop app. It reads ESPN's public JSON through the app's
   built-in browser (host:claude_browser: preview_start / navigate / get_page_text). No Claude usage.
   - finals are saved as official the moment ESPN marks them final ("final is final"); the 2 AM file stays a backup
   - live box scores for rostered players' games go to db doc sync/live (everyone sees them; provisional)
   - stat corrections re-checked for the last 2 days of the current week (never after End Week)
   - games vs non-D1 schools count (Max, Nov 7 2026) */
const ESPN_B = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/";
const ESPN_POWER_GROUPS = ["2", "4", "7", "8", "21", "23"]; // ACC, Big East, Big Ten, Big 12, Pac-12, SEC
const ESPN_TO_KP = { "Miami": "Miami FL", "Miami (FL)": "Miami FL", "Miami (OH)": "Miami OH", "NC State": "N.C. State", "Pitt": "Pittsburgh", "UConn": "Connecticut", "Ole Miss": "Mississippi", "Southern California": "USC", "Cal": "California", "Hawai'i": "Hawaii", "App State": "Appalachian St.", "UL Monroe": "Louisiana Monroe", "UMass": "Massachusetts" };
const SYNC_HOST = "host:claude_browser";
const LIVE_STALE_MS = 10 * 60e3;
const espnKp = t => { const loc = (t && (t.location || t.shortDisplayName || t.displayName)) || ""; if (ESPN_TO_KP[loc]) return ESPN_TO_KP[loc]; return loc.endsWith(" State") ? loc.slice(0, -6) + " St." : loc; };
const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
const ymd = iso => iso.replace(/-/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** a game against a school outside D1 (no ESPN conference, or not in the app's D1 list) is an exhibition */
function espnExhibition(comp) { return (comp.competitors || []).every(c => { const t = c.team || {}; return !t.conferenceId || !resolveTeam(espnKp(t)); }); } // v189 (Max): games vs non-D1 schools count fully; only skip a game with no D1 team at all
function espnNonD1(comp) { return (comp.competitors || []).some(c => { const t = c.team || {}; return !t.conferenceId || !resolveTeam(espnKp(t)); }); }

/** ESPN moved a game: forget the same matchup on other days within 3 (Max, Jan 1 2027: Utah State vs Westminster stayed on Dec 31 and didn't count) */
function dropMoved(list, date, a, b) {
  const pair = [a, b].sort().join("|"), t = Date.parse(date + "T12:00:00Z");
  Object.entries(list).forEach(([k, v]) => { if (v && v.date !== date && [v.a, v.b].sort().join("|") === pair && Math.abs(Date.parse(v.date + "T12:00:00Z") - t) <= 3 * 864e5) delete list[k]; });
}

/* ---- the built-in browser, one tab, one call at a time ---- */
/* v306 (Max: why so many tabs): every window and every reload used to open its own browser tab; the tab id is kept per browser now, so they all reuse one */
const EB = { mcp: undefined, tab: (() => { try { return localStorage.getItem("cbb-eb-tab") || null; } catch (e) { return null; } })(), q: Promise.resolve() };
const ebTab = v => { EB.tab = v || null; try { if (v) localStorage.setItem("cbb-eb-tab", v); else localStorage.removeItem("cbb-eb-tab"); } catch (e) { } };
const EB_HARD = /^(no_mcp|server_not_connected|approval_required|not_in_manifest|cancelled|blocked_by_policy|needs_reauth|rate_limited)$/;
// v247: a saved tab id the app no longer lets this page drive ('can't navigate that tab ... use preview_start') is a stale tab, not a hard stop
const ebNotOurs = e => !!e && /navigate that tab|preview_start instead/i.test(e.message || "");
function ebTextOf(r) { if (!r) return ""; if (typeof r.payload === "string") return r.payload; const c = (r.content || []).filter(b => b && b.type === "text").map(b => b.text).join("\n"); return c || (r.payload != null ? JSON.stringify(r.payload) : ""); }
const EB_GAP = 1100; // the app limits how fast a page can use its browser: pace every call, back off on a limit
async function ebCall(tool, input) {
  if (EB.mcp === undefined) EB.mcp = window.claude && window.claude.use ? await window.claude.use("mcp") : null;
  if (!EB.mcp) throw { code: "no_mcp" };
  const wait = Math.max((EB.last || 0) + EB_GAP, EB.cool || 0) - Date.now(); if (wait > 0) await sleep(wait);
  EB.last = Date.now();
  try { return ebTextOf(await EB.mcp.callTool(SYNC_HOST, tool, input, { cache: false })); }
  catch (e) { if (e && (e.code === "rate_limited" || /rate limit/i.test(e.message || ""))) { EB.cool = Date.now() + Math.max(60e3, e.retryAfterMs || 0); throw { code: "rate_limited", message: e.message || "" }; } throw e; }
}
/** load url in the sync tab and return its JSON text (null when the page didn't load) */
function ebFetch(url, maxChars, opt) { // opt.text (v199): any page (RSS, news pages), not only JSON; redirects allowed
  const job = EB.q.then(async () => {
    const u = url + (url.includes("?") ? "&" : "?") + "_cbb=" + Date.now(); // a fresh URL every time, so a stale page is never read back
    let opened = false, fresh = false;
    // reuse this page's tab; if it's gone (closed, pane closed, app restarted) open a fresh one
    if (EB.tab) { try { await ebCall("navigate", { url: u, tabId: EB.tab }); opened = true; } catch (e) { if (e && EB_HARD.test(e.code || "") && !ebNotOurs(e)) throw e; ebTab(null); } }
    if (!opened) { let t; try { t = await ebCall("preview_start", { url: u }); }
      catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; t = await ebCall("navigate", { url: u }); } // v306: preview_start can refuse ('could not run on this page'); load in the pane's front tab instead
      const m = /tabId[\s:"']+([A-Za-z0-9_-]+)/.exec(t); ebTab(m ? m[1] : null); }
    for (let i = 0; i < 4; i++) {
      await sleep(i ? 600 * i : 600); // let the page load before reading it
      let t; try { t = await ebCall("get_page_text", EB.tab ? { tabId: EB.tab, max_chars: maxChars } : { max_chars: maxChars }); } catch (e) {
        if (e && EB_HARD.test(e.code || "")) throw e;
        if (!fresh) { fresh = true; // v307 (Max: all the RotoWire tabs): a slow/failed read used to open a brand-new tab every time; reload the same tab instead
          if (EB.tab) { try { await ebCall("navigate", { url: u, tabId: EB.tab }); continue; } catch (e2) { if (e2 && EB_HARD.test(e2.code || "") && !ebNotOurs(e2)) throw e2; ebTab(null); } }
          const t2 = await ebCall("preview_start", { url: u }); const m2 = /tabId[\s:"']+([A-Za-z0-9_-]+)/.exec(t2); ebTab(m2 ? m2[1] : null); continue; }
        throw { code: "tab", message: (e && (e.message || e.code)) || "tab" }; } // keep the tab id: the next read reuses it rather than opening another
      const um = /URL:\s*(\S+)/.exec(t); if (um && !um[1].includes("_cbb=" + u.split("_cbb=")[1]) && !(opt && opt.text && um[1] !== EB.prevUrl)) continue; // previous page still showing (a text page may redirect)
      let body = t; const k = body.indexOf("\n---\n"); if (k >= 0) body = body.slice(k + 5);
      body = body.split(/\n\s*\n(?:Tab Context:|\[truncated)/)[0].trim();
      if (opt && opt.text ? body.length > 80 : body[0] === "{") { EB.prevUrl = um ? um[1] : ""; return body; }
    }
    return null;
  });
  EB.q = job.catch(() => {});
  return job;
}
async function ebJson(url, maxChars) { const t = await ebFetch(url, maxChars || 3000000); if (!t) return null; try { return JSON.parse(t); } catch (e) { return null; } }

/* ---- parsers (same rules as scripts/fetch_boxscores.py) ---- */
function espnPlan(sb, date) {
  return ((sb && sb.events) || []).map(ev => {
    const comp = (ev.competitions || [])[0] || {}; const cs = comp.competitors || [];
    if (cs.length !== 2) return null;
    const home = cs.find(c => c.homeAway === "home") || cs[1], away = home === cs[0] ? cs[1] : cs[0];
    const st = ((comp.status || ev.status || {}).type) || {};
    const tv = []; (comp.broadcasts || []).forEach(b => (b.names || []).forEach(n => n && !tv.includes(n) && tv.push(n))); (comp.geoBroadcasts || []).forEach(g => { const n = (g.media || {}).shortName; if (n && !tv.includes(n)) tv.push(n); });
    return { id: String(ev.id), date, tip: comp.timeValid === false ? 0 : Date.parse(ev.date || comp.date || "") || 0,
      a: espnKp(away.team), b: espnKp(home.team), ids: [String((away.team || {}).id), String((home.team || {}).id)],
      state: st.state || "pre", done: !!st.completed, sname: st.name || "", detail: st.shortDetail || st.detail || "",
      exh: espnExhibition(comp), nd: espnNonD1(comp), tv: tv.slice(0, 4), neutral: !!comp.neutralSite, sc: (away.score || "") + "-" + (home.score || ""), pw: cs.some(c => ESPN_POWER_GROUPS.includes(String((c.team || {}).conferenceId || ""))) || [espnKp(away.team), espnKp(home.team)].some(n => !!POWER_COLORS[(resolveTeam(n) || {}).name]) };
  }).filter(Boolean);
}
function espnMadeAtt(v) { const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(String(v || "")); return m ? [+m[1], +m[2]] : [0, 0]; }
function espnPlayers(block) {
  const keys = block.keys || [], ix = {}; keys.forEach((k, i) => (ix[k] = i));
  const pick = (s, k) => (ix[k] != null && ix[k] < s.length ? s[ix[k]] : null), n = v => { const x = parseInt(v, 10); return isNaN(x) ? 0 : x; };
  return (block.athletes || []).map(a => {
    const s = a.stats || []; const name = String(((a.athlete || {}).displayName) || "").trim(); if (!s.length || !name) return null;
    const [fgm, fga] = espnMadeAtt(pick(s, "fieldGoalsMade-fieldGoalsAttempted")), [tpm, tpa] = espnMadeAtt(pick(s, "threePointFieldGoalsMade-threePointFieldGoalsAttempted")), [ftm, fta] = espnMadeAtt(pick(s, "freeThrowsMade-freeThrowsAttempted"));
    const reb = n(pick(s, "rebounds")), oreb = n(pick(s, "offensiveRebounds")), dr = pick(s, "defensiveRebounds");
    const p = { name, min: n(pick(s, "minutes")), pts: n(pick(s, "points")), fgm, fga, tpm, tpa, ftm, fta, oreb, dreb: dr != null ? n(dr) : Math.max(0, reb - oreb), ast: n(pick(s, "assists")), to: n(pick(s, "turnovers")), blk: n(pick(s, "blocks")), stl: n(pick(s, "steals")), pf: n(pick(s, "fouls")) };
    if (!p.min && !["pts", "fga", "fta", "oreb", "dreb", "ast", "to", "blk", "stl", "pf"].some(k => p[k])) return null; // listed, never got in
    const id = (a.athlete || {}).id; if (id) p.eid = String(id);
    return p;
  }).filter(Boolean);
}
/** read only the box score: it's the first key of ESPN's summary, so the rest (play-by-play etc.) is cut off */
async function espnBox(ev) {
  for (const max of [60000, 160000, 3000000]) {
    const t = await ebFetch(ESPN_B + "summary?event=" + ev.id, max); if (!t) return null;
    const i = t.indexOf(',"format":'); let box = null;
    try { box = JSON.parse(i > 0 ? t.slice(0, i) + "}" : t).boxscore; } catch (e) { continue; }
    const byId = {}; ((box && box.players) || []).forEach(b => { const tid = String((b.team || {}).id); if (b.statistics && b.statistics[0]) byId[tid] = { team: b.team, players: espnPlayers(b.statistics[0]) }; });
    const sides = ev.ids.map((tid, k) => { const x = byId[tid]; return x ? { team: k ? ev.b : ev.a, espn: { id: tid, location: (x.team || {}).location, shortDisplayName: (x.team || {}).shortDisplayName, displayName: (x.team || {}).displayName, abbreviation: (x.team || {}).abbreviation }, home: k === 1, players: x.players } : null; });
    if (sides.some(s => !s || !s.players.length)) return null;
    sides.forEach(s => (s.total = s.players.reduce((a, p) => a + p.pts, 0)));
    return sides;
  }
  return null;
}
/* v: Gamecast (Max, from his dad's game-day board): one game's whole ESPN summary, trimmed to what the Gamecast page draws.
   Box score, every play (clock, score, shot spot, who), linescore, venue / event. No odds, no win probability, no ESPN photos. */
async function espnGamecast(id) {
  const s = await ebJson(ESPN_B + "summary?event=" + id, 4000000); if (!s || !s.header) return null;
  const comp = (s.header.competitions || [])[0] || {}, st = comp.status || {}, ty = st.type || {};
  const teams = (comp.competitors || []).map(c => { const t = c.team || {}; return { id: String(t.id || ""), name: espnKp(t), abbr: t.abbreviation || "", color: t.color || "", alt: t.alternateColor || "", ha: c.homeAway || "", score: +c.score || 0,
    ls: (c.linescores || []).map(l => String(l.displayValue != null ? l.displayValue : l.value != null ? l.value : "")), rank: +((c.curatedRank || {}).current || c.rank || 0) || 0, rec: (((c.record || c.records || [])[0]) || {}).summary || "" }; });
  if (teams.length !== 2) return null;
  const plays = (s.plays || []).map(p => { const c = p.coordinate || null, ok = c && Math.abs(c.x) < 1000 && Math.abs(c.y) < 1000;
    return { id: String(p.id || ""), ty: (p.type || {}).text || "", tx: p.text || "", cl: (p.clock || {}).displayValue || "", pe: (p.period || {}).number || 0, sc: p.scoringPlay ? 1 : 0, sh: p.shootingPlay ? 1 : 0, v: +p.scoreValue || 0,
      t: String((p.team || {}).id || ""), x: ok ? c.x : null, y: ok ? c.y : null, a: String((((p.participants || [])[0] || {}).athlete || {}).id || ""), as: +p.awayScore || 0, hs: +p.homeScore || 0 }; });
  const box = ((s.boxscore || {}).players || []).map(b => { const blk = (b.statistics || [])[0]; if (!blk) return null; const meta = {};
    (blk.athletes || []).forEach(a => { const x = a.athlete || {}; if (x.id) meta[x.id] = { st: a.starter ? 1 : 0, j: x.jersey || "", pos: (x.position || {}).abbreviation || "", sn: x.shortName || "" }; });
    return { t: String((b.team || {}).id || ""), players: espnPlayers(blk).map(p => ({ ...p, ...(meta[p.eid] || {}) })) }; }).filter(Boolean);
  const tstat = ((s.boxscore || {}).teams || []).map(b => { const g = k => ((b.statistics || []).find(x => x.label === k) || {}).displayValue || ""; return { t: String((b.team || {}).id || ""), fg: g("FG"), tp: g("3PT"), ft: g("FT") }; });
  const v = (s.gameInfo || {}).venue || {}, ad = v.address || {};
  const tv = []; (comp.broadcasts || []).forEach(b => { const n = (b.media || {}).shortName; if (n && !tv.includes(n)) tv.push(n); });
  return { id: String(id), at: Date.now(), date: comp.date || "", st: { state: ty.state || "pre", name: ty.name || "", detail: ty.shortDetail || ty.detail || "", clock: st.displayClock || "", period: st.period || 0, done: !!ty.completed },
    teams, plays, box, tstat, neutral: !!comp.neutralSite, note: s.header.gameNote || "", venue: v.fullName || "", city: [ad.city, ad.state].filter(Boolean).join(", "), tv };
}
const DEAD_STATUS = /POSTPONED|CANCELED|CANCELLED|FORFEIT|SUSPENDED|DELAYED/;
/** the raw file-format game (what fetch_boxscores.py writes) */
const rawFromSides = (ev, sides) => ({ espnId: ev.id, date: ev.date, score: { a: sides[0].team, aPts: sides[0].total, b: sides[1].team, bPts: sides[1].total }, teams: sides.map(s => ({ team: s.team, espn: s.espn, total: s.total, home: s.home, players: s.players })) });
const statSig = g => (g.teams || []).map(t => t.total + ":" + (t.players || []).map(p => STAT_FIELDS.map(k => p[k] || 0).join(",")).join(";")).join("|");

/* ---- 70 Club alumni in the NBA: ESPN search → athlete (team) → overview (season averages); twice a day ---- */
const NBA_A = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/";
async function nbaRefresh(db, names, prev) {
  // v189: where did last season's players go? NBA (team + averages), G League, or another college (ESPN search league slug)
  try { const f = await db.doc("league/nba").get(); if (f.exists) prev = f.data(); } catch (e) { if (!prev) return; } // v193: never start from an empty map (a fresh page had wiped it to 30 names)
  const out = { ...((prev && prev.p) || {}) }, now = Date.now(); let left = 30, more = false;
  for (const n of names) {
    const k = normName(n), o = out[k] || {};
    if ((o.none || o.lg || o.ncaa) && now - (o.at || 0) < 7 * 864e5) continue;
    if (o.at && now - o.at < 11 * 3600e3) continue;
    if (left-- <= 0) { more = true; break; }
    let id = o.team ? o.id : null, sub = "";
    if (!id) {
      const qn = S1_ALIAS[k] || n, qk = normName(qn);
      const t = await ebFetch("https://site.web.api.espn.com/apis/search/v2?query=" + encodeURIComponent(qn) + "&limit=10&type=player", 40000); const hits = [];
      try { (JSON.parse(t || "{}").results || []).forEach(r => (r.contents || []).forEach(c => { if (normName(c.displayName) === qk) hits.push(c); })); } catch (e) { }
      const f = sl => hits.find(c => c.defaultLeagueSlug === sl), nba = f("nba"), gl = f("nba-development"), col = f("mens-college-basketball");
      if (nba) { const m = /a:(\d+)/.exec(nba.uid || ""); id = m && m[1]; sub = nba.subtitle || ""; }
      let colOn = false; // v193: ESPN search keeps a finished senior's old school; only an active college athlete counts as a transfer
      if (!nba && !gl && col) { const cm = /a:(\d+)/.exec(col.uid || ""); const ca = cm ? (await ebFetch("https://site.web.api.espn.com/apis/common/v3/sports/basketball/mens-college-basketball/athletes/" + cm[1], 16000)) || "" : ""; colOn = /"active":true/.test(ca); }
      if (!id) { out[k] = gl ? { lg: "G", at: now } : colOn ? { ncaa: col.subtitle || "", at: now } : { none: true, at: now }; continue; }
    }
    const a = (await ebFetch(NBA_A + id, 16000)) || "", ti = a.indexOf('"team":{'); let team = null;
    if (ti >= 0) { const x = a.slice(ti, ti + 800), g = re => (re.exec(x) || [])[1] || ""; team = { id: g(/"id":"(\d+)"/), ab: g(/"abbreviation":"([^"]+)"/), name: g(/"displayName":"([^"]+)"/), color: g(/"color":"([0-9a-fA-F]{6})"/) }; if (!team.name) team = null; }
    if (!team && (sub || (o.team && o.team.name))) { const nm = sub || o.team.name, ab = Object.keys(NBA_TEAMS).find(x => NBA_TEAMS[x][0] === nm) || (o.team && o.team.ab) || ""; team = { id: "", ab, name: nm, color: (NBA_TEAMS[ab] || [])[1] || (o.team && o.team.color) || "333333" }; }
    const ov = (await ebFetch(NBA_A + id + "/overview", 5000)) || "", nm = /"names":\[([^\]]*)\]/.exec(ov), rs = /"displayName":"Regular Season","stats":\[([^\]]*)\]/.exec(ov), st = {};
    try { if (nm && rs) { const ks = JSON.parse("[" + nm[1] + "]"), vs = JSON.parse("[" + rs[1] + "]"); ks.forEach((q, i) => (st[q] = parseFloat(vs[i]) || 0)); } } catch (e) { }
    out[k] = { id, at: now, team, gp: st.gamesPlayed || 0, min: st.avgMinutes || 0, pts: st.avgPoints || 0, reb: st.avgRebounds || 0, ast: st.avgAssists || 0, stl: st.avgSteals || 0, blk: st.avgBlocks || 0, to: st.avgTurnovers || 0, fg: st.fieldGoalPct || 0 };
  }
  await db.doc("league/nba").set({ at: more ? (prev && prev.at) || 0 : now, p: out }); // unfinished: the next hourly try picks up where this stopped
}
/* ESPN abbreviation → [team name, color] (fallback when an athlete page has no team) */
const NBA_TEAMS = { ATL: ["Atlanta Hawks", "c8102e"], BOS: ["Boston Celtics", "008348"], BKN: ["Brooklyn Nets", "000000"], CHA: ["Charlotte Hornets", "008ca8"], CHI: ["Chicago Bulls", "ce1141"], CLE: ["Cleveland Cavaliers", "860038"], DAL: ["Dallas Mavericks", "0064b1"], DEN: ["Denver Nuggets", "0e2240"], DET: ["Detroit Pistons", "1d428a"], GS: ["Golden State Warriors", "fdb927"], HOU: ["Houston Rockets", "ce0e2d"], IND: ["Indiana Pacers", "0c2340"], LAC: ["LA Clippers", "12173f"], LAL: ["Los Angeles Lakers", "552583"], MEM: ["Memphis Grizzlies", "5d76a9"], MIA: ["Miami Heat", "98002e"], MIL: ["Milwaukee Bucks", "00471b"], MIN: ["Minnesota Timberwolves", "266092"], NO: ["New Orleans Pelicans", "0a2240"], NY: ["New York Knicks", "1d428a"], OKC: ["Oklahoma City Thunder", "007ac1"], ORL: ["Orlando Magic", "0150b5"], PHI: ["Philadelphia 76ers", "1d428a"], PHX: ["Phoenix Suns", "29127a"], POR: ["Portland Trail Blazers", "e03a3e"], SAC: ["Sacramento Kings", "5a2d81"], SA: ["San Antonio Spurs", "000000"], TOR: ["Toronto Raptors", "d91244"], UTAH: ["Utah Jazz", "4e008e"], WSH: ["Washington Wizards", "e31837"] };
/* ==== News (v199): CBB headlines (ESPN, CBS Sports, Yahoo Sports), AP/Coaches polls (+ College Poll Tracker voter
   spread), injuries. The owner's page reads them through the desktop app's browser like the scores; no Claude usage.
   db: news/feed {at, items}, news/polls {at, polls, cpt}, news/inj {at, p}, news/a_<id> (reader text) ---- */
const NEWS_RSS = [["espn", "https://www.espn.com/espn/rss/ncb/news"], ["cbs", "https://www.cbssports.com/rss/headlines/college-basketball/"], ["yahoo", "https://sports.yahoo.com/college-basketball/rss/"]];
const CPT_URL = "https://www.collegepolltracker.com/basketball/", AP_URL = "https://apnews.com/hub/ap-top-25-college-basketball-poll";
const nwHash = s => { let h = 5381; s = String(s || ""); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const nwDec = s => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&hellip;/g, "…").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const nwKey = h => normName(h).slice(0, 70);
/** html (feed body / ESPN story) → paragraphs */
function nwParas(h) {
  const t = String(h || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<(figcaption|script|style|aside)[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|h\d|li|blockquote|div)>|<br\s*\/?>/gi, "\n\n");
  return t.split(/\n\s*\n/).map(nwDec).filter(p => p.length > 1 && !/^(Getty Images|Associated Press|AP Photo)/i.test(p)).slice(0, 90);
}
/** a news page read with get_page_text → paragraphs (drops bylines, timestamps, captions, share rows) */
function nwPageParas(t, it) {
  const hk = nwKey(it.h);
  return String(t || "").split(/\n+/).map(s => s.replace(/\s+/g, " ").trim()).filter(p => p && nwKey(p) !== hk
    && !/^(By |Getty Images|Imagn|USA TODAY|Associated Press|AP Photo|Advertisement|ADVERTISEMENT|Share|Read more|Watch|Listen|Subscribe|Sign up|•$|\d+\s*(min|mins|hr|hrs|hour|hours|day|days)\s*(read|ago)$)/i.test(p)
    && !(p.length < 60 && !/[.!?"”’]$/.test(p))).slice(0, 90);
}
/** RSS as the browser shows it (XML tree as text) */
/** v233 (Max): never women's college basketball news */
const NW_W_NAMES = /\b(juju watkins|saniyah hall|sarah strong|azzi fudd|hannah hidalgo|lauren betts|kiki rice|mikaylah williams|flau'?jae|olivia miles|madison booker|ta'?niya latson|awa fam|aaliyah chavez|joyce edwards|raven johnson|ayoka lee|audi crooks|kate koval|jada williams|caitlin clark|paige bueckers|cameron brink|dawn staley|geno auriemma|kim mulkey|kara lawson|lindsay gottlieb|vic schaefer|wes moore|teri moren|cori close|niele ivey|shea ralph|jan jensen|lisa bluder|tara vanderveer|adia barnes|joni taylor|katie meier|mark campbell|courtney banghart|kenny brooks|dana rettke)\b/i;
const nwWomen = x => { const hd = (x.h || "") + " " + (x.d || ""), bd = x.b || "";
  return /women|\/ncw\/|wcbb|wbb\b|womens/i.test((x.u || "") + " " + hd) || /\b(wnba|lady\s+[a-z]+|w-?bb|unrivaled|she|her|hers|herself)\b/i.test(hd) || NW_W_NAMES.test(hd + " " + bd)
    || (bd && ((bd.match(/\b(she|her|hers|herself)\b/gi) || []).length >= 2 || /\bwomen'?s\b|\bwnba\b|\blady\s+[a-z]+/i.test(bd))); };
function nwRss(text, src) {
  const out = [], re = /<item>([\s\S]*?)<\/item/g; let m;
  const tag = (x, t) => { const r = new RegExp("<" + t + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + t + ">").exec(x); return r ? r[1] : ""; };
  while ((m = re.exec(text))) {
    const x = m[1], u = nwDec(tag(x, "link")); if (!/^https?:/.test(u)) continue;
    if (src === "cbs" && !/\/college-basketball\//.test(u)) continue;
    if (src === "espn" && !/mens-college-basketball|\/ncb\//.test(u)) continue;
    const img = (/<(?:enclosure|media:content|media:thumbnail)[^>]*url="([^"]+)"/.exec(x) || /<img[^>]*src="([^"]+)"/.exec(x) || [])[1] || "";
    const body = tag(x, "content:encoded"), h = nwDec(tag(x, "title")); if (!h) continue;
    const em = src === "espn" ? /\/id\/(\d+)/.exec(u) : null;
    if (nwWomen({ u, h, d: nwDec(tag(x, "description")), b: body ? nwDec(body) : "" })) continue;
    out.push({ id: em ? "espn-" + em[1] : src + "-" + nwHash(u), eid: em ? em[1] : undefined, src, h, d: nwDec(tag(x, "description")).slice(0, 260), at: Date.parse(nwDec(tag(x, "pubDate"))) || 0, u, img: img.replace(/&amp;/g, "&"), by: nwDec(tag(x, "dc:creator")), body: body ? nwParas(body) : null });
  }
  return out;
}
const nwTeam = s => { s = String(s || "").trim(); const ci = Object.keys(ESPN_TO_KP).find(k => k.toLowerCase() === s.toLowerCase()); const c = [ci ? ESPN_TO_KP[ci] : "", s, ESPN_TO_KP[s], s.replace(/ State$/, " St."), s.replace(/\s*\(FL\)/, " FL").replace(/\s*\(OH\)/, " OH"), s.replace(/^St\. /, "Saint ")].filter(Boolean); for (const x of c) { const r = resolveTeam(x); if (r) return r.name; } return s; };
function nwPoll(r) {
  if (!r || !(r.ranks || []).length) return null;
  const row = x => { const t = x.team || {}; return { r: x.current || 0, pv: x.previous || 0, pts: x.points || 0, fv: x.firstPlaceVotes || 0, t: nwTeam(espnKp(t)), tid: String(t.id || ""), rec: x.recordSummary || "" }; };
  return { type: r.type || "", name: r.shortName || r.name || "", label: (r.occurrence || {}).displayValue || "", date: r.date || "", ranks: r.ranks.map(row), others: (r.others || []).map(row), drop: (r.droppedOut || []).map(row) };
}
/** College Poll Tracker: each AP team's highest and lowest ballot, and its next game */
function nwCpt(t) {
  // v219: the whole AP poll from College Poll Tracker (it posts Monday's poll before ESPN does)
  const L = String(t || "").split("\n").map(s => s.trim()), lab = (L.find(s => /AP Poll \(/.test(s)) || "").replace(/\s+/g, " "), rows = {}, ranks = [], others = [];
  const oi = L.findIndex(s => /^Others Receiving Votes/i.test(s));
  for (let i = 2; i < L.length; i++) {
    if (!/^Previous:/.test(L[i])) continue;
    const tl = L[i - 2] || "", fv = +((/\((\d+)\)$/.exec(tl) || [])[1] || 0), team = tl.replace(/\s*\(\d+\)$/, ""), rec = /^\d+-\d+$/.test(L[i - 1] || "") ? L[i - 1] : "";
    const rk = /^\d+$/.test(L[i - 3] || "") ? +L[i - 3] : 0, pv = +((/^Previous:\s*(\d+)/.exec(L[i]) || [])[1] || 0);
    const hi = /^High:\s*(\S+)\s*-\s*(.+)$/.exec(L[i + 1] || ""), lo = /^Low:\s*(\S+)\s*-\s*(.+)$/.exec(L[i + 2] || ""), nx = /^Next:\s*(.+)$/.exec(L[i + 3] || "");
    let pts = 0; for (let j = i + 4; j < Math.min(L.length, i + 8); j++) if (/^\d+$/.test(L[j]) && /^Points$/i.test(L[j + 1] || "")) { pts = +L[j]; break; }
    if (!team) continue; const tn = nwTeam(team);
    rows[tn] = { hi: hi ? [hi[1], hi[2]] : null, lo: lo ? [lo[1], lo[2]] : null, nx: nx ? nx[1] : "" };
    const row = { r: rk, pv, pts, fv, t: tn, tid: "", rec };
    if (oi >= 0 && i > oi) others.push(row); else if (rk && rk <= 25) ranks.push(row);
  }
  const dm = /\(([A-Za-z]{3,9} \d{1,2}, \d{4})\)/.exec(lab), wk = (/^(.+?) AP Poll/.exec(lab) || [])[1] || "";
  const poll = ranks.length >= 25 ? { type: "ap", name: "AP Poll", label: /pre/i.test(wk) ? "Preseason" : wk, date: dm ? new Date(dm[1] + " 12:00").toISOString() : "", ranks: ranks.slice(0, 25), others, drop: [], src: "cpt" } : null;
  return Object.keys(rows).length ? { at: Date.now(), label: lab, rows, poll } : null;
}
/** v337 (Max: AP had the poll, the app didn't): AP's own poll page - ranks and records (no points), read the moment AP posts it.
 *  pAp = the poll we already have; it supplies last week's ranks, team ids and the week number (AP numbers its weeks differently from ESPN). */
function nwApHub(t, pAp) {
  const L = String(t || "").split("\n").map(s => s.trim()).filter(Boolean), ranks = [];
  const st = L.findIndex(s => /^THIS WEEK$/i.test(s)), oi = L.findIndex(s => /^OTHERS RECEIVING VOTES/i.test(s));
  for (let i = Math.max(0, st); i < (oi > 0 ? oi : L.length) - 2; i++) {
    if (!/^\d{1,2}$/.test(L[i]) || !/^(\d{1,2}|-)$/.test(L[i + 1])) continue;
    const m = /^(.+?)\s+(\d{1,2}-\d{1,2})$/.exec(L[i + 2]); if (!m || +L[i] !== ranks.length + 1) continue;
    ranks.push({ n: m[1], rec: m[2] }); i += 2;
  }
  if (ranks.length < 25) return null;
  const prev = pAp || { ranks: [], others: [], drop: [] }, pr = {}, tid = {};
  [...(prev.ranks || []), ...(prev.others || []), ...(prev.drop || [])].forEach(x => { if (x.tid) tid[x.t] = x.tid; }); (prev.ranks || []).forEach(x => { pr[x.t] = x.r; });
  const R = ranks.slice(0, 25).map((x, i) => { const t = nwTeam(x.n); return { r: i + 1, pv: pr[t] || 0, pts: 0, fv: 0, t, tid: tid[t] || "", rec: x.rec }; });
  if ((prev.ranks || []).length && R.map(x => x.t).join("|") === prev.ranks.map(x => x.t).join("|")) return null; // still last week's poll
  const ol = oi >= 0 ? (L[oi].replace(/^OTHERS RECEIVING VOTES:?/i, "").trim() || L[oi + 1] || "") : "";
  const others = ol.split(/,\s*/).map(s => /^(.+?)\s+(\d+)$/.exec(s)).filter(Boolean).map(m => { const t = nwTeam(m[1]); return { r: 0, pv: pr[t] || 0, pts: +m[2], fv: 0, t, tid: tid[t] || "", rec: "" }; });
  const n25 = new Set(R.map(x => x.t)), wk = /Week (\d+)/.exec(prev.label || ""), label = wk ? `Week ${+wk[1] + 1}` : /pre/i.test(prev.label || "") ? "Week 2" : "";
  return { type: "ap", name: "AP Poll", label, date: new Date().toISOString(), ranks: R, others, drop: (prev.ranks || []).filter(x => !n25.has(x.t)).map(x => ({ ...x, pv: x.r, r: 0 })), src: "ap" };
}
/** Monday 1 PM Eastern for the week containing d (DST-safe) */
function nwMon1pmET(d) { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); const ymd = x.toLocaleDateString("en-CA");
  for (const off of [-5, -4]) { const t = Date.parse(`${ymd}T${String(13 - off).padStart(2, "0")}:00:00Z`); const h = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date(t)); if (h === 13) return t; }
  return Date.parse(`${ymd}T18:00:00Z`); }
/** reader text for one story: ESPN's story API, else the page itself; cached in news/a_<id> for everyone */
async function nwArticle(db, it) {
  let p = null, by = it.by || "";
  if (it.src === "espn" && it.eid) { const j = await ebJson("https://content.core.api.espn.com/v1/sports/news/" + it.eid, 600000); const hd = j && (j.headlines || [])[0]; if (hd && hd.story) { p = nwParas(hd.story); by = hd.byline || by; } }
  if ((!p || !p.length) && it.u) { const t = await ebFetch(it.u, 90000, { text: true }); if (t) p = nwPageParas(t, it); }
  if (!p || !p.length) return null;
  const doc = { at: Date.now(), id: it.id, by, p };
  if (db) try { await db.doc("news/a_" + it.id).set(doc); } catch (e) { }
  return doc;
}
/** one news step per sync pass: feed every 20 min (hourly on game nights), polls (hourly on Mondays), injuries every 3 h, a few stories' text */
async function newsPass(db, M, live, hot) {
  const now = Date.now(), N = M.nw || (M.nw = {}), soft = e => { if (e && EB_HARD.test(e.code || "")) throw e; };
  if (!N.feedAt || now - N.feedAt > (live ? 60 : 20) * 60e3) {
    N.feedAt = now; let prev = null; try { const f = await db.doc("news/feed").get(); prev = f.exists ? f.data() : null; } catch (e) { }
    const got = []; let ok = 0;
    for (const [src, url] of NEWS_RSS) { try { const t = await ebFetch(url, 900000, { text: true }); if (t && /<item/.test(t)) { got.push(...nwRss(t, src)); ok++; } } catch (e) { soft(e); } }
    if (ok) {
      const keep = new Map(((prev && prev.items) || []).map(x => [x.id, x])), seen = new Set([...keep.values()].map(x => nwKey(x.h)));
      for (const x of got) {
        const { body, ...it } = x; const old = keep.get(it.id);
        if (old) { keep.set(it.id, { ...old, ...it, at: old.at && it.at ? Math.min(old.at, it.at) : old.at || it.at, r: old.r, nr: old.nr }); continue; } // v301: ESPN re-dates edited stories; keep the first date we saw
        const k = nwKey(it.h); if (seen.has(k)) continue; seen.add(k);
        if (body && body.join(" ").length > 300) { try { await db.doc("news/a_" + it.id).set({ at: now, id: it.id, by: it.by, p: body }); it.r = 1; } catch (e) { } }
        keep.set(it.id, it);
      }
      const all = [...keep.values()].sort((a, b) => (b.at || 0) - (a.at || 0)), items = all.filter(x => now - (x.at || now) < 10 * 864e5).slice(0, 150);
      const kept = new Set(items.map(x => x.id));
      for (const x of all) if (!kept.has(x.id) && x.r) { try { await db.doc("news/a_" + x.id).delete(); } catch (e) { } } // old stories' text goes with them
      await db.doc("news/feed").set({ at: now, items }); N.items = items;
    }
  }
  // stories' text ahead of time so everyone can read in the app (league stories first)
  if (N.items && Date.now() - (N.artAt || 0) > 4 * 60e3) {
    N.artAt = Date.now();
    const todo = N.items.filter(x => !x.r && !x.nr && x.kind !== "Media" && x.kind !== "Preview" && x.src !== "yahoo" && !NW_SKIP.test(x.h) && !/top-25-and-1/.test(x.u || "") && now - (x.at || 0) < 3 * 864e5).sort((a, b) => (hot(b) - hot(a)) || ((b.at || 0) - (a.at || 0))).slice(0, live ? 1 : 3);
    let ch = false;
    for (const it of todo) { let d = null; try { d = await nwArticle(db, it); } catch (e) { soft(e); } it[d ? "r" : "nr"] = 1; ch = true; }
    if (ch) try { await db.doc("news/feed").set({ at: N.feedAt || now, items: N.items }); } catch (e) { }
  }
  // AP poll (v219; v337, Max: "check every minute after 1pm e.t. until its out"). From Monday 10 AM local every 20 min; from 1 PM Eastern every minute until the new poll is in.
  // Sources: ESPN, College Poll Tracker, and AP's own page (first, but no points). A poll that only AP had keeps being re-checked every 20 min so ESPN/CPT can fill in points.
  const dt = new Date(), mon = new Date(dt); mon.setHours(10, 0, 0, 0); mon.setDate(mon.getDate() - ((dt.getDay() + 6) % 7)); // this week's Monday, 10 AM local
  if (N.pollHave === undefined) { try { const f = await db.doc("news/polls").get(); const d = f.exists ? f.data() : null; const ap0 = d && (d.polls || []).find(p => /ap/i.test(p.type + " " + p.name)); N.pollHave = ap0 && ap0.date ? Date.parse(ap0.date) : 0; N.pollSrc = (ap0 && ap0.src) || ""; } catch (e) { N.pollHave = 0; } }
  const fresh = N.pollHave >= mon.getTime() - 36 * 3600e3, rush = now >= nwMon1pmET(dt);
  const due = Date.now() >= mon.getTime() && (!fresh ? (!N.pollAt || now - N.pollAt > (rush ? 1 : 20) * 60e3) : (N.pollSrc === "ap" && now - (N.pollAt || 0) > 20 * 60e3));
  if (due) {
    N.pollAt = now; let prev = null; try { const f = await db.doc("news/polls").get(); prev = f.exists ? f.data() : null; } catch (e) { }
    const pAp = ((prev && prev.polls) || []).find(p => /ap/i.test(p.type + " " + p.name)) || null;
    let polls = null, cpt = null, aph = null;
    try { const j = await ebJson(ESPN_B + "rankings", 3000000); if (j && j.rankings) polls = j.rankings.map(nwPoll).filter(Boolean).filter(p => /ap/i.test(p.type + " " + p.name)).slice(0, 1); } catch (e) { soft(e); }
    try { const t = await ebFetch(CPT_URL, 250000, { text: true }); if (t) cpt = nwCpt(t); } catch (e) { soft(e); }
    if (!fresh) try { const t = await ebFetch(AP_URL, 120000, { text: true }); if (t) aph = nwApHub(t, pAp); } catch (e) { soft(e); }
    // this week's poll wins; for the same week prefer ESPN, then CPT (they have points), then AP's page; never go back to an older poll than the one saved
    const wkOf = p => (p && p.date ? Date.parse(p.date) : 0), isNew = p => wkOf(p) >= mon.getTime() - 36 * 3600e3;
    const cands = [(polls || [])[0], cpt && cpt.poll, aph].filter(Boolean);
    let ap = cands.find(isNew) || cands.sort((a, b) => wkOf(b) - wkOf(a))[0] || null;
    if (ap && pAp && (wkOf(pAp) > wkOf(ap) || (isNew(pAp) && !isNew(ap)))) ap = null; // keep what we have
    if (ap && ap.src !== "ap" && pAp && pAp.src === "ap" && isNew(ap) && !ap.label) ap.label = pAp.label;
    if (ap && ap.src === "cpt" && pAp && pAp.label !== ap.label) { const now25 = new Set(ap.ranks.map(x => x.t)); ap.drop = pAp.ranks.filter(x => !now25.has(x.t)).map(x => ({ ...x, pv: x.r })); }
    if (ap && ap.src !== "ap" && pAp && pAp.src === "ap" && isNew(ap)) { const d0 = pAp.drop || []; if (!(ap.drop || []).length && d0.length) ap.drop = d0; }
    const hist = { ...((prev && prev.hist) || {}) };
    if (ap && ap.label) hist[ap.label] = { d: ap.date || "", r: Object.fromEntries(ap.ranks.map(x => [x.t, x.r])) };
    if (ap || cpt) { const { poll, ...cptRows } = cpt || {}; await db.doc("news/polls").set({ at: now, polls: ap ? [ap] : (prev && prev.polls) || [], cpt: cpt ? cptRows : (prev && prev.cpt) || null, hist }); }
    if (ap && ap.date) { N.pollHave = Date.parse(ap.date); N.pollSrc = ap.src || ""; }
  }
  // v341 (Max: My board played through injuries): RotoWire's free report stopped at 5 players, so read Covers' full college report
  // (every team, status, injury, date of the update) every 2 h, hourly on game nights
  if (N.injAt == null) { try { const d = await db.doc("news/inj").get(); N.injAt = d.exists ? +((d.data() || {}).at || 0) : 0; } catch (e) { N.injAt = 0; } } // v307: go by the saved report's time, so a reload or a second window doesn't re-read it
  if (!N.injAt || now - N.injAt > (live ? 60 : 120) * 60e3) { N.injAt = now;
    try { const t = await ebFetch("https://www.covers.com/sport/basketball/ncaab/injuries", 400000, { text: true }); const a = covInjParse(t, new Date(now));
      if (a && a.length >= 20) await db.doc("news/inj").set({ at: now, src: "Covers", p: a }); } catch (e) { soft(e); } }
}
/** v341: Covers' college injury report as page text → [{ n: "C. Chandler", t: "BYU", pos, inj, st, d: "2026-12-08" }].
   Each team: school, nickname, "(count)", a header row, then "Name<TAB>POS<TAB>Status - Injury" and "( Tue, Dec 8)" lines. */
const COV_MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function covInjParse(text, now) {
  if (!text) return null; const L = String(text).split(/\r?\n/), out = []; let team = "", last = null;
  const t0 = now instanceof Date ? now : new Date(), y0 = t0.getFullYear(), m0 = t0.getMonth();
  const day = (mon, d) => { const m = COV_MON[mon.slice(0, 3).toLowerCase()]; if (m == null) return ""; let y = y0; if (m > m0 + 1) y--; // a December date read in January is last year's
    return y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0"); };
  for (let i = 0; i < L.length; i++) { const ln = L[i], tr = ln.trim();
    if (/^\(\d+\)$/.test(tr) && i >= 2) { team = L[i - 2].trim(); last = null; continue; }
    const dm = /^\(\s*\w{3},\s*([A-Za-z]{3,})\s+(\d{1,2})\s*\)$/.exec(tr); if (dm) { if (last && !last.d) last.d = day(dm[1], +dm[2]); continue; }
    const c = ln.split("\t").map(x => x.trim()); if (c.length < 3 || !team) continue;
    const [n, pos, stx] = c; if (!n || n === "Player" || !/^[A-Z]{1,3}(\/[A-Z]{1,2})?$/.test(pos) || !stx) continue;
    const k = stx.indexOf(" - "), st = (k >= 0 ? stx.slice(0, k) : stx).trim(), inj = k >= 0 ? stx.slice(k + 3).trim() : "";
    if (!/out|question|doubt|probable|day|game|suspend|season/i.test(st)) continue;
    last = { n, t: team, pos, inj, st, d: "" }; out.push(last); }
  return out;
}
/* ---- the engine (owner only, one window at a time) ---- */
function useEspnSync(store, settings, current) {
  const on = store.isOwner === true && store.mode === "db";
  const [st, setSt] = useState({ state: "off", at: 0, msg: "", saved: 0 });
  const ref = useRef({}); ref.current = { store, settings, current };
  const mem = useRef({ plans: {}, planAt: {}, status: {}, statusAt: {}, tvDay: {}, fixDay: {}, me: (() => { try { let v = localStorage.getItem("cbb-sync-id"); if (!v) { v = Math.random().toString(36).slice(2); localStorage.setItem("cbb-sync-id", v); } return v; } catch (e) { return Math.random().toString(36).slice(2); } })(), live: null, kick: 0 });
  const kick = useRef(() => {});
  useEffect(() => {
    if (!on) return;
    let dead = false, timer = null;
    const M = mem.current;
    const say = p => { if (!dead) setSt(s => ({ ...s, ...p })); };
    async function planFor(date, maxAge) {
      if (M.plans[date] && Date.now() - (M.planAt[date] || 0) < maxAge) return M.plans[date];
      const sb = await ebJson(ESPN_B + "scoreboard?dates=" + ymd(date) + "&groups=50&limit=400"); if (!sb) throw { code: "load" }; // one read per day: every D1 game, Power ones kept
      M.plans[date] = espnPlan(sb, date).filter(e => e.pw); M.planAt[date] = Date.now(); return M.plans[date];
    }
    async function tick() {
      const { store: s, settings: set, current: cur } = ref.current; const api = s.api, db = api.syncDb && api.syncDb();
      if (!db) return 180e3;
      // one window drives the sync: claim the lock if it's free or stale
      if (!M.force) { try { const lk = await db.doc("sync/lock").get(); const L = lk.exists ? lk.data() : null; if (L && L.id !== M.me && Date.now() - (L.at || 0) < 7 * 60e3) { say({ state: "other", msg: "Another window is syncing" }); return 180e3; } } catch (e) { } }
      M.force = false; M.stage = "start";
      const now = Date.now(), today = isoLocal(new Date()), wr = weekRange(set, cur.week);
      const games = s.games || {}; const byEspn = new Set(Object.values(games).map(g => g.espnId).filter(Boolean)), byKey = new Set(Object.values(games).map(g => g.key));
      const rostered = new Set(); set.managers.forEach(m => (cur.rosters[m.id] || []).forEach(p => p.name && p.team && rostered.add(teamCanon(p.team))));
      const isRost = ev => rostered.has(teamCanon(ev.a)) || rostered.has(teamCanon(ev.b));
      say({ state: "syncing" });
      // 1. plans: this week's days so far (finals catch-up), today refreshed often
      const full = !!M.full; M.full = false; // v191 hard sync: every day of the season so far, no per-pass cap
      const days = []; for (let d = full ? (set.startDate && set.startDate < wr.start ? addDays(set.startDate, -1) : wr.start) : wr.start; d <= today && d <= wr.end; d = addDays(d, 1)) days.push(d);
      if (full) { try { const q = await db.collection("games").get(); q.docs.forEach(d => { const x = d.data() || {}; if (x.espnId) byEspn.add(String(x.espnId)); if (x.key) byKey.add(x.key); }); } catch (e) { } } // earlier weeks aren't loaded in the page: know every saved game first
      M.stage = "schedule";
      const hot = (M.plans[today] || []).some(e => !e.done && !e.exh && e.tip && e.tip < now + 20 * 60e3 && !DEAD_STATUS.test(e.sname));
      const todayGames = days.includes(today) ? await planFor(today, M.force2 || hot ? 0 : 15 * 60e3) : []; M.force2 = false; // the scoreboard carries every game's status
      try { await db.doc("sync/lock").set({ id: M.me, at: Date.now() }); } catch (e) { } // ESPN answered: this window drives the sync
      for (const d of days) if (d !== today) await planFor(d, full ? 0 : d > today && d <= addDays(today, 3) ? 3600e3 : 6 * 3600e3); // v310 (Max: why all the TBDs): bracket rounds get posted the night before, so the next 3 days re-read hourly
      // 2. statuses, then box scores
      const all = [...new Set(days)].flatMap(d => M.plans[d] || []).filter(e => !e.exh);
      const saveList = [], liveList = []; let checks = 0;
      for (const ev of all) {
        if (byEspn.has(ev.id)) continue;
        if (DEAD_STATUS.test(ev.sname)) continue;
        if (!ev.done && (!ev.tip || ev.tip > now)) continue;
        const rost = isRost(ev);
        if (ev.done) saveList.push(ev); else if (ev.state === "in") liveList.push({ ev, stt: {}, rost });
      }
      // 3. finals: saved as official right away (rostered games first)
      saveList.sort((a, b) => isRost(b) - isRost(a));
      let saved = 0; const savedNames = [];
      M.stage = "finals";
      // every league player's final this pass (so nobody's points blink out), other Power games 6 at a time
      const toSave = [...saveList.filter(isRost), ...saveList.filter(e => !isRost(e)).slice(0, full ? 400 : liveList.some(x => x.rost) ? 4 : 25)], pending = []; // v311 (Max: updates should be faster): while a league game is live, only 4 other finals a pass so the live scores aren't waiting behind them // v191: 25 a pass (was 6, so a busy night left games waiting for hours)
      for (const ev of toSave) {
        let sides = null; try { sides = await espnBox(ev); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; }
        if (!sides) { if (isRost(ev)) pending.push(ev); continue; }
        const raw = rawFromSides(ev, sides); const g = importedGame(raw); if (!g) continue;
        const key = gameKey(g); if (byKey.has(key)) { byEspn.add(ev.id); const old = Object.values(games).find(x => x.key === key); if (old && !old.espnId) api.tagEspn(old.id, ev.id); continue; } // already in from the 2 AM file: remember its ESPN id so it's never read again
        await api.addGame({ key, date: g.date, score: g.score, teams: g.teams, source: "espn", espnId: ev.id });
        api.addSeasonStats([{ ...g, key }], set.scoring, set); byEspn.add(ev.id); byKey.add(key); saved++; savedNames.push(`${g.score.a} ${g.score.aPts}–${g.score.bPts} ${g.score.b}`);
      }
      if (saved) api.log("sync", `ESPN: saved ${saved} final${saved === 1 ? "" : "s"}: ${savedNames.slice(0, 4).join("; ")}${saved > 4 ? "…" : ""}`);
      if (full) { api.log("sync", `Hard sync: checked ${days.length} days, added ${saved} game${saved === 1 ? "" : "s"}`); say({ msg: `Hard sync: ${saved ? `added ${saved} game${saved === 1 ? "" : "s"}` : "nothing missing"}` }); }
      // v189: one-time backfill of games vs non-D1 schools from earlier weeks (they used to be skipped as exhibitions)
      if (!M.bfDone && !liveList.length && !pending.length) { M.stage = "backfill"; let n = 0, done = true;
        for (let d = set.openDate || "2026-11-01"; d < wr.start && d < today; d = addDays(d, 1)) {
          const p = await planFor(d, 24 * 3600e3);
          for (const ev of p.filter(e => e.nd && !e.exh && e.done && !byEspn.has(e.id))) {
            if (n >= 8) { done = false; break; }
            let sides = null; try { sides = await espnBox(ev); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; }
            if (!sides) continue; const g = importedGame(rawFromSides(ev, sides)); if (!g) continue; const key = gameKey(g);
            if (byKey.has(key)) { byEspn.add(ev.id); continue; }
            await api.addGame({ key, date: g.date, score: g.score, teams: g.teams, source: "espn", espnId: ev.id }); api.addSeasonStats([{ ...g, key }], set.scoring, set); byEspn.add(ev.id); byKey.add(key); n++;
          }
          if (!done) break;
        }
        if (done) M.bfDone = true; if (n) api.log("sync", `ESPN: added ${n} earlier game${n === 1 ? "" : "s"} vs non-D1 schools`);
      }
      // 4. live box scores for rostered players' games (provisional; one small doc)
      const lv = {};
      M.lastLive = M.lastLive || {}; M.liveSc = M.liveSc || {};
      // a league game that just ended but isn't saved yet keeps its last live line (marked final) until it is
      pending.forEach(ev => { const prev = M.lastLive[ev.id] || ((s.liveDoc || {}).games || {})[ev.id]; if (prev) lv[ev.id] = { ...prev, detail: "Final", final: true }; });
      // league games' boxes every pass; other Power games: score + clock from the scoreboard every pass, boxes 8 per pass (stalest first)
      const lvOld = (s.liveDoc || {}).games || {}; let boxN = 0;
      const others = liveList.filter(x => !x.rost).sort((a, b) => ((M.lastLive[a.ev.id] || lvOld[a.ev.id] || {}).read || 0) - ((M.lastLive[b.ev.id] || lvOld[b.ev.id] || {}).read || 0));
      for (const { ev, stt, rost } of [...liveList.filter(x => x.rost), ...others]) {
        const prev = M.lastLive[ev.id] || lvOld[ev.id];
        const quick = () => { const sc = String(ev.sc || "").split("-").map(x => parseInt(x, 10)); const base = prev || { id: ev.id, date: ev.date, read: 0, clock: "", period: 0, teams: [{ team: ev.a, players: [] }, { team: ev.b, players: [] }] };
          lv[ev.id] = { ...base, r: rost ? 1 : 0, detail: ev.detail || base.detail || "", teams: base.teams.map((t, k) => ({ ...t, total: isNaN(sc[k]) ? t.total || 0 : sc[k] })) }; };
        if (prev && M.liveSc[ev.id] === ev.sc && now - (prev.read || 0) < 4 * 60e3) { quick(); continue; } // score unchanged: skip the box read
        if (!rost && boxN >= (liveList.some(x => x.rost) ? 3 : 8)) { quick(); continue; } // v311: fewer non-league boxes while league games are live
        let sides = null; try { sides = await espnBox(ev); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; }
        if (!rost) boxN++;
        if (!sides) { quick(); continue; }
        M.liveSc[ev.id] = ev.sc;
        lv[ev.id] = { read: now, r: rost ? 1 : 0, id: ev.id, date: ev.date, detail: stt.detail || ev.detail || "", clock: stt.clock || "", period: stt.period || 0, teams: sides.map(x => ({ team: x.team, total: x.total, players: x.players.map(p => { const o = { name: p.name }; STAT_FIELDS.forEach(k => (o[k] = p[k] || 0)); return o; }) })) }; }
      M.lastLive = lv;
      await api.saveLive({ at: Date.now(), games: lv });
      // 5. stat corrections: once a day, games from the last 2 days of this week with rostered players
      const fixDays = [addDays(today, -1), addDays(today, -2)].filter(d => d >= wr.start && d <= wr.end);
      for (const d of fixDays) {
        if (M.fixDay[d] && now - M.fixDay[d] < 20 * 3600e3) continue; if (new Date().getHours() < 9) break; // after the overnight dust settles
        const plan = M.plans[d] || await planFor(d, 6 * 3600e3); let fixed = 0;
        for (const ev of plan) {
          if (!isRost(ev)) continue; const old = Object.values(games).find(g => g.espnId === ev.id); if (!old) continue;
          const sides = await espnBox(ev); if (!sides) continue; const g = importedGame(rawFromSides(ev, sides)); if (!g) continue;
          if (statSig(g) === statSig(old)) continue;
          await api.replaceGame(old, { key: gameKey(g), date: g.date, score: g.score, teams: g.teams, source: "espn", espnId: ev.id }); fixed++;
        }
        M.fixDay[d] = now; if (fixed) say({ msg: `${fixed} stat correction${fixed === 1 ? "" : "s"} applied` });
      }
      // 6. tip times + TV: today, then one more day ahead per tick
      if (!M.tvDay[today] || now - M.tvDay[today] > 30 * 60e3) { api.mergeTv(todayGames.filter(e => !e.done && !e.exh).map(e => ({ date: e.date, tip: e.tip ? new Date(e.tip).toISOString() : "", a: e.a, b: e.b, tv: e.tv, st: (DEAD_STATUS.exec(e.sname) || [""])[0] }))); M.tvDay[today] = now; }
      else for (let k = 1; k <= 6; k++) { const d = addDays(today, k), ttl = k <= 3 ? 3600e3 : 20 * 3600e3; if (M.tvDay[d] && now - M.tvDay[d] < ttl) continue; const p = await planFor(d, ttl); /* v311: next 3 days' matchups + TV hourly (bracket rounds get posted the night before) */ api.mergeTv(p.filter(e => !e.exh).map(e => ({ date: e.date, tip: e.tip ? new Date(e.tip).toISOString() : "", a: e.a, b: e.b, tv: e.tv }))); M.tvDay[d] = now; break; }
      // 7. 70 Club alumni in the NBA, twice a day, only when no games are live
      if (!liveList.length && Date.now() - ((s.nba || {}).at || 0) > 12 * 3600e3 && Date.now() - (M.nbaTry || 0) > 3600e3) {
        M.nbaTry = Date.now(); M.stage = "nba"; const cur = String(new Date().getFullYear() - (new Date().getMonth() < 7 ? 1 : 0)) + "-" + String((new Date().getFullYear() + (new Date().getMonth() < 7 ? 0 : 1)) % 100).padStart(2, "0");
        const curK = new Set((s.dbPlayers || []).map(p => p.k)); // v188: Season 1 players who left college too
        const names = [...new Set([...(((s.media || {}).pastClub) || PAST_CLUB_SEED).filter(g => g.player && g.season !== cur).map(g => g.player), ...[...s1Names().values()].map(x => x.n).filter(n => !curK.has(normName(n)) && !curK.has(akey(normName(n))))])];
        try { await nbaRefresh(db, names, s.nba); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; }
      }
      // 9. player bios (v313): a few schools' rosters a pass when nothing is live
      if (!liveList.length) { try { M.stage = "bios"; await bioPass(db, M, cur, set, 10); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; } }
      // 8. news (v199): headlines, polls, injuries, stories' text
      try { M.stage = "news"; const C = nwCtx(set, cur, s.dbPlayers); await newsPass(db, M, liveList.length > 0, it => (nwTags(it, C).hot ? 1 : 0)); } catch (e) { if (e && EB_HARD.test(e.code || "")) throw e; }
      const busy = liveList.length || todayGames.some(e => !e.done && !e.exh && !DEAD_STATUS.test(e.sname) && e.tip && e.tip < now + 20 * 60e3) || saveList.length > toSave.length || pending.length;
      M.lastOk = Date.now();
      say({ state: "on", at: Date.now(), msg: saved ? `Saved ${saved} final${saved === 1 ? "" : "s"}` : "", saved: saved, live: Object.keys(lv).length });
      return liveList.length ? 45e3 : busy ? 180e3 : 10 * 60e3; // v311: 45 s between passes while games are live (was 90) // as close to live as the app's browser limits allow
    }
    async function loop() {
      if (dead) return; if (M.running) return; M.running = true; let next = 15 * 60e3;
      try { next = await tick(); }
      catch (e) {
        const c = (e && e.code) || "error";
        try { const db = ref.current.store.api.syncDb(); db && db.doc("sync/err").set({ at: Date.now(), code: String(c), msg: String((e && e.message) || "").slice(0, 300), stage: M.stage || "", tab: EB.tab || "" }); } catch (x) { }
        const hidden = /hidden/i.test((e && e.message) || "");
        if (hidden) say({ state: "on", msg: "Paused while Fantasy CBB is hidden | resumes when it's on screen" });
        else if (c === "rate_limited") say({ state: "on", msg: "Pacing ESPN reads | continuing in a minute" });
        else if (c === "no_mcp" || c === "server_not_connected") say({ state: "nohost", msg: "This view can't use the desktop app's browser. Open Fantasy CBB full-page in the Claude desktop app" });
        else if (c === "approval_required" || c === "not_in_manifest" || c === "cancelled" || c === "blocked_by_policy") say({ state: "needs", msg: "Live scores need your OK to use the app's browser" });
        else say({ state: "error", msg: c === "load" || c === "tab" || c === "tool_error" ? "Couldn't reach ESPN through the app's browser. Trying again in a minute" : `Sync stopped (${c}${M.stage ? " | " + M.stage : ""}). Trying again in 5 min` });
        if (c === "tool_error") ebTab(null); // v306: the browser pane was closed or its site check hiccuped: open a fresh tab next time, in a minute, not 5
        next = hidden ? 60e3 : c === "rate_limited" ? 75e3 : c === "no_mcp" || c === "server_not_connected" ? 30 * 60e3 : c === "approval_required" || c === "not_in_manifest" ? 0 : c === "load" || c === "tab" || c === "tool_error" ? 60e3 : 5 * 60e3;
      }
      M.running = false;
      if (!dead && next) timer = setTimeout(loop, next);
    }
    kick.current = full => { if (M.running) return; clearTimeout(timer); M.force = true; M.force2 = true; if (full) { M.full = true; M.bfDone = false; } loop(); };
    const t0 = setTimeout(loop, 2500);
    // keep the screen awake while this page is up, so live checks don't stop when the display would sleep
    let wl = null; const wake = async () => { try { if (document.visibilityState === "visible" && navigator.wakeLock && !wl) { wl = await navigator.wakeLock.request("screen"); wl.addEventListener("release", () => { wl = null; }); } } catch (e) { } };
    wake(); document.addEventListener("visibilitychange", wake);
    // the app only lets a page use its browser while the page is on screen: catch up the moment it's shown again
    const onVis = () => { if (document.visibilityState === "visible" && !M.running && Date.now() - (M.lastOk || 0) > 150e3) { clearTimeout(timer); loop(); } };
    document.addEventListener("visibilitychange", onVis); window.addEventListener("focus", onVis);
    return () => { dead = true; clearTimeout(t0); clearTimeout(timer); document.removeEventListener("visibilitychange", wake); try { wl && wl.release(); } catch (e) { } document.removeEventListener("visibilitychange", onVis); window.removeEventListener("focus", onVis); };
  }, [on]);
  return { ...st, on, run: () => kick.current(), sweep: () => kick.current(true) };
}

/* v291 (Max: make KenPom easy): read the ratings straight off kenpom.com's free front page (tab-separated rows:
   Rk, Team, Conf, W-L, NetRtg, ORtg, ORk, DRtg, DRk, AdjT, ...). Defense four factors stay from the last CSV (subscriber page). */
const bbKpName = s => { const r = String(s || "").replace(/\s+\d+$/, "").trim(); return r === "Texas A&M Corpus Chris" ? "Texas A&M Corpus Christi" : r; }; // the site cuts that one name short
/* v292: the defense four factors page (stats.php?od=d, needs Max's KenPom login in the app's browser): Team, Conf, then value/rank pairs:
   AdjT, AdjOE, eFG, TO, OR, FTR (offense), AdjDE, eFG, TO, OR, FTR (defense) → ff[team] = [eFG%, TO%, OR%, FT rate] allowed */
const bbKpFF = (prev, text) => { const ff = {}, s = [0, 0, 0, 0]; let n = 0;
  String(text || "").split("\n").forEach(l => { const c = l.split("\t").map(x => x.trim()); if (c.length < 24 || !/^\d/.test(c[2] || "")) return;
    const raw = bbKpName(c[0]), nm = (resolveTeam(raw) || {}).name || raw, v = [16, 18, 20, 22].map(i => Math.round(+c[i] * 10) / 10); if (v.some(x => !(x > 0))) return;
    ff[nm] = v; v.forEach((x, i) => (s[i] += x)); n++; });
  return n > 300 ? { ...(prev || {}), ff, ffAvg: s.map(x => x / n), ffAt: Date.now() } : null; };
const bbKpPage = (prev, text) => { const t = {}; let sT = 0, sE = 0, n = 0; const r1k = v => Math.round(v * 10) / 10;
  String(text || "").split("\n").forEach(l => { const c = l.split("\t").map(x => x.trim()); if (c.length < 11 || !/^\d+$/.test(c[0])) return;
    const raw = bbKpName(c[1]), nm = (resolveTeam(raw) || {}).name || raw, o = +c[5], d = +c[7], tp = +c[9]; if (!(o > 0) || !(d > 0) || !(tp > 0)) return;
    t[nm] = [r1k(o), r1k(d), r1k(tp), +c[8] || 0, +c[0] || 0]; sT += tp; sE += o; n++; });
  const thru = (/Data (?:through|includes)[^\n]*/i.exec(String(text || "")) || [""])[0];
  return n > 300 ? { ...(prev || {}), t, avgT: sT / n, avgE: sE / n, at: Date.now(), src: "kenpom.com", thru } : null; };

/* ---- 9. Player bios (v313, Max: grade, height, weight, hometown on the card) ----
   ESPN's team roster (one read per school) has class, height, weight and hometown for every player.
   Saved per school to db bios/<teamKey>: { at, t, p: { <espn id>: { n, y, ht, wt, h } } }. Rostered players' schools first,
   then every Power school, then any school with a saved game; each school re-read weekly. A few schools a pass, only when no games are live. */
const BIO_TTL = 7 * 864e5;
async function bioPass(db, M, cur, set, n) {
  if (!M.bioAt) { M.bioAt = {}; try { const q = await db.collection("bios").get(); q.docs.forEach(d => { const x = d.data() || {}; M.bioAt[d.id] = +x.at || 0; }); } catch (e) { } }
  const rost = []; (set.managers || []).forEach(m => ((cur.rosters || {})[m.id] || []).forEach(p => p && p.team && rost.push(teamCanon(p.team))));
  const ids = { ...Object.fromEntries(Object.entries(typeof ESPN_TEAM !== "undefined" ? ESPN_TEAM : {}).map(([k, v]) => [k, v[0]])), ...(typeof ESPN_IDS !== "undefined" ? ESPN_IDS : {}) };
  const order = [...new Set([...rost, ...Object.keys(typeof ESPN_TEAM !== "undefined" ? ESPN_TEAM : {}), ...Object.keys(ids)])].filter(t => ids[t]);
  const now = Date.now(); let done = 0;
  for (const t of order) {
    if (done >= n) break; const k = safeId(teamKey(t)); if (now - (M.bioAt[k] || 0) < BIO_TTL) continue;
    M.bioAt[k] = now; done++;
    await bioRead(db, t, ids[t]);
  }
}
/** one school's roster → db bios/<team>; returns the saved doc or null. Also used by the player card when it opens a school with no bios yet (v316). */
async function bioRead(db, t, id) {
  if (!id) { const ids = { ...Object.fromEntries(Object.entries(typeof ESPN_TEAM !== "undefined" ? ESPN_TEAM : {}).map(([k, v]) => [k, v[0]])), ...(typeof ESPN_IDS !== "undefined" ? ESPN_IDS : {}) }; id = ids[teamCanon(t)]; }
  if (!id) return null;
  const j = await ebJson(ESPN_B + "teams/" + id + "/roster", 400000); if (!j || !Array.isArray(j.athletes)) return null;
  const p = {}; j.athletes.forEach(a => { if (!a || !a.id) return; const bp = a.birthPlace || {};
    p[String(a.id)] = { n: a.displayName || a.fullName || "", y: (a.experience || {}).displayValue || "", ht: a.displayHeight || "", wt: a.displayWeight || "", h: bp.displayText || [bp.city, bp.state || bp.country].filter(Boolean).join(", ") }; });
  if (!Object.keys(p).length) return null;
  const doc = { at: Date.now(), t: teamCanon(t), p }; try { await db.doc("bios/" + safeId(teamKey(teamCanon(t)))).set(doc); } catch (e) { } return doc;
}
/* ---- KenPom (v291/v292): kenpom.com front page ratings, plus the defense page when Max is signed in ---- */
/** → { kp, kp2 } (kp2 = kp with defense four factors when the subscriber page was readable), or null */
async function scrapeKenPom(prev) {
  const txt = await ebFetch("https://kenpom.com/", 300000, { text: true }); const kp = txt && bbKpPage(prev, txt);
  if (!kp) return null;
  let kp2 = kp; try { const t2 = await ebFetch("https://kenpom.com/stats.php?od=d", 300000, { text: true }); kp2 = (t2 && bbKpFF(kp, t2)) || kp; } catch (e) { } // defense: only when signed in
  return { kp, kp2 };
}

const bbTeamOf = (t, inv) => { t = t || {}; const id = String(t.id || ""); if (inv[id]) return inv[id]; const sd = t.shortDisplayName || "", tries = [espnKp(t), sd, sd + ".", sd.replace(/ St$/, " St."), (t.displayName || "").replace(/\s+\S+$/, "")];
  for (const x of tries) { const r = x && resolveTeam(x); if (r) return r.name; } return ""; };
async function bbFetchMore(cache, days, onStep) {
  const c = JSON.parse(JSON.stringify(cache || {})); const now = Date.now();
  const inv = {}; Object.entries(c.ids || {}).forEach(([n, id]) => (inv[id] = n));
  if (!c.bpiAt || now - c.bpiAt > 12 * 3600e3) { const j = await ebJson("https://site.web.api.espn.com/apis/fitt/v3/sports/basketball/mens-college-basketball/powerindex?limit=400&region=us&lang=en", 3500000);
    if (j && j.teams) { const b = {}; j.teams.forEach(t => { const nm = bbTeamOf(t.team, inv); const v = ((t.categories || []).find(x => x.name === "bpi") || {}).values || []; if (nm && v.length > 4) b[nm] = [round2(v[0]), round2(v[3]), round2(v[4])]; }); c.bpi = b; c.bpiAt = now; } onStep && onStep({ ...c }); }
  c.odds = Object.fromEntries(Object.entries(c.odds || {}).filter(([d]) => days.includes(d))); c.oddsAt = c.oddsAt || {};
  for (const d of days) { if (c.oddsAt[d] && now - c.oddsAt[d] < 3 * 3600e3) continue;
    const sb = await ebJson(ESPN_B + "scoreboard?dates=" + ymd(d) + "&groups=50&limit=400"); if (!sb) continue; const ls = [];
    (sb.events || []).forEach(ev => { const cp = (ev.competitions || [])[0]; if (!cp) return; const od = (cp.odds || [])[0]; const H = (cp.competitors || []).find(x => x.homeAway === "home"), A = (cp.competitors || []).find(x => x.homeAway === "away"); if (!H || !A) return;
      const hn = bbTeamOf(H.team, inv), an = bbTeamOf(A.team, inv); if (!hn || !an) return;
      ls.push({ h: hn, a: an, sp: od && od.spread != null ? +od.spread : null, ou: od && od.overUnder ? +od.overUnder : null, n: !!cp.neutralSite }); });
    c.odds[d] = ls.filter(l => l.sp != null || l.ou != null); c.oddsAt[d] = now; onStep && onStep({ ...c }); }
  return c;
}

async function bbFetchExtras(cache, need, onStep) {
  const c = JSON.parse(JSON.stringify(cache || {})); const now = Date.now(); c.opp = c.opp || {}; c.ids = c.ids || {};
  if (!c.newsAt || now - c.newsAt > 30 * 60e3) { const j = await ebJson(ESPN_B + "news?limit=100"); if (j && j.articles) { c.news = j.articles.slice(0, 60).map(a => ({ h: a.headline || "", d: (a.description || "").slice(0, 200), at: a.published || "", u: ((a.links || {}).web || {}).href || "", aid: (a.categories || []).filter(x => x.type === "athlete").map(x => String(x.athleteId || (x.athlete || {}).id || "")).filter(Boolean), tid: (a.categories || []).filter(x => x.type === "team").map(x => String(x.teamId || "")).filter(Boolean) })); c.newsAt = now; } onStep && onStep({ ...c }); }
  if (!c.injAt || now - c.injAt > 3 * 3600e3) { const j = await ebJson(ESPN_B + "injuries"); if (j) { const inj = {}; (j.injuries || []).forEach(t => (t.injuries || []).forEach(x => { const a = x.athlete || {}; if (a.id) inj[String(a.id)] = { s: x.status || (x.type || {}).description || "Injured", d: String(x.shortComment || x.longComment || (x.details || {}).type || "").slice(0, 140), n: a.displayName || "" }; })); c.inj = inj; c.injAt = now; } onStep && onStep({ ...c }); }
  if (!c.idsAt || now - c.idsAt > 20 * 86400e3) { const j = await ebJson(ESPN_B + "teams?limit=500"); const ts = j && j.sports && j.sports[0].leagues[0].teams; if (ts) { const ids = {}; ts.forEach(x => { const r = resolveTeam(espnKp(x.team)); if (r) ids[r.name] = String(x.team.id); }); c.ids = ids; c.idsAt = now; } onStep && onStep({ ...c }); }
  let n = 0;
  for (const name of need) { // opponents' records + points allowed, each refreshed once a day
    const o = c.opp[name]; if (o && now - o.at < 20 * 3600e3) continue; const id = c.ids[name]; if (!id) continue;
    const t = await ebFetch(ESPN_B + "teams/" + id, 400000); let j = null; try { j = t && JSON.parse(t); } catch (e) { }
    const it = j && j.team && j.team.record && (j.team.record.items || [])[0]; const st = {}; ((it && it.stats) || []).forEach(s => (st[s.name] = s.value));
    c.opp[name] = { at: now, w: st.wins || 0, l: st.losses || 0, pa: st.gamesPlayed ? round2(st.avgPointsAgainst || 0) : null };
    if (++n % 8 === 0) onStep && onStep({ ...c });
    if (n >= 12) break; // the rest next time (the app limits browser calls)
  }
  onStep && onStep({ ...c }); return c;
}
