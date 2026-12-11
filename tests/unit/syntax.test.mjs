// Every inline script parses, and each versioned file is referenced with one ?v= everywhere.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { appPath } from "../helpers/load.mjs";

const PAGES = ["fantasy/index.html", "gamecast.html", "fantasy/backup.html", "fantasy/import.html"];
const SCRIPTS = ["fantasy/scraper.js", "fantasy/shim.js", "fantasy/sw.js"];

function inlineScripts(html) {
  const out = []; const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || "";
    if (/\bsrc=/.test(attrs) || !m[2].trim()) continue;
    const type = (/type=["']?([^"'\s>]+)/.exec(attrs) || [])[1] || "";
    if (type && !/^(text\/javascript|module)$/i.test(type)) continue;
    out.push({ code: m[2], module: /module/i.test(type), line: html.slice(0, m.index).split("\n").length });
  }
  return out;
}

for (const page of PAGES) {
  test(`${page}: every inline script parses`, () => {
    if (!fs.existsSync(appPath(page))) return;
    const scripts = inlineScripts(fs.readFileSync(appPath(page), "utf8"));
    assert.ok(scripts.length > 0);
    for (const s of scripts) {
      if (s.module) continue; // modules can use import/export; covered by the smoke test
      assert.doesNotThrow(() => new vm.Script(s.code, { filename: `${page}:${s.line}` }), `${page} script at line ${s.line}`);
    }
  });
}

for (const f of SCRIPTS) {
  test(`${f} parses`, () => { assert.doesNotThrow(() => new vm.Script(fs.readFileSync(appPath(f), "utf8"), { filename: f })); });
}

test("each versioned file uses one ?v= everywhere it is referenced", () => {
  const sources = ["fantasy/index.html", "fantasy/shim.js", "fantasy/sw.js", "fantasy/manifest.webmanifest"]
    .filter(f => fs.existsSync(appPath(f))).map(f => fs.readFileSync(appPath(f), "utf8")).join("\n");
  const seen = {}; const re = /([A-Za-z0-9_\-]+\.(?:js|png|svg|webmanifest))\?v=(\d+)/g; let m;
  while ((m = re.exec(sources))) (seen[m[1]] = seen[m[1]] || new Set()).add(m[2]);
  const mixed = Object.entries(seen).filter(([, v]) => v.size > 1).map(([k, v]) => `${k}: ${[...v].join(", ")}`);
  assert.deepEqual(mixed, [], "a file is referenced with two different versions");
});
