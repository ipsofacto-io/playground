// The guest reads its image in pieces while it runs. The name holds the hash of the image, so a deploy never replaces
// the file under a tab that is still open.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function imageName() {
  const digest = readFileSync(new URL("../image/ipso-tier-a.erofs.sha256", import.meta.url), "utf8").slice(0, 64);
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("run npm run build:image first");
  return `ipso-tier-a-${digest}.erofs`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(imageName());
