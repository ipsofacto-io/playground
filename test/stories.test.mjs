import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { people, stories } from "../src/stories.ts";

test("each story introduces its people before they act, and says what changed for them", () => {
  assert.equal(new Set(stories.map((story) => story.id)).size, stories.length);
  for (const story of stories) {
    const cast = story.cast.map(([id]) => id);
    for (const id of [...cast, ...story.steps.map((step) => step.who)]) assert.ok(people[id], `${story.id}: ${id}`);
    for (const [id] of story.after) assert.ok(cast.includes(id), `${story.id}: ${id} has an ending but no introduction`);
    for (const { who } of story.steps) {
      assert.ok(who === "ci" || cast.includes(who), `${story.id}: ${who} acts but is not introduced`);
    }
  }
});

test("every line of a step is a command of its own, because the page types them one by one", () => {
  for (const story of stories) {
    for (const step of story.steps) {
      const lines = step.command.split("\n");
      assert.equal(new Set(lines).size, lines.length, `${story.id}: ${step.title}`);
      for (const line of lines) assert.equal(spawnSync("bash", ["-n", "-c", line]).status, 0, `${story.id}: ${line}`);
    }
  }
});

test("a step that stops shows it, and a step that passes does not hide a failure", () => {
  for (const story of stories) {
    for (const step of story.steps) {
      if (step.exit !== 0) assert.equal(step.verdict, "stopped", `${story.id}: ${step.title}`);
    }
  }
});
