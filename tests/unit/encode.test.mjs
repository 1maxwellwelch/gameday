// fb.js storage encoding: every Firestore doc is { simple top-level fields, _j: full JSON }.
import test from "node:test";
import assert from "node:assert/strict";
import { loadFb } from "../helpers/load.mjs";

const { encode, decode } = loadFb();
const plain = o => JSON.parse(JSON.stringify(o));

test("encode keeps simple top-level fields and the full JSON in _j", () => {
  const doc = { week: 6, name: "x", ok: true, none: null, tags: ["a", "b"], nested: { a: [[1, 2], [3]] }, grid: [[1, 2]] };
  const e = plain(encode(doc));
  assert.equal(e.week, 6); assert.equal(e.name, "x"); assert.equal(e.ok, true); assert.equal(e.none, null);
  assert.deepEqual(e.tags, ["a", "b"]);
  assert.equal(e.nested, undefined, "objects live only in _j");
  assert.equal(e.grid, undefined, "nested arrays live only in _j");
  assert.deepEqual(JSON.parse(e._j), doc);
});

test("decode round-trips nested arrays", () => {
  const doc = { rosters: { mw: [[{ name: "A" }]], sv: [] }, list: [1, [2, [3]]] };
  assert.deepEqual(plain(decode(encode(doc))), doc);
});

test("long arrays stay out of the top-level fields", () => {
  const long = Array.from({ length: 201 }, (_, i) => i);
  const e = encode({ long });
  assert.equal(e.long, undefined);
  assert.deepEqual(plain(decode(e)).long, long);
});

test("decode tolerates old docs without _j, broken _j and missing docs", () => {
  assert.deepEqual(plain(decode({ a: 1, b: "x" })), { a: 1, b: "x" });
  assert.deepEqual(plain(decode({ a: 1, _j: "{not json" })), { a: 1 });
  assert.equal(decode(undefined), undefined);
  assert.equal(decode(null), null);
});

test("an incoming _j field is never double-wrapped", () => {
  const e = encode({ a: 1, _j: "stale" });
  assert.deepEqual(JSON.parse(e._j), { a: 1, _j: "stale" });
  assert.notEqual(e._j, "stale");
});
