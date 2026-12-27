import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createKernel } from "unkernel/node";
import { script } from "../src/stories.ts";

/** Starts the Linux image, and stops it when the work is done. */
export async function withGuest(work) {
  const image = "image/ipso-tier-a.erofs";
  assert.equal(existsSync(image), true, "run npm run build:image first");
  const vm = await createKernel({ distro: { kind: "file", path: image }, memoryMiB: 1024 });
  try {
    await work(async (text) => {
      const result = await vm.exec("sh", ["-lc", text], { user: "root" });
      return { exit: result.exitCode, output: [result.stdout, result.stderr].filter(Boolean).join("\n").trim() };
    });
  } finally {
    await vm.stop();
  }
}

/** Runs all steps, and then the commands that the page suggests to try. */
export async function follow(run, story, folder) {
  for (const step of story.steps) {
    const { exit, output } = await run(script(story, step.command, folder));
    assert.equal(exit, step.exit, `${step.title}: ${output}`);
    for (const text of step.look) assert.ok(output.includes(text), `${step.title}: no "${text}" in\n${output}`);
    if (step.look.length === 0) assert.equal(output, "", step.title);
  }
  for (const command of story.tries) {
    const { exit, output } = await run(script(story, command, folder));
    assert.equal(exit, 0, `${command}: ${output}`);
  }
}
