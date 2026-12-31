import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PLAYGROUND_HEADERS, applyPlaygroundHeaders } from "../worker/headers.js";

test("playground headers isolate the origin and allow wasm", () => {
  const headers = applyPlaygroundHeaders(new Headers());
  assert.equal(headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.equal(headers.get("Cross-Origin-Embedder-Policy"), "require-corp");
  const policy = Object.fromEntries(headers.get("Content-Security-Policy").split("; ").map((rule) => [rule.split(" ", 1)[0], rule]));
  assert.equal(policy["default-src"], "default-src 'self'");
  assert.equal(policy["script-src"], "script-src 'self' 'wasm-unsafe-eval'");
  assert.equal(policy["connect-src"], "connect-src 'self'");
  assert.equal(PLAYGROUND_HEADERS["X-Content-Type-Options"], "nosniff");
});

test("inline styles are allowed for the terminal, and nothing else is", () => {
  const rules = PLAYGROUND_HEADERS["Content-Security-Policy"].split("; ");
  assert.deepEqual(rules.filter((rule) => rule.includes("'unsafe-inline'")), ["style-src 'self' 'unsafe-inline'"]);
});

test("the Worker runs before static assets so pages get the playground headers", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.equal(config.assets.run_worker_first, true);
});
