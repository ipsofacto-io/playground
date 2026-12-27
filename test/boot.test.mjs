import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { createKernel } from "unkernel/node";
import { prepare, script, stories } from "../src/stories.ts";

test("every step of every story does what the page says", { timeout: 300000 }, async (t) => {
  const image = "image/ipso-tier-a.erofs";
  assert.equal(existsSync(image), true, "run npm run build:image first");
  const vm = await createKernel({
    distro: { kind: "file", path: image },
    memoryMiB: 1024,
  });
  const run = async (text) => {
    const result = await vm.exec("sh", ["-lc", text], { user: "root" });
    return { exit: result.exitCode, output: [result.stdout, result.stderr].filter(Boolean).join("\n").trim() };
  };
  try {
    for (const story of stories) {
      await t.test(story.id, async () => {
        const ready = await run(prepare(story));
        assert.equal(ready.exit, 0, `prepare: ${ready.output}`);
        for (const step of story.steps) {
          const { exit, output } = await run(script(story, step.command));
          assert.equal(exit, step.exit, `${step.title}: ${output}`);
          for (const text of step.look) assert.ok(output.includes(text), `${step.title}: no "${text}" in\n${output}`);
          if (step.look.length === 0) assert.equal(output, "", step.title);
        }
        for (const command of story.tries) {
          const { exit, output } = await run(script(story, command));
          assert.ok(exit < 126, `${command}: ${output}`);
        }
        const again = await run(prepare(story));
        assert.equal(again.exit, 0, `start over: ${again.output}`);
      });
    }
  } finally {
    await vm.stop();
  }
});
