import assert from "node:assert/strict";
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
