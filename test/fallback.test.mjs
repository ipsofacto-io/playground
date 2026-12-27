import assert from "node:assert/strict";
import test from "node:test";
import { dockerCommand } from "../src/support.ts";

test("the fallback command starts the local core sandbox", () => {
  assert.match(dockerCommand(), /sandbox\/launch\.sh core/);
});
