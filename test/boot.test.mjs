import assert from "node:assert/strict";
import test from "node:test";
import { locate, progress } from "../src/session.ts";
import { prepare, stories, workdir } from "../src/stories.ts";
import { openTerminal, withGuest } from "./guest.mjs";

test("every step of every story does in the terminal what the page says", { timeout: 300000 }, (t) => withGuest(async (run, vm) => {
  for (const story of stories) {
    await t.test(story.id, async () => {
      const ready = await run(prepare(story));
      assert.equal(ready.exit, 0, `prepare: ${ready.output}`);
      const { term, session, commands, text } = await openTerminal(vm, workdir(story), { cols: 72, rows: 30 });
      for (const step of story.steps) {
        const from = commands.length;
        await session.type(step.command.split("\n"));
        const ran = commands.slice(from);
        const results = ran.map((command, line) => progress(step, line, command));
        assert.deepEqual(results.at(-1), { line: ran.length - 1, expected: true }, `${step.title}:\n${text()}`);
        for (const part of step.look) {
          const pieces = locate(term, ran, part);
          const shown = pieces.map(({ line, x, width }) => term.buffer.normal.getLine(line).translateToString(false, x, x + width)).join("");
          assert.equal(shown, part, `${step.title}:\n${text()}`);
        }
        if (step.look.length === 0) assert.ok(ran.every(({ start, end, open }) => start.line === end.line && !open), `${step.title}:\n${text()}`);
      }
      for (const command of story.tries) {
        await session.type([command]);
        assert.equal(commands.at(-1).text, command);
        assert.equal(commands.at(-1).exit, 0, `${command}:\n${text()}`);
      }
      session.close();
      const again = await run(prepare(story));
      assert.equal(again.exit, 0, `start over: ${again.output}`);
    });
  }
}));
