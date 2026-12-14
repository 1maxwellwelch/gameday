// Members list (access/roster): checks before saving, and lookups that fail closed. Addresses here are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "../helpers/load.mjs";

const app = loadApp();
const accessCheck = app.get("accessCheck"), accessWho = app.get("accessWho"), accessIsOwner = app.get("accessIsOwner"), accessRows = app.get("accessRows");
const plain = o => JSON.parse(JSON.stringify(o));
const MGRS = [{ id: "mw", name: "Manager A" }, { id: "sv", name: "Manager B" }, { id: "pw", name: "Manager C" }];

test("a clean list saves lowercased and trimmed", () => {
  const r = plain(accessCheck("  Boss@Example.test ", [{ email: "A@example.test", id: "mw" }, { email: " b@example.test", id: "sv" }, { email: "c@example.test", id: "pw" }, { email: "c2@example.test", id: "pw" }], MGRS));
  assert.equal(r.ok, true);
  assert.deepEqual(r.roster, { owner: "boss@example.test", members: { "a@example.test": "mw", "b@example.test": "sv", "c@example.test": "pw", "c2@example.test": "pw" } });
  assert.deepEqual(r.missing, []);
});

test("problems block saving", () => {
  const cases = [
    ["", [{ email: "a@example.test", id: "mw" }], /commissioner/],
    ["boss", [{ email: "a@example.test", id: "mw" }], /commissioner/],
    ["boss@example.test", [{ email: "not-an-address", id: "mw" }], /Row 1/],
    ["boss@example.test", [{ email: "a@example.test", id: "" }], /pick a manager/],
    ["boss@example.test", [{ email: "a@example.test", id: "zz" }], /pick a manager/],
    ["boss@example.test", [{ email: "", id: "mw" }], /no address/],
    ["boss@example.test", [{ email: "a@example.test", id: "mw" }, { email: "A@Example.test ", id: "sv" }], /repeats/],
    ["boss@example.test", [], /at least one/],
    ["boss@example.test", [{ email: "a@b@example.test", id: "mw" }], /Row 1/],
  ];
  for (const [o, rows, re] of cases) {
    const r = plain(accessCheck(o, rows, MGRS));
    assert.equal(r.ok, false, JSON.stringify(rows));
    assert.equal(r.roster, null);
    assert.match(r.problems.join(" "), re);
  }
});

test("empty rows are ignored and managers without an address are listed, not blocked", () => {
  const r = plain(accessCheck("boss@example.test", [{ email: "", id: "" }, { email: "a@example.test", id: "mw" }], MGRS));
  assert.equal(r.ok, true);
  assert.deepEqual(r.missing, ["Manager B", "Manager C"]);
});

test("lookups fail closed on anything missing or malformed", () => {
  const doc = { owner: "boss@example.test", members: { "a@example.test": "mw" } };
  assert.equal(accessWho(doc, " A@example.test"), "mw");
  assert.equal(accessWho(doc, "x@example.test"), null);
  for (const bad of [undefined, null, {}, { members: null }, { members: [] }, { members: "a@example.test" }, { members: { "a@example.test": 5 } }])
    assert.equal(accessWho(bad, "a@example.test"), null, JSON.stringify(bad));
  assert.equal(accessWho(doc, ""), null);
  assert.equal(accessIsOwner(doc, "BOSS@example.test"), true);
  assert.equal(accessIsOwner(doc, "a@example.test"), false);
  assert.equal(accessIsOwner({}, ""), false);
  assert.equal(accessIsOwner(null, "boss@example.test"), false);
  assert.equal(accessIsOwner({ owner: "" }, ""), false);
});

test("the editor lists rows in manager order", () => {
  const rows = plain(accessRows({ members: { "z@example.test": "mw", "c@example.test": "pw", "b@example.test": "sv", "a@example.test": "pw" } }, MGRS));
  assert.deepEqual(rows.map(r => r.email), ["z@example.test", "b@example.test", "a@example.test", "c@example.test"]);
  assert.deepEqual(plain(accessRows(null, MGRS)), []);
});

// Step 3: the app reads who is who from access/roster instead of addresses written in the page.
import { readFileSync } from "node:fs";
const accessRead = app.get("accessRead");
const fakeDb = (snap, fail) => ({ doc: path => ({ get: async () => { if (fail) throw new Error("denied"); assert.equal(path, "access/roster"); return snap; } }) });

test("accessRead returns the doc, or null for no database, no doc, a bad doc or an error", async () => {
  const good = { owner: "boss@example.test", members: { "a@example.test": "mw" } };
  assert.deepEqual(plain(await accessRead(fakeDb({ exists: true, data: () => good }))), good);
  assert.equal(await accessRead(null), null);
  assert.equal(await accessRead(fakeDb({ exists: false, data: () => undefined })), null);
  assert.equal(await accessRead(fakeDb({ exists: true, data: () => ({ owner: "x@example.test" }) })), null);
  assert.equal(await accessRead(fakeDb({ exists: true, data: () => ({ members: ["a@example.test"] }) })), null);
  assert.equal(await accessRead(fakeDb(null, true)), null);
});

test("the page holds no member addresses and every lookup goes through the members doc", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  assert.equal(/[A-Za-z0-9._%+-]+@(gmail|yahoo|outlook|hotmail|icloud)\.com/i.test(src), false);
  assert.equal(src.includes("PR_MGR"), false);
  assert.match(src, /accessWho\(await accessRead\(db\), em\)/); // first-visit match in getMe
  assert.match(src, /meId = roster === undefined \? "" : \(accessWho\(roster, em\)/); // presence waits for the doc
  assert.match(src, /\$\{accessWho\(store\.roster, window\.FCBB_EMAIL\) && meNow/); // header picker
});
