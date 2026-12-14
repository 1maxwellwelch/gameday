// Calendar file: one event per school game in a week, as RFC 5545 text. Rosters here are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const icsText = app.get("icsText"), icsFold = app.get("icsFold"), calWeekEvents = app.get("calWeekEvents"), buildIcs = app.get("buildIcs");
const plain = o => JSON.parse(JSON.stringify(o));
const bytes = s => Buffer.byteLength(s);

test("text values escape backslash, semicolon, comma and line breaks", () => {
  assert.equal(icsText("a;b,c\\d\ne"), "a\;b\\,c\\\\d\\ne");
});

test("long lines fold at 75 octets without splitting a character", () => {
  const line = "SUMMARY:" + "é".repeat(60) + "x".repeat(40);
  const parts = icsFold(line).split("\r\n");
  assert.ok(parts.length > 1);
  parts.forEach((p, i) => assert.ok(bytes(p) <= 75, `part ${i} is ${bytes(p)} octets`));
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(""), line);
});

const SCHED = { Alpha: [["2026-12-08", "Beta", "H"], ["2026-12-10", "Gamma", "A"], ["2026-12-20", "Delta", "H"]], Omega: [["2026-12-10", "Zeta", "N"], ["2026-12-11", "Eta", "H"]] };
const roster = [{ name: "Guard One", team: "Alpha" }, { name: "Wing Two", team: "Alpha" }, { name: "Big Three", team: "Omega" }, { name: "", team: "Alpha" }];
const range = { start: "2026-12-09", end: "2026-12-13" };

test("one event per school game in range, players grouped, cancelled games left out, sorted by date and tip", () => {
  const ev = plain(calWeekEvents({ roster, sched: t => SCHED[t] || [], range,
    tipOf: (d, t) => (d === "2026-12-10" && t === "Omega" ? "2026-12-11T01:00:00Z" : d === "2026-12-10" ? "2026-12-11T02:30:00Z" : null),
    skip: d => d === "2026-12-11" }));
  assert.deepEqual(ev.map(e => [e.date, e.team, e.opp, e.players.join("+"), e.tip]), [
    ["2026-12-10", "Omega", "Zeta", "Big Three", "2026-12-11T01:00:00.000Z"],
    ["2026-12-10", "Alpha", "Gamma", "Guard One+Wing Two", "2026-12-11T02:30:00.000Z"],
  ]);
});

test("the file has timed events when the tip is known, all-day otherwise, and stable ids", () => {
  const ev = [{ date: "2026-12-10", team: "Alpha", opp: "Gamma", site: "A", players: ["Guard One"], tip: "2026-12-11T02:30:00.000Z" },
    { date: "2026-12-12", team: "Omega", opp: "Zeta", site: "N", players: ["Big Three", "Wing, Two"], tip: null }];
  const ics = buildIcs(ev, { name: "Fantasy CBB: Week 6", now: new Date("2026-12-09T18:00:00Z") });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART:20261211T023000Z\r\nDTEND:20261211T043000Z/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261212\r\nDTEND;VALUE=DATE:20261213/);
  assert.match(ics, /UID:20261210-alpha-gamma@fantasycbb/);
  assert.match(ics, /SUMMARY:Alpha at Gamma: Guard One/);
  assert.match(ics, /Wing\\, Two/);
  assert.equal(buildIcs(ev, { now: new Date("2026-12-09T18:00:00Z") }), buildIcs(ev, { now: new Date("2026-12-09T18:00:00Z") }));
  ics.split("\r\n").forEach(l => assert.ok(bytes(l) <= 75));
});

test("on the real schedule, Christmas Week events match the direct count of school games", () => {
  const S = app.get("mergeSettings")(null), REAL = app.get("SCHED"), weekRange = app.get("weekRange"), weekNo = app.get("weekNo");
  const w = weekNo(S, "2026-12-23"), r = weekRange(S, w), teams = Object.keys(REAL).slice(0, 12);
  const ev = calWeekEvents({ roster: teams.map((t, i) => ({ name: "Player " + i, team: t })), sched: t => REAL[t] || [], range: r });
  const direct = teams.reduce((n, t) => n + REAL[t].filter(g => g[0] >= r.start && g[0] <= r.end).length, 0);
  assert.equal(ev.length, direct);
});

test("the button only builds a file on the device and writes nothing to the league", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("function CalendarButton("), src.indexOf("/* Trophy Room: every badge"));
  assert.ok(body.length > 200);
  assert.equal(/\.(set|update|add|delete)\(|db\.doc|saveMe|api\./.test(body), false);
  assert.match(src, /<\$\{TonightStrip\} S=\$\{S\} \/>\n    <\$\{CalendarButton\} S=\$\{S\} \/>/);
});
