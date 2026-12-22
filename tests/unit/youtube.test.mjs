// YouTube cache: saving one found video must keep every other saved video.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// ytSave lives in the UI block; it is self-contained, so lift just that function out of the page.
const html = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
const src = (html.match(/^async function ytSave\(db, k, rec\) \{.*\}$/m) || [])[0];
assert.ok(src, "ytSave not found in fantasy/index.html");
const ytSave = vm.runInNewContext(`(${src})`);

/** A fake doc store with the app's own shallow merge: { ...old, ...new } at the top level only. */
function fakeDb(init) {
  let data = init;
  const doc = () => ({
    get: async () => ({ exists: !!data, data: () => data }),
    set: async (d, opt) => { data = opt && opt.merge ? { ...(data || {}), ...d } : d; },
  });
  return { doc, read: () => data };
}

test("saving a video keeps the videos already saved", async () => {
  const db = fakeDb({ v: { test_player_20261101: { id: "aaa", at: 1 }, other_player_20261102: { id: null, at: 2 } } });
  await ytSave(db, "new_player_20261103", { id: "bbb", at: 3 });
  const v = db.read().v;
  assert.deepEqual(Object.keys(v).sort(), ["new_player_20261103", "other_player_20261102", "test_player_20261101"]);
  assert.equal(v.test_player_20261101.id, "aaa");
  assert.equal(v.new_player_20261103.id, "bbb");
});

test("saving into an empty cache creates it", async () => {
  const db = fakeDb(undefined);
  await ytSave(db, "test_player_20261101", { id: "aaa", at: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(db.read())), { v: { test_player_20261101: { id: "aaa", at: 1 } } });
});
