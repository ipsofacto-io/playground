import { useCallback, useEffect, useRef, useState } from "react";

/** Path of the Linux image. Vite fills it in. */
declare const __IMAGE__: string;

type Kernel = {
  exec: (cmd: string, args?: string[], opts?: { user?: string }) => Promise<{ exitCode: number; stdout?: string; stderr?: string }>;
  stop: () => Promise<unknown>;
};

export type Result = { exit: number; output: string };

export type Machine = {
  state: "starting" | "ready" | "failed";
  version: string;
  error: string;
  /** Changes on every start, so a story knows that its files are gone. */
  session: number;
  run: (text: string) => Promise<Result>;
  restart: () => void;
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useMachine(enabled: boolean): Machine {
  const kernel = useRef<Kernel | null>(null);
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

  const run = useCallback(async (text: string): Promise<Result> => {
    if (!kernel.current) return { exit: 1, output: "The machine isn’t running." };
    try {
      const result = await kernel.current.exec("sh", ["-lc", text], { user: "root" });
      return { exit: result.exitCode, output: [result.stdout, result.stderr].filter(Boolean).join("\n").trim() };
    } catch (reason) {
      return { exit: 1, output: message(reason) };
    }
  }, []);

  const restart = useCallback(() => setSession((value) => value + 1), []);

  return { state, version, error, session, run, restart };
}
