import assert from "node:assert/strict";
import test from "node:test";
import { prepare, stories } from "../src/stories.ts";
import { follow, withGuest } from "./guest.mjs";

test("every step of every story does what the page says", { timeout: 300000 }, (t) => withGuest(async (run) => {
  for (const story of stories) {
    await t.test(story.id, async () => {
      const ready = await run(prepare(story));
      assert.equal(ready.exit, 0, `prepare: ${ready.output}`);
      await follow(run, story);
      const again = await run(prepare(story));
      assert.equal(again.exit, 0, `start over: ${again.output}`);
    });
  }
}));
