import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import headless from "@xterm/headless";
import { createKernel } from "unkernel/node";
import { openSession, shell } from "../src/session.ts";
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
    }, vm);
  } finally {
    await vm.stop();
  }
}

/** Opens the shell of a story as the page does, in a terminal that nobody sees. */
export async function openTerminal(vm, folder, size = { cols: 80, rows: 30 }) {
  const term = new headless.Terminal({ ...size, scrollback: 5000, allowProposedApi: true });
  const pty = await vm.spawn(...shell(folder, size));
  const commands = [];
  const waiting = new Set();
  let busy = true;
  let ended = false;
  const check = () => waiting.forEach((look) => look());
  const session = openSession(term, pty, folder, {
    busy: (value) => { busy = value; check(); },
    command: (command) => { commands.push(command); check(); },
    ended: () => { ended = true; check(); },
  });
  const until = (what, condition) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiting.delete(look); reject(new Error(`no ${what} after 30 s`)); }, 30000);
    const look = () => {
      if (!condition()) return;
      clearTimeout(timer);
      waiting.delete(look);
      resolve();
    };
    waiting.add(look);
    look();
  });
  const terminal = {
    term,
    pty,
    session,
    commands,
    busy: () => busy,
    idle: () => until("prompt", () => !busy),
    ended: () => until("end of the shell", () => ended),
    /** Presses keys, as a visitor does, and waits until this many more commands have ended. */
    async press(keys, count = 1) {
      const goal = commands.length + count;
      term.input(keys);
      await until(`end of ${JSON.stringify(keys)}`, () => commands.length >= goal && !busy);
    },
    text() {
      const lines = [];
      for (let line = 0; line < term.buffer.active.length; line++) lines.push(term.buffer.active.getLine(line).translateToString(true));
      return lines.join("\n").trimEnd();
    },
  };
  await terminal.idle();
  return terminal;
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
