import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { createKernel } from "unkernel/node";
import { scenarios } from "../src/scenarios.ts";

test("each browser scenario boots and runs in Node", { timeout: 180000 }, async () => {
  const image = "image/ipso-tier-a.erofs";
  assert.equal(existsSync(image), true, "run npm run build:image first");
  const vm = await createKernel({
    distro: { kind: "file", path: image },
    memoryMiB: 1024,
  });
  try {
    const version = await vm.exec("ipso", ["--version"], { user: "root" });
    assert.equal(version.exitCode, 0);
    for (const scenario of scenarios) {
      const result = await vm.exec("sh", ["-lc", scenario.verify], { user: "root" });
      assert.equal(result.exitCode, 0, `${scenario.id}: ${result.stdout}\n${result.stderr}`);
    }
  } finally {
    await vm.stop();
  }
});
