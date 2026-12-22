import { useEffect, useMemo, useRef, useState } from "react";
import { Wordmark } from "./brand/components/Wordmark";
import { scenarios } from "./scenarios";
import { dockerCommand, hasJspi } from "./support";

type Kernel = {
  exec: (cmd: string, args?: string[], opts?: { user?: string }) => Promise<{ exitCode: number; stdout?: string; stderr?: string }>;
  stop: () => Promise<void>;
  onOutput?: (cb: (bytes: Uint8Array) => void) => void;
  write?: (text: string) => void;
};

export function App() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState("Booting the guest.");
  const [scenarioId, setScenarioId] = useState(scenarios[0].id);
  const [shell, setShell] = useState("");
  const kernel = useRef<Kernel | null>(null);
  const jspi = useMemo(() => hasJspi(), []);
  const scenario = scenarios.find((item) => item.id === scenarioId) ?? scenarios[0];
  const licenses = window.location.pathname === "/licenses";

  async function boot() {
    setBusy(true);
    setLog("Booting the guest.");
    try {
      if (kernel.current) {
        await kernel.current.stop();
        kernel.current = null;
      }
      const { createKernel } = await import("unkernel/web");
      const vm = (await createKernel({
        distro: "/images/ipso-tier-a.erofs",
        memoryMiB: 1024,
        worker: true,
      })) as Kernel;
      kernel.current = vm;
      const version = await vm.exec("ipso", ["--version"], { user: "root" });
      setLog((version.stdout || "").trim() || "The guest is ready.");
      setReady(true);
    } catch (error) {
      setReady(false);
      setLog(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!jspi || licenses) return;
    void boot();
    return () => {
      void kernel.current?.stop();
    };
  }, [jspi, licenses]);

  async function run(command: string) {
    if (!kernel.current) return;
    setBusy(true);
    try {
      const result = await kernel.current.exec("sh", ["-lc", `cd ${scenario.cwd} && ${command}`], { user: "root" });
      const text = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
      setLog(`$ ${command}\nexit ${result.exitCode}\n${text}`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  if (licenses) {
    return (
      <main className="page">
        <header className="top">
          <Wordmark height={28} />
          <a href="/">Playground</a>
        </header>
        <h1>Licenses</h1>
        <p>The playground application is Apache-2.0. The guest kernel bundle carries GPL-2.0-only Linux and BusyBox, and the unkernel SDK is MIT.</p>
        <ul>
          <li><a href="/licenses/GPL-2.0.txt">GPL-2.0 text</a></li>
          <li><a href="/licenses/unkernel-MIT.txt">unkernel SDK MIT license</a></li>
          <li><a href="/licenses/unkernel-THIRD-PARTY.md">unkernel third-party notices</a></li>
          <li><a href="https://github.com/pithings/unkernel">unkernel sources</a></li>
          <li><a href="https://github.com/ipsofacto-io/ipso">ipso sources</a></li>
        </ul>
      </main>
    );
  }

  if (!jspi) {
    return (
      <main className="page">
        <header className="top">
          <Wordmark height={28} />
        </header>
        <h1>This browser cannot boot the guest</h1>
        <p>The playground needs JavaScript Promise Integration. Run the same Tier A scenarios in the local Compose sandbox:</p>
        <pre>{dockerCommand()}</pre>
        <p>Kubernetes, language engines, the control plane, and Atlantis stay on that local path.</p>
      </main>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <Wordmark height={28} />
        <nav>
          <a href="/licenses">Licenses</a>
        </nav>
      </header>
      <div className="split">
        <aside>
          <label>
            Scenario
            <select value={scenarioId} onChange={(event) => setScenarioId(event.target.value)}>
              {scenarios.map((item) => (
                <option key={item.id} value={item.id}>{item.title}</option>
              ))}
            </select>
          </label>
          <p>{scenario.summary}</p>
          <ol>
            {scenario.steps.map((step) => (
              <li key={step}>
                <code>{step}</code>
                <button type="button" disabled={!ready || busy} onClick={() => void navigator.clipboard.writeText(step)}>Copy</button>
                <button type="button" disabled={!ready || busy} onClick={() => void run(step)}>Run</button>
              </li>
            ))}
          </ol>
          <p>{scenario.breakFix}</p>
          <button type="button" disabled={busy} onClick={() => void boot()}>Reset guest</button>
        </aside>
        <section>
          <pre className="term">{log}</pre>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const command = shell.trim();
              if (!command) return;
              setShell("");
              void run(command);
            }}
          >
            <input
              value={shell}
              onChange={(event) => setShell(event.target.value)}
              placeholder="Free shell command"
              disabled={!ready || busy}
              spellCheck={false}
            />
          </form>
        </section>
      </div>
    </div>
  );
}
