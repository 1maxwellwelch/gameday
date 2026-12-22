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
  assert.match(src, /accessMeFrom\(c, em \? await accessReadMine\(db, em\) : null, em\)/); // getMe re-checks the account's own row
  assert.match(src, /meId = roster === undefined \? "" : \(accessWho\(roster, em\)/); // presence waits for the doc
  assert.match(src, /\$\{accessWho\(store\.roster, window\.FCBB_EMAIL\) && meNow/); // header picker
});

// Dec 16: per-person lookups (members review finding 1) and clearing a stale "me" (finding 3)
import { webcrypto, createHash } from "node:crypto";
const sub = webcrypto.subtle;
const accessKey = app.get("accessKey"), accessLookupPlan = app.get("accessLookupPlan"), accessReadMine = app.get("accessReadMine"), accessMeFrom = app.get("accessMeFrom");
const sha = e => "who_" + createHash("sha256").update(e).digest("hex");
const rowsDb = rows => ({ doc: path => ({ get: async () => { if (rows === "error") throw new Error("denied"); const k = path.slice("access/".length); return k in rows ? { exists: true, data: () => rows[k] } : { exists: false, data: () => undefined }; } }) });

test("each address gets its own lookup key: SHA-256 of the trimmed, lowercased address, never the address itself", async () => {
  assert.equal(await accessKey(" A@Example.test ", sub), sha("a@example.test"));
  assert.equal(await accessKey("a@example.test", sub), await accessKey("A@EXAMPLE.TEST", sub));
  assert.notEqual(await accessKey("a@example.test", sub), await accessKey("b@example.test", sub));
  assert.equal(await accessKey("", sub), null);
  assert.equal((await accessKey("a@example.test", sub)).includes("example"), false);
});

test("saving the list writes one row per address with only the manager id, and removes rows for addresses that left", async () => {
  const prev = { owner: "boss@example.test", members: { "a@example.test": "mw", "gone@example.test": "sv" } };
  const next = { owner: "boss@example.test", members: { "a@example.test": "mw", "b@example.test": "sv" } };
  const plan = plain(await accessLookupPlan(next, prev, sub));
  assert.deepEqual(plan.put, { [sha("a@example.test")]: { id: "mw" }, [sha("b@example.test")]: { id: "sv" } });
  assert.deepEqual(plan.drop, [sha("gone@example.test")]);
  assert.equal(JSON.stringify(plan).includes("@"), false, "no address in any row or key");
  assert.deepEqual(plain(await accessLookupPlan(next, null, sub)).drop, []);
});

test("a member reads only their own row; missing reads as not listed, an error or a bad row reads as nobody", async () => {
  const rows = { [sha("a@example.test")]: { id: "mw" }, [sha("bad@example.test")]: { id: 7 } };
  assert.deepEqual(plain(await accessReadMine(rowsDb(rows), "A@example.test", sub)), { members: { "a@example.test": "mw" } });
  assert.equal(accessWho(await accessReadMine(rowsDb(rows), "a@example.test", sub), "a@example.test"), "mw");
  assert.deepEqual(plain(await accessReadMine(rowsDb(rows), "b@example.test", sub)), { members: {} });
  assert.equal(await accessReadMine(rowsDb(rows), "bad@example.test", sub), null);
  assert.equal(await accessReadMine(rowsDb("error"), "a@example.test", sub), null);
  assert.equal(await accessReadMine(null, "a@example.test", sub), null);
  assert.equal(await accessReadMine(rowsDb(rows), "", sub), null);
});

test("the saved 'me' follows the list: list wins, a list id clears once the address leaves, a menu pick stays, errors change nothing", () => {
  const listed = { members: { "a@example.test": "mw" } }, gone = { members: {} };
  assert.deepEqual(plain(accessMeFrom({}, listed, "a@example.test")), { me: "mw", src: "list" });
  assert.deepEqual(plain(accessMeFrom({ me: "sv", src: "" }, listed, "a@example.test")), { me: "mw", src: "list" });
  assert.deepEqual(plain(accessMeFrom({ me: "mw", src: "list" }, gone, "a@example.test")), { me: "", src: "", cleared: true });
  assert.deepEqual(plain(accessMeFrom({ me: "sv", src: "" }, gone, "a@example.test")), { me: "sv", src: "" });
  assert.deepEqual(plain(accessMeFrom({ me: "mw", src: "list" }, null, "a@example.test")), { me: "mw", src: "list" });
  assert.equal(accessMeFrom({}, gone, "a@example.test"), null);
  assert.equal(accessMeFrom(undefined, null, ""), null);
});

test("the app never reads the whole list for identity; only the commissioner's editor and save read it", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const uses = src.split("accessRead(").length - 1, def = src.includes("async function accessRead(db)");
  assert.equal(def, true);
  assert.equal(uses, 2, "the definition plus saveAccess only");
  assert.match(src, /accessReadMine\(dbRef\.current, window\.FCBB_EMAIL\)/);
  assert.match(src, /else if \(v === false\) \{ setMeLocal\(""\); \}/, "a cleared id also clears the device copy");
});

test("header (Max's one-row header): the I'm picker hides by the roster check, never a typed address list", () => {
  const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
  const at = src.indexOf('<div className="hdr-me"'), line = src.slice(src.lastIndexOf("\n", at), src.indexOf("\n", at));
  assert.ok(at > 0, "header picker found");
  assert.match(line, /accessWho\(store\.roster, window\.FCBB_EMAIL\) && meNow \? null :/);
  assert.doesNotMatch(line, /@[a-z0-9-]+\.[a-z]{2,}/i, "no addresses in the header");
  assert.match(line, /className="when-wk"/, "Max's header layout kept");
});
