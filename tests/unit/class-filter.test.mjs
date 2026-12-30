// Stats > Players: filter by class (claude/class-filter, Dec 30). Torvik and CBB Analytics offer this; the app stored the class but never used it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadApp, appPath } from "../helpers/load.mjs";

const app = loadApp(), normClass = app.get("normClass");
const html = fs.readFileSync(appPath("fantasy/index.html"), "utf8");
const pl = (() => { const a = html.indexOf("function Players({ S })"); return html.slice(a, html.indexOf("\n}\n", a)); })();
const J = x => JSON.parse(JSON.stringify(x));

test("reads every common spelling, flags redshirts, refuses the rest", () => {
  for (const [y, c] of [["Fr.", "FR"], ["FR", "FR"], ["Freshman", "FR"], ["So.", "SO"], ["Jr", "JR"], ["Senior", "SR"], ["Gr.", "GR"], ["Graduate", "GR"], ["5th", "GR"]])
    assert.deepEqual(J(normClass(y)), { c, rs: false }, y);
  assert.deepEqual(J(normClass("R-Fr.")), { c: "FR", rs: true });
  assert.deepEqual(J(normClass("RS SO")), { c: "SO", rs: true });
  assert.deepEqual(J(normClass("Redshirt Junior")), { c: "JR", rs: true });
  for (const y of ["", " ", "RS", "RJ", "X", null, undefined, 3]) assert.equal(normClass(y), null, String(y));
});

test("the Players filter keeps only the chosen class; any class keeps everyone; an unreadable class only shows under any class", () => {
  const expr = pl.match(/&& \(cls === "all" \|\| \(normClass\(r\.yr\) \|\| \{\}\)\.c === cls\)/);
  assert.ok(expr, "filter clause");
  const keep = (rows, cls) => rows.filter(r => (cls === "all" || (normClass(r.yr) || {}).c === cls)).map(r => r.name);
  const rows = [{ name: "A", yr: "Fr." }, { name: "B", yr: "R-Fr." }, { name: "C", yr: "Sr." }, { name: "D", yr: "" }];
  assert.deepEqual(keep(rows, "FR"), ["A", "B"]);
  assert.deepEqual(keep(rows, "SR"), ["C"]);
  assert.deepEqual(keep(rows, "all"), ["A", "B", "C", "D"]);
});

test("the dropdown lists five classes and resets to page 1 when changed", () => {
  assert.match(pl, /<select className="pl-sel" value=\$\{cls\} onChange=\$\{e => setCls\(e\.target\.value\)\} aria-label="Class"><option value="all">Any class<\/option>/);
  assert.match(pl, /useEffect\(\(\) => setPage\(0\), \[q, conf, team, pos, own, minG, cls, sort\]\);/);
  assert.deepEqual(Object.keys(app.get("CLASS_LBL")), ["FR", "SO", "JR", "SR", "GR"]);
});

test("each Players row shows the class beside the position, with a redshirt mark, and the dropdown counts each class", () => {
  assert.match(pl, /\$\{\(k => k \? html`<em className="pl-yr" title=\$\{CLASS_ONE\[k\.c\] \+ \(k\.rs \? ", redshirt" : ""\)\}>\$\{k\.c\}\$\{k\.rs \? "·RS" : ""\}<\/em>` : null\)\(normClass\(r\.yr\)\)\}/);
  assert.deepEqual(Object.values(app.get("CLASS_ONE")), ["Freshman", "Sophomore", "Junior", "Senior", "Grad student"]);
  // the count code, run on sample rows
  const m = pl.match(/const clsN = useMemo\(\(\) => \{ (const n = \{\}; all\.forEach\(r => \{ const k = normClass\(r\.yr\); if \(k\) n\[k\.c\] = \(n\[k\.c\] \|\| 0\) \+ 1; \}\); return n;) \}, \[all\]\);/);
  assert.ok(m, "count code");
  const count = new Function("all", "normClass", m[1]);
  assert.deepEqual(J(count([{ yr: "Fr." }, { yr: "R-Fr." }, { yr: "Sr." }, { yr: "" }], normClass)), { FR: 2, SR: 1 });
  assert.match(pl, /\$\{l\}\$\{clsN\[v\] \? ` \(\$\{clsN\[v\]\}\)` : ""\}<\/option>/);
});

test("on phones the school name shortens first, so the position and class tags are never cut", () => {
  const i = html.indexOf(".pl-who .pl-sch{ min-width: 0; } .pl-who span > em{ flex: none; }");
  assert.ok(i > 0);
  // inside a phone block: the nearest block opener above it is the 640px one, and its closing "}" line comes after the rule
  const block = html.lastIndexOf("@media (max-width: 640px) {\n", i), close = html.indexOf("\n}\n", block);
  assert.ok(block > 0 && html.lastIndexOf("\n}\n", i) < block && close > i, "inside the phone block");
  assert.match(html, /\.pl-who \.pl-sch\{ font-style: normal; overflow: hidden; text-overflow: ellipsis; \}/);
});
