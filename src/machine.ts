import { useCallback, useEffect, useRef, useState } from "react";
import { shell, type Pty } from "./session";

/** Path of the Linux image. Vite fills it in. */
declare const __IMAGE__: string;

type Kernel = {
  exec: (cmd: string, args?: string[], opts?: { user?: string }) => Promise<{ exitCode: number; stdout?: string; stderr?: string }>;
  spawn: (...program: ReturnType<typeof shell>) => Promise<Pty>;
  stop: () => Promise<unknown>;
};

export type Result = { exit: number; output: string };

export type Machine = {
  state: "starting" | "ready" | "failed";
  version: string;
  error: string;
  /** Changes on every start, so a story knows that its files are gone. */
  session: number;
  /** Runs commands out of sight, to prepare the files of a story. */
  run: (text: string) => Promise<Result>;
  /** Starts a shell for a terminal. */
  open: (folder: string, size: { cols: number; rows: number }) => Promise<Pty>;
  restart: () => void;
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useMachine(enabled: boolean): Machine {
  const kernel = useRef<Kernel | null>(null);
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const [session, setSession] = useState(0);
  const [state, setState] = useState<Machine["state"]>("starting");
  const [version, setVersion] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    let vm: Kernel | null = null;
    setState("starting");
    (async () => {
      try {
        const { createKernel } = await import("unkernel/web");
        vm = (await createKernel({ distro: __IMAGE__, memoryMiB: 1024, worker: true })) as Kernel;
        const about = await vm.exec("ipso", ["--version"], { user: "root" });
        if (!current) return void vm.stop();
        kernel.current = vm;
        last.current = Promise.resolve();
        setVersion((about.stdout ?? "").split(" ", 2).join(" "));
        setState("ready");
      } catch (reason) {
        if (!current) return;
        setError(message(reason));
        setState("failed");
      }
    })();
    return () => {
      current = false;
      if (kernel.current === vm) kernel.current = null;
      void vm?.stop();
    };
  }, [enabled, session]);

  // One at a time, because two that prepare the same story would delete each other’s files.
  const run = useCallback((text: string): Promise<Result> => {
    const result = last.current.then(async () => {
      if (!kernel.current) return { exit: 1, output: "The machine isn’t running." };
      try {
        const { exitCode, stdout, stderr } = await kernel.current.exec("sh", ["-lc", text], { user: "root" });
        return { exit: exitCode, output: [stdout, stderr].filter(Boolean).join("\n").trim() };
      } catch (reason) {
        return { exit: 1, output: message(reason) };
      }
    });
    last.current = result;
    return result;
  }, []);

  const open = useCallback(async (folder: string, size: { cols: number; rows: number }) => {
    if (!kernel.current) throw new Error("The machine isn’t running.");
    return kernel.current.spawn(...shell(folder, size));
  }, []);

  const restart = useCallback(() => setSession((value) => value + 1), []);

  return { state, version, error, session, run, open, restart };
}
