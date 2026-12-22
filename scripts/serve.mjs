import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { applyPlaygroundHeaders } from "../worker/headers.js";

const root = new URL("../dist", import.meta.url).pathname;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".erofs": "application/octet-stream",
};

function send(res, status, headers, body) {
  applyPlaygroundHeaders(headers);
  res.writeHead(status, Object.fromEntries(headers.entries()));
  if (body) res.end(body);
  else res.end();
}

createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  let path = normalize(join(root, url.pathname === "/" ? "/index.html" : url.pathname));
  if (!path.startsWith(root)) {
    send(res, 403, new Headers(), "forbidden");
    return;
  }
  if (!existsSync(path) || statSync(path).isDirectory()) {
    path = join(root, "index.html");
  }
  const stat = statSync(path);
  const headers = new Headers({
    "Content-Type": types[extname(path)] || "application/octet-stream",
    "Accept-Ranges": "bytes",
  });
  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      send(res, 416, headers);
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : stat.size - 1;
    headers.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    headers.set("Content-Length", String(end - start + 1));
    applyPlaygroundHeaders(headers);
    res.writeHead(206, Object.fromEntries(headers.entries()));
    createReadStream(path, { start, end }).pipe(res);
    return;
  }
  headers.set("Content-Length", String(stat.size));
  applyPlaygroundHeaders(headers);
  res.writeHead(200, Object.fromEntries(headers.entries()));
  createReadStream(path).pipe(res);
}).listen(4173, "127.0.0.1", () => {
  console.log("http://127.0.0.1:4173");
});
