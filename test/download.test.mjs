import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stories } from "../src/stories.ts";
import { follow, withGuest } from "./guest.mjs";

test("every story works in another folder with only its downloaded files", { timeout: 300000 }, (t) => withGuest(async (run) => {
  for (const story of stories) {
    await t.test(story.id, async () => {
      const zip = readFileSync(`public/files/${story.id}.zip`).toString("base64");
      const folder = `/tmp/${story.id}/ipso-${story.id}`;
      const ready = await run(`set -e
mkdir /tmp/${story.id}
cd /tmp/${story.id}
echo ${zip} | base64 -d > story.zip
python3 -m zipfile -e story.zip .
cd ${folder}
${story.before}`);
      assert.equal(ready.exit, 0, `unpack: ${ready.output}`);
      await follow(run, story, folder);
    });
  }
}));
