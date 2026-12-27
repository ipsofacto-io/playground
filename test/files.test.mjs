import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import { stories } from "../src/stories.ts";

const list = (folder) => readdirSync(folder, { recursive: true }).filter((path) => statSync(`${folder}/${path}`).isFile()).sort();

test("every file that a story lists can be downloaded, and nothing else", () => {
  for (const story of stories) {
    const folder = `public/files/${story.id}`;
    assert.deepEqual(list(folder), ["README.md", ...story.files.map(([path]) => path)].sort(), story.id);
    assert.equal(readFileSync(`${folder}.zip`).subarray(0, 2).toString(), "PK", story.id);
    for (const [path] of story.files) assert.doesNotMatch(readFileSync(`${folder}/${path}`, "utf8"), /PRIVATE KEY/, path);
  }
});

test("the README of a download has every command of its story", () => {
  for (const story of stories) {
    const text = readFileSync(`public/files/${story.id}/README.md`, "utf8");
    for (const step of story.steps) assert.ok(text.includes(step.command), `${story.id}: ${step.title}`);
    assert.ok(text.includes(story.before), story.id);
  }
});
