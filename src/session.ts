// One shell of the guest in one terminal. There is no DOM in here, so the tests run the same code in Node.
import type { IMarker, Terminal } from "@xterm/xterm";

/** The part of an unkernel terminal session that this file uses. */
export type Pty = {
  output: ReadableStream<Uint8Array>;
  write: (data: string) => Promise<void>;
  resize: (cols: number, rows: number) => void;
  close: () => Promise<void>;
};

/** A command that has ended. Its output is between the two markers, which move with the text. */
export type Command = {
  text: string;
  exit: number;
  /** The folder it ran in. */
  folder: string;
  start: IMarker;
  end: IMarker;
  /** The output doesn’t end with a new line, so the row of `end` belongs to it. */
  open: boolean;
};

export type Session = {
  /** Types the lines and runs them one by one. Stops at the first one that fails. */
  type: (lines: string[]) => Promise<void>;
  /** The keyboard goes elsewhere, with Esc and Tab. So that Esc isn’t for the shell. */
  leave: () => void;
  close: () => void;
};

/**
 * What `spawn()` needs to start the shell. Bash tells the page where it is with marks that a terminal doesn’t show:
 * OSC 133 for the prompt (B), a command that starts (C) and one that ended (D), and OSC 7 for the folder. Of several
 * lines that are pasted together, only the last one gets a D. So C also says how the command before it ended.
 */
export const shell = (folder: string, size: { cols: number; rows: number }) => [
  "bash",
  ["--noprofile", "--norc"],
  {
    user: "root",
    cwd: folder,
    cols: size.cols,
    rows: size.rows,
    env: {
      HISTFILE: "",
      PS0: "\\e]133;C;$?;$(fc -ln -1 | base64 -w 0)\\a",
      PS1: "\\W $ \\[\\e]133;B\\a\\]",
      PROMPT_COMMAND: `printf '\\033]7;%s\\007\\033]133;D;%s\\007' "$PWD" "$?"`,
    },
  },
] as const;

function decode(text: string) {
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(text), (char) => char.charCodeAt(0))).trim();
  } catch {
    // Any program can print a mark, so this may not come from the shell.
    return "";
  }
}

