// Serves the deployable site the way the hosting build lays it out: fantasy/ at the root, plus gamecast.html.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = +(process.env.PORT || 4173);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };

function resolve(urlPath) {
  const p = decodeURIComponent(urlPath.split("?")[0]);
  if (p === "/" ) return path.join(ROOT, "fantasy/index.html");
  if (/^\/gamecast(\.html)?$/.test(p)) return path.join(ROOT, "gamecast.html");
  if (/^\/gamecast-icon/.test(p)) return path.join(ROOT, p);
  if (p.startsWith("/import")) return null; // not deployed
  const f = path.join(ROOT, "fantasy", p);
  return f.startsWith(path.join(ROOT, "fantasy")) ? f : null;
}

http.createServer((req, res) => {
  const f = resolve(req.url);
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, "127.0.0.1", () => console.log(`serving on http://127.0.0.1:${PORT}`));
