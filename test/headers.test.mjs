import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PLAYGROUND_HEADERS, applyPlaygroundHeaders } from "../worker/headers.js";

test("playground headers isolate the origin and allow wasm", () => {
  const headers = applyPlaygroundHeaders(new Headers());
  assert.equal(headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.equal(headers.get("Cross-Origin-Embedder-Policy"), "require-corp");
  assert.match(headers.get("Content-Security-Policy"), /'wasm-unsafe-eval'/);
  assert.match(headers.get("Content-Security-Policy"), /default-src 'self'/);
  assert.equal(PLAYGROUND_HEADERS["X-Content-Type-Options"], "nosniff");
});

test("the Worker runs before static assets so pages get the playground headers", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.equal(config.assets.run_worker_first, true);
});
