// Home's news and highlights never go blank between weeks or in a slow news stretch, and YouTube results are not lost.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
const line = start => { const i = html.indexOf(start); assert.ok(i > 0, start + " not found"); return html.slice(i, html.indexOf("\n", i)); };
const addDays = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const ctx = vm.createContext({ addDays, Date });
vm.runInContext([line("const hlRecent = "), line("const nwFresh = "), line("const nwRecent = "), line("async function ytSave("), line("let YTQ = "), line("const ytSaveQ = "), line("const ytMissOk = "),
  "globalThis.x = { hlRecent, nwRecent, ytSaveQ, ytMissOk };"].join("\n"), ctx);
const { hlRecent, nwRecent, ytSaveQ, ytMissOk } = ctx.x;

test("a new week with no clips shows the two weeks before it", () => {
  const c = ["2026-12-08", "2026-12-19", "2026-12-22"].map(date => ({ date }));
  assert.deepEqual([...hlRecent(c, "2026-12-28", "2027-01-03")].map(x => x.date), ["2026-12-19", "2026-12-22"]);
  assert.deepEqual([...hlRecent([...c, { date: "2026-12-29" }], "2026-12-28", "2027-01-03")].map(x => x.date), ["2026-12-29"]);
});
test("slow news stretch: older stories fill in; a busy one shows only fresh ones", () => {
  const at = h => ({ at: Date.now() - h * 36e5 });
  assert.equal(nwRecent([at(80), at(90), at(300)], 48, 4).length, 2);
  assert.equal(nwRecent([at(1), at(2), at(3), at(4), at(90)], 48, 4).length, 4);
});
test("videos found at the same moment are all saved", async () => {
  let data = null; const wait = () => new Promise(r => setTimeout(r, 2));
  const db = { doc: () => ({ get: async () => { await wait(); const d = data; return { exists: !!d, data: () => d }; }, set: async d => { await wait(); data = d; } }) };
  await Promise.all(["a", "b", "c"].map(k => ytSaveQ(db, k, { id: k })));
  assert.deepEqual(Object.keys(data.v).sort(), ["a", "b", "c"]);
});
test("an early miss is retried after 12 hours, a late one after a week", () => {
  const g = Date.parse("2026-12-22T00:00:00Z"), D = 864e5;
  assert.equal(ytMissOk({ at: g + D }, "2026-12-22", g + D + 6 * 36e5), true);
  assert.equal(ytMissOk({ at: g + D }, "2026-12-22", g + D + 13 * 36e5), false);
  assert.equal(ytMissOk({ at: g + 6 * D }, "2026-12-22", g + 9 * D), true);
});
