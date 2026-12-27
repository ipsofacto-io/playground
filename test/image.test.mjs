import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import { imageName } from "../scripts/image-name.mjs";

test("the Tier A image matches its recorded SHA-256", () => {
  const image = "image/ipso-tier-a.erofs";
  const recorded = "image/ipso-tier-a.erofs.sha256";
  assert.equal(existsSync(image), true, "run npm run build:image first");
  const digest = createHash("sha256").update(readFileSync(image)).digest("hex");
  const line = readFileSync(recorded, "utf8").trim();
  assert.equal(line.startsWith(digest), true);
  assert.equal(imageName(), `ipso-tier-a-${digest}.erofs`);
  assert.equal(existsSync(`public/images/${imageName()}`), true, "the page has no image under this name");
});
