// Loads the app's own code into a Node vm sandbox so tests exercise the real functions, not copies.
// Nothing here touches the network, Firebase or the browser.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const appPath = rel => path.join(ROOT, rel);
const read = rel => fs.readFileSync(appPath(rel), "utf8");

// index.html: the league core (pure parsing + scoring) through the end of the logic section.
const CORE_START = "/* ==== league core: parsing + scoring (pure functions) ==== */";
const CORE_END = "/* ==== Fantasy CBB — UI ==== */";

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

/** a sandbox holding scraper.js + the index.html logic block, sharing globals the way the page does */
export function loadApp() {
  const html = read("fantasy/index.html");
  const a = html.indexOf(CORE_START), b = html.indexOf(CORE_END);
  if (a < 0 || b < 0 || b <= a) throw new Error("index.html section markers moved; update tests/helpers/load.mjs");
  const noop = () => {};
  const ctx = {
    console,
    React: { useState: noop, useEffect: noop, useMemo: noop, useRef: noop, useCallback: noop, createElement: noop },
    htm: { bind: () => () => null },
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read("fantasy/scraper.js"), ctx, { filename: "fantasy/scraper.js" });
  vm.runInContext(html.slice(a, b), ctx, { filename: "fantasy/index.html" });
  // top-level const/let/function live in the realm's script scope; this reads them by name
  ctx.get = name => vm.runInContext(name, ctx);
  ctx.run = code => vm.runInContext(code, ctx);
  return ctx;
}

/** fb.js is an ES module served to the browser; load its encode/decode without a bundler */
export function loadFb() {
  const src = read("fantasy/fb.js").replace(/^export\s+/gm, "");
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + "\n;globalThis.__fb = { encode, decode };", ctx, { filename: "fantasy/fb.js" });
  return ctx.__fb;
}