export function openSession(
  term: Terminal,
  pty: Pty,
  folder: string,
  on: { busy: (busy: boolean) => void; command: (command: Command) => void; ended: () => void },
): Session {
  let here = folder;
  let atPrompt = false;
  let typing = false;
  let closed = false;
  /** The shell has read what `send()` wrote. A prompt can also come back because the terminal changed its size. */
  let read = false;
  /** An Esc at the prompt. It does nothing until the next key, which it changes, so it waits here for that key. */
  let escape = "";
  let prompt: { marker: IMarker; x: number } | null = null;
  let running: { text: string; start: IMarker; folder: string } | null = null;
  let last: Command | null = null;
  let answer: ((command: Command | null) => void) | null = null;

  const reader = pty.output.getReader();
  const update = () => on.busy(typing || !atPrompt);
  // When the shell is gone, the end of its output says so.
  const write = (keys: string) => void pty.write(keys).catch(() => {});

  function settle() {
    answer?.(last);
    answer = null;
  }

  function finish(exit: string) {
    // Without a command, this is an empty line or a Ctrl-C at the prompt.
    if (!running) return;
    last = { ...running, exit: Number(exit), end: term.registerMarker(0), open: term.buffer.active.cursorX > 0 };
    running = null;
    on.command(last);
  }

  const listeners = [
    term.parser.registerOscHandler(7, (path) => {
      here = path;
      return true;
    }),
    term.parser.registerOscHandler(133, (data) => {
      const [mark, exit, text] = data.split(";");
      if (mark === "B") {
        prompt?.marker.dispose();
        prompt = { marker: term.registerMarker(0), x: term.buffer.active.cursorX };
        atPrompt = true;
        if (read) settle();
      } else if (mark === "C") {
        finish(exit);
        running = { text: decode(text), start: term.registerMarker(0), folder: here };
        atPrompt = false;
      } else if (mark === "D") {
        finish(exit);
        read = true;
      }
      update();
      return true;
    }),
    // While the page types, only Ctrl-C gets through, so that the two don’t mix on one line.
    term.onData((data) => {
      if (typing && data !== "\x03") return;
      if (atPrompt && data === "\x1b") {
        escape = data;
        return;
      }
      write(escape + data);
      escape = "";
    }),
    term.onResize(({ cols, rows }) => pty.resize(cols, rows)),
  ];

  function stop() {
    closed = true;
    for (const listener of listeners) listener.dispose();
    last = null;
    settle();
  }

  void (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || closed) break;
        // Waits for the terminal, so a program that prints a lot can’t fill the memory of the page.
        await new Promise<void>((next) => term.write(value, next));
      }
    } catch {
      // The connection is gone, which ends the shell too.
    }
    if (closed) return;
    stop();
    on.busy(true);
    on.ended();
  })();

  /** Nobody has started to write a command at the prompt. */
  function untouched() {
    const { baseY, cursorX, cursorY, getLine } = term.buffer.active;
    const line = baseY + cursorY;
    return prompt?.marker.line === line && prompt.x === cursorX && !getLine.call(term.buffer.active, line)?.translateToString(true, cursorX);
  }

  /** Sends the keys and waits for the next prompt. */
  function send(keys: string) {
    atPrompt = false;
    read = false;
    last = null;
    const command = new Promise<Command | null>((resolve) => {
      answer = resolve;
    });
    write(keys);
    return command;
  }

  return {
    async type(lines) {
      if (closed || typing || !atPrompt) return;
      typing = true;
      escape = "";
      update();
      if (!untouched()) await send("\x03");
      if (here !== folder) lines = [`cd ${folder}`, ...lines];
      for (const line of lines) {
        if (closed || (await send(`${line}\r`))?.exit !== 0) break;
      }
      typing = false;
      if (!closed) update();
    },
    leave() {
      escape = "";
    },
    close() {
      if (closed) return;
      stop();
      void reader.cancel().catch(() => {});
      void pty.close().catch(() => {});
    },
  };
}

const spaces = (text: string) => text.trim().replace(/\s+/g, " ");

/**
 * What a command means for a step that has some of its lines done: which line it was, and whether the step went as
 * expected, once it has ended. Null for a command that isn’t part of the step.
 */
export function progress(
  step: { command: string; exit: number },
  done: number,
  command: { text: string; exit: number },
): { line: number; expected?: boolean } | null {
  const lines = step.command.split("\n").map(spaces);
  const text = spaces(command.text);
  const line = lines[done] === text ? done : lines.indexOf(text) === 0 ? 0 : -1;
  if (line < 0) return null;
  if (line === lines.length - 1) return { line, expected: command.exit === step.exit };
  return command.exit === 0 ? { line } : { line, expected: false };
}

/** The lines that a command printed, each with its first row. A line that is too long for the terminal has more rows. */
function* printed(term: Terminal, { start, end, open }: Command) {
  const buffer = term.buffer.normal;
  const stop = end.line + (open ? 1 : 0);
  for (let line = Math.max(0, start.line); line < stop;) {
    const first = line;
    let text = "";
    do text += buffer.getLine(line++)?.translateToString(false, 0, term.cols) ?? "";
    while (line < stop && buffer.getLine(line)?.isWrapped);
    yield { first, text };
  }
}

/** What a command printed, as text. */
export const output = (term: Terminal, command: Command) => Array.from(printed(term, command), ({ text }) => text.trimEnd()).join("\n");

/** Where the terminal shows this text in the output of the commands: one piece for each row that it’s on. */
export function locate(term: Terminal, commands: Command[], text: string): { line: number; x: number; width: number }[] {
  for (const command of commands) {
    for (const line of printed(term, command)) {
      const from = line.text.indexOf(text);
      if (from < 0) continue;
      const pieces = [];
      for (let at = from; at < from + text.length;) {
        const x = at % term.cols;
        const width = Math.min(term.cols - x, from + text.length - at);
        pieces.push({ line: line.first + Math.floor(at / term.cols), x, width });
        at += width;
      }
      return pieces;
    }
  }
  return [];
}
