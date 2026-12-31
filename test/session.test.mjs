import assert from "node:assert/strict";
import test from "node:test";
import { locate, output, progress } from "../src/session.ts";
import { openTerminal, withGuest } from "./guest.mjs";

const folder = "/work/shell";
const brief = ({ text, exit }) => ({ text, exit });

test("a step ends with its last line, or with the first line that fails", () => {
  const step = { command: "cp a b\nipso check", exit: 1 };
  assert.deepEqual(progress(step, 0, { text: "cp a b", exit: 0 }), { line: 0 });
  assert.deepEqual(progress(step, 1, { text: "ipso check", exit: 1 }), { line: 1, expected: true });
  assert.deepEqual(progress(step, 1, { text: "ipso check", exit: 0 }), { line: 1, expected: false });
  assert.deepEqual(progress(step, 0, { text: "cp a b", exit: 1 }), { line: 0, expected: false });
});

test("only the commands of the step count, in their order", () => {
  const step = { command: "cp a b\nipso check", exit: 0 };
  assert.equal(progress(step, 1, { text: "ls", exit: 0 }), null);
  assert.equal(progress(step, 0, { text: "ipso check", exit: 0 }), null);
  assert.deepEqual(progress(step, 1, { text: "cp a b", exit: 0 }), { line: 0 });
  assert.deepEqual(progress({ command: "ipso check", exit: 0 }, 0, { text: " ipso  check ", exit: 0 }), { line: 0, expected: true });
});

test("the shell in the page behaves like a terminal", { timeout: 120000 }, (t) => withGuest(async (run, vm) => {
  await run(`mkdir -p ${folder}`);
  const terminal = await openTerminal(vm, folder, { cols: 40, rows: 12 });
  const { term, session, commands, press, text } = terminal;
  const since = (from) => commands.slice(from).map(brief);

  await t.test("it’s a real terminal of the guest", async () => {
    await press("tty; stty size\r");
    assert.match(text(), /^shell \$ tty; stty size\n\/dev\/pts\/\d+\n12 40\nshell \$$/);
    term.resize(50, 14);
    await press("stty size\r");
    assert.match(text(), /\n14 50\n/);
  });

  await t.test("typed commands count as much as the ones from a button", async () => {
    const from = commands.length;
    await press("echo 'è; \\n \"x\"'\r");
    await session.type(["false"]);
    assert.deepEqual(since(from), [{ text: "echo 'è; \\n \"x\"'", exit: 0 }, { text: "false", exit: 1 }]);
  });

  await t.test("lines that are pasted together are separate commands", async () => {
    const from = commands.length;
    // This is what a terminal sends for a paste.
    term.input("\x1b[200~false\recho $?\x1b[201~");
    await press("\r", 2);
    assert.deepEqual(since(from), [{ text: "false", exit: 1 }, { text: "echo $?", exit: 0 }]);
    assert.equal(locate(term, [commands.at(-1)], "1").length, 1);
  });

  await t.test("a button stops at the first line that fails", async () => {
    const from = commands.length;
    await session.type(["true", "false", "echo never"]);
    assert.deepEqual(since(from), [{ text: "true", exit: 0 }, { text: "false", exit: 1 }]);
  });

  await t.test("an empty line and Ctrl-C at the prompt are not commands", async () => {
    const from = commands.length;
    term.input("\r\x03\r");
    await press("true\r");
    assert.deepEqual(since(from), [{ text: "true", exit: 0 }]);
  });

  await t.test("a button leaves out what somebody has started to write", async () => {
    for (const keys of ["rm -rf ", "echo 'open\r", "x\x01"]) {
      const from = commands.length;
      term.input(keys);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await session.type(["true"]);
      assert.deepEqual(since(from), [{ text: "true", exit: 0 }], JSON.stringify(keys));
    }
  });

  await t.test("Esc changes the next key, but not what comes after a button or after leaving the terminal", async () => {
    const from = commands.length;
    for (const key of ["echo one two", "\x1b", "b"]) term.input(key);
    await press("X\r");
    term.input("\x1b");
    await session.type(["true"]);
    term.input("\x1b");
    session.leave();
    await press("true\r");
    assert.deepEqual(since(from), [{ text: "echo one Xtwo", exit: 0 }, { text: "true", exit: 0 }, { text: "true", exit: 0 }]);
  });

  await t.test("a button works after a change of folder", async () => {
    await press("cd /tmp\r");
    const from = commands.length;
    await session.type(["pwd"]);
    assert.deepEqual(since(from), [{ text: `cd ${folder}`, exit: 0 }, { text: "pwd", exit: 0 }]);
    assert.equal(commands.at(-1).folder, folder);
  });

  await t.test("a button does nothing while a program runs, and Ctrl-C stops the program", async () => {
    const from = commands.length;
    term.input("sleep 20\r");
    await new Promise((resolve) => setTimeout(resolve, 300));
    await session.type(["echo never"]);
    await press("\x03");
    assert.deepEqual(since(from), [{ text: "sleep 20", exit: 130 }]);
  });

  await t.test("a mark that a program prints doesn’t break the page, and neither does a prompt that comes back", async () => {
    const from = commands.length;
    await press("printf '\\033]133;C\\007\\033]133;C;0;%%\\007'\r");
    const running = session.type(["sleep 0.3", "true"]);
    term.write("\x1b]133;B\x07");
    await running;
    assert.deepEqual(since(from).slice(-2), [{ text: "sleep 0.3", exit: 0 }, { text: "true", exit: 0 }]);
  });

  await t.test("text is found again after the terminal gets narrower", async () => {
    await session.type(["echo one two three four five six"]);
    const command = commands.at(-1);
    const read = () => locate(term, [command], "three four five").map(({ line, x, width }) => term.buffer.normal.getLine(line).translateToString(false, x, x + width));
    assert.deepEqual(read(), ["three four five"]);
    term.resize(16, 14);
    assert.deepEqual(read(), ["three fo", "ur five"]);
    assert.equal(output(term, command), "one two three four five six");
    assert.deepEqual(locate(term, [command], "echo"), []);
  });

  await t.test("exit ends the shell, and a new one finds the same files", async () => {
    await session.type(["touch kept"]);
    term.input("exit\r");
    await terminal.ended();
    const next = await openTerminal(vm, folder);
    await next.press("ls\r");
    assert.match(next.text(), /\nkept\n/);
    // Ctrl-D ends the shell without a command, and then a button has nothing to type into.
    next.term.input("\x04");
    await next.ended();
    assert.equal(next.busy(), true);
  });
}));
