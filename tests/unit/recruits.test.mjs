// Recruits pages read fantasy/recruits/<year>.json and show recruits/hs/<img>.jpg.
// These checks catch a broken refresh of the class files before it reaches the site.
import test from "node:test"; import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
const dir = new URL("../../fantasy/recruits/", import.meta.url);
const years = readdirSync(dir).filter(f => /^\d{4}\.json$/.test(f)).map(f => f.slice(0, 4));
const html = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");
test("there is at least one class file", () => assert.ok(years.length >= 1));
for (const y of years) {
  const j = JSON.parse(readFileSync(new URL(y + ".json", dir), "utf8"));
  const cols = j.cols.split(",");
  test(`${y}: class year matches the file name`, () => assert.equal(String(j.cls), y));
  test(`${y}: every row has one value per column`, () => j.players.forEach(r => assert.equal(r.length, cols.length, r[1])));
  test(`${y}: ranks run 1..N with no gaps or repeats`, () => {
    const rk = j.players.map(r => r[cols.indexOf("rank")]);
    assert.deepEqual(rk, rk.map((_, i) => i + 1));
  });
  test(`${y}: every headshot the page asks for is in the repo`, () => {
    const missing = j.players.map(r => r[cols.indexOf("img")]).filter(Boolean).filter(id => !existsSync(new URL(`hs/${id}.jpg`, dir)));
    assert.deepEqual(missing, []);
  });
  test(`${y}: names and links look right`, () => j.players.forEach(r => {
    assert.ok(typeof r[cols.indexOf("name")] === "string" && r[cols.indexOf("name")].trim().length > 1);
    assert.match(r[cols.indexOf("url")], /^\/player\//);
  }));
  test(`${y}: the Recruits page offers this class`, () => assert.ok(new RegExp(`RC_YRS[^;\\n]*${y}`).test(html), `RC_YRS lacks ${y}`));
}
