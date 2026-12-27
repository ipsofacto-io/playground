// Writes the files of every story to public/files, to read and download on the story's page.
// They come out of the guest, so they are the files that the commands on the page work with.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createKernel } from "unkernel/node";
import { people, setUp, stories, workdir } from "../src/stories.ts";

const { version } = JSON.parse(readFileSync("sources.json", "utf8")).ipso;
const out = "public/files";

const block = (commands) => `\`\`\`sh\n${commands}\n\`\`\``;

function readme(story) {
  const commands = [story.before, ...story.steps.map((step) => step.command)].join("\n");
  const start = [
    `Install [ipso ${version}](https://github.com/ipsofacto-io/ipso/releases/tag/v${version}) and open a terminal in this folder. The commands are for Linux and macOS. On Windows, use WSL.`,
    commands.includes("sed -i") && "On macOS, write `sed -i ''` where a command says `sed -i`.",
    commands.includes("python3") && "You also need Python 3.",
    commands.includes("openssl") && "You also need OpenSSL. The commands below make a key pair for Nadia, and put the private key in a new folder next to this one.",
    story.before && `Then run:\n\n${block(story.before)}`,
  ];
  const steps = story.steps.map((step, index) => [
    `### ${index + 1}. ${step.title}`,
    `**${people[step.who].name}.** ${step.why}`,
    block(step.command),
    step.exit ? `${step.seen} (The command ends with exit code ${step.exit}.)` : step.seen,
  ]);
  return [
    `# ${story.title}`,
    story.happened,
    `**How it usually goes wrong.** ${story.trouble}`,
    `**What ipso changes.** ${story.help}`,
    "## Who’s involved",
    story.cast.map(([id, wants]) => `- **${people[id].name}**, ${people[id].role}. ${wants}`).join("\n"),
    "## The files",
    story.files.map(([path, what]) => `- \`${path}\`: ${what}`).join("\n"),
    "## Before you start",
    ...start,
    "## The steps",
    "The commands change some of these files. To start over, unpack the download again.",
    ...steps.flat(),
    "## What ipso doesn’t do here",
    story.limit,
    `Do this in your own repository: [${story.docs[0]}](${story.docs[1]})`,
  ].filter(Boolean).join("\n\n") + "\n";
}

const vm = await createKernel({ distro: { kind: "file", path: "image/ipso-tier-a.erofs" }, memoryMiB: 1024 });
const run = async (text) => {
  const { exitCode, stdout, stderr } = await vm.exec("sh", ["-lc", text], { user: "root" });
  if (exitCode) throw new Error(`${text}\n${stderr}`);
  return stdout ?? "";
};

try {
  rmSync(out, { recursive: true, force: true });
  for (const story of stories) {
    const folder = join(out, story.id);
    await run(setUp(story));
    for (const [path] of story.files) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), Buffer.from(await run(`base64 '${workdir(story)}/${path}'`), "base64"));
    }
    writeFileSync(join(folder, "README.md"), readme(story));
    execFileSync("python3", ["scripts/zip-folder.py", folder, `${folder}.zip`]);
  }
} finally {
  await vm.stop();
}
console.log(`wrote the files of ${stories.length} stories to ${out}`);
