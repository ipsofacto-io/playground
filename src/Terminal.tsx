import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { IMarker, Terminal as Xterm } from "@xterm/xterm";
import type { Machine } from "./machine";
import { locate, openSession, output, type Command, type Session } from "./session";
import type { Step } from "./stories";

export type TerminalHandle = {
  /** Types the lines and runs them, as if the visitor had done it. */
  type: (lines: string[]) => Promise<void>;
  /** Highlights these parts of what the commands printed, in the style of the verdict. False if one of them isn’t there. */
  highlight: (commands: Command[], parts: string[], verdict: Step["verdict"]) => boolean;
};

type Props = {
  ref: Ref<TerminalHandle>;
  machine: Machine;
  folder: string;
  /** The files of the story are there, so the shell can start. */
  ready: boolean;
  problem: string;
  onBusy: (busy: boolean) => void;
  onCommand: (command: Command) => void;
};

const theme = {
  background: "#1d181a",
  foreground: "#fbf2f3",
  cursor: "#f998bf",
  cursorAccent: "#1d181a",
  selectionBackground: "#6b4456",
};

/** The color of highlighted text, the same as in the label of the verdict. The rest of the style is in styles.css. */
const inks = { stopped: "--carminio", passed: "--on-menta", warned: "", none: "--on-rosa" };

const textAt = (xterm: Xterm, line: number, x: number, width: number) =>
  xterm.buffer.normal.getLine(line)?.translateToString(false, x, x + width) ?? "";

export function Terminal({ ref, machine, folder, ready, problem, onBusy, onCommand }: Props) {
  const screen = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);
  const highlights = useRef<{ commands: Command[]; parts: string[]; verdict: Step["verdict"] }[]>([]);
  const marks = useRef<{ marker: IMarker; x: number; text: string }[]>([]);
  const [term, setTerm] = useState<Xterm | null>(null);
  const [shell, setShell] = useState(0);
  const [ended, setEnded] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const { open } = machine;

  useEffect(() => {
    let current = true;
    let xterm: Xterm | null = null;
    let observer: ResizeObserver | null = null;
    void (async () => {
      const [{ Terminal: Xterm }, { FitAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
        // The terminal measures the font once, so the font has to be there first.
        document.fonts.load('13px "JetBrains Mono"').catch(() => {}),
      ]);
      if (!current || !screen.current) return;
      const created = new Xterm({
        fontFamily: getComputedStyle(screen.current).fontFamily,
        fontSize: 13,
        lineHeight: 1.4,
        scrollback: 5000,
        cursorBlink: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        allowProposedApi: true,
        theme,
      });
      const fit = new FitAddon();
      created.loadAddon(fit);
      created.open(screen.current);
      // Tab belongs to the shell. After Esc it leaves the terminal, so nobody is stuck here with a keyboard.
      let leaving = false;
      created.attachCustomKeyEventHandler((event) => {
        if (event.type !== "keydown" || event.key === "Shift") return true;
        const leaves = leaving && event.key === "Tab";
        if (leaves) session.current?.leave();
        leaving = event.key === "Escape";
        return !leaves;
      });
      created.onResize(() => draw(created));
      created.buffer.onBufferChange(() => draw(created));
      created.onWriteParsed(() => tidy(created));
      xterm = created;
      observer = new ResizeObserver(() => fit.fit());
      observer.observe(screen.current);
      fit.fit();
      setTerm(created);
    })();
    return () => {
      current = false;
      observer?.disconnect();
      xterm?.dispose();
      setTerm(null);
    };
  }, []);

  useEffect(() => {
    if (!term || !ready) return;
    let current = true;
    setEnded("");
    open(folder, { cols: term.cols, rows: term.rows }).then(
      (pty) => {
        if (!current) return void pty.close().catch(() => {});
        // The window may have changed while the shell was starting.
        pty.resize(term.cols, term.rows);
        session.current = openSession(term, pty, folder, {
          busy: (value) => {
            setBusy(value);
            onBusy(value);
          },
          command: (command) => {
            setSaid(output(term, command).slice(0, 4000));
            onCommand(command);
          },
          ended: () => setEnded("The shell has ended. Your files are still there."),
        });
      },
      () => {
        if (current) setEnded("The shell didn’t start.");
      },
    );
    return () => {
      current = false;
      session.current?.close();
      session.current = null;
      onBusy(true);
    };
  }, [term, ready, folder, shell, open, onBusy, onCommand]);

  /** Draws the highlights again, because the text moves when the terminal gets wider or narrower. */
  function draw(xterm: Xterm) {
    // A program such as less has the whole screen now. The text comes back when it ends.
    if (xterm.buffer.active.type === "alternate") return;
    for (const { marker } of marks.current) marker.dispose();
    marks.current = [];
    const { baseY, cursorY } = xterm.buffer.normal;
    const styles = getComputedStyle(document.documentElement);
    for (const { commands, parts, verdict = "none" } of highlights.current) {
      const foregroundColor = styles.getPropertyValue(inks[verdict]).trim() || undefined;
      for (const { line, x, width } of parts.flatMap((part) => locate(xterm, commands, part))) {
        const marker = xterm.registerMarker(line - baseY - cursorY);
        xterm.registerDecoration({ marker, x, width, foregroundColor })?.onRender((element) => element.classList.add("look", `look-${verdict}`));
        marks.current.push({ marker, x, text: textAt(xterm, line, x, width) });
      }
    }
  }

  /** Removes the highlights whose text is gone, because a program such as less has written over it. */
  function tidy(xterm: Xterm) {
    if (xterm.buffer.active.type === "alternate") return;
    marks.current = marks.current.filter(({ marker, x, text }) => {
      const there = !marker.isDisposed && textAt(xterm, marker.line, x, text.length) === text;
      if (!there) marker.dispose();
      return there;
    });
  }

  useImperativeHandle(ref, () => ({
    type: async (lines) => session.current?.type(lines),
    highlight: (commands, parts, verdict) => {
      if (!term || parts.some((part) => locate(term, commands, part).length === 0)) return false;
      highlights.current.push({ commands, parts, verdict });
      draw(term);
      return true;
    },
  }));

  return (
    <section className="shell" aria-label="Terminal">
      <Status machine={machine} problem={problem} />
      <div ref={screen} className="screen" />
      {/* For screen readers. The mode that the terminal has for them drops dictation and other input without keys. */}
      <pre className="said" aria-live="polite">{said}</pre>
      {ended && (
        <p className="ended" role="alert">
          {ended} <button type="button" className="ip-btn ip-btn-sm ip-btn-secondary" onClick={() => setShell((value) => value + 1)}>Open a new shell</button>
        </p>
      )}
      <p className="keys">
        {busy && !ended
          ? <span key="busy" className="late">A command is running. Ctrl-C stops it.</span>
          : "Esc, then Tab leaves the terminal."}
      </p>
    </section>
  );
}

function Status({ machine, problem }: { machine: Machine; problem: string }) {
  if (machine.state === "failed" || problem) {
    return (
      <div className="status status-failed" role="alert">
        <p>{problem ? "The project for this story couldn’t be prepared." : "The Linux machine didn’t start."}</p>
        <pre>{problem || machine.error}</pre>
        <button type="button" className="ip-btn ip-btn-sm ip-btn-secondary" onClick={machine.restart}>Try again</button>
      </div>
    );
  }
  return (
    <p className={`status status-${machine.state}`} role="status">
      {machine.state === "starting" ? "Starting Linux in this browser tab" : `Linux in this browser tab, with ${machine.version}`}
    </p>
  );
}
