import { useEffect, useRef, useState } from "react";
import { Files } from "./Files";
import type { Machine, Result } from "./machine";
import { people, prepare, script, stories, type PersonId, type Step, type Story } from "./stories";

const verdicts = {
  stopped: "Stopped",
  passed: "Passed",
  warned: "Passed with warnings",
};

export function StoryPage({ story, machine }: { story: Story; machine: Machine }) {
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const { run, state, session } = machine;
  const done = results.length === story.steps.length;
  const following = stories[(stories.indexOf(story) + 1) % stories.length];

  // Each story works on its own copy of the project. A restart of the machine or of the story makes a new one.
  useEffect(() => {
    setResults([]);
    setProblem("");
    setBusy(true);
    if (state !== "ready") return;
    let current = true;
    void run(prepare(story)).then((result) => {
      if (!current) return;
      setProblem(result.exit === 0 ? "" : result.output);
      setBusy(false);
    });
    return () => {
      current = false;
    };
  }, [story, state, session, attempt, run]);

  async function runStep(step: Step) {
    setBusy(true);
    const result = await run(script(story, step.command));
    setResults((list) => [...list, result]);
    setBusy(false);
    // The button that had the focus is gone, so the focus moves to the next one without a jump.
    requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
  }

  function startOver() {
    setAttempt((value) => value + 1);
    top.current?.scrollIntoView();
    top.current?.focus({ preventScroll: true });
  }

  return (
    <main className="story">
      <p className="back"><a href="#/">All stories</a></p>
      <span className="ip-label">{story.topic}</span>
      <h1 ref={top} tabIndex={-1}>{story.title}</h1>

      <section aria-labelledby="who">
        <h2 id="who">Who’s involved</h2>
        <ul className="cast">
          {story.cast.map(([id, wants]) => (
            <li key={id}>
              <Avatar id={id} />
              <span><strong>{people[id].name}</strong>, {people[id].role}<br />{wants}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="facts">
        <div><h2>What happened</h2><p>{story.happened}</p></div>
        <div className="trouble"><h2>How it usually goes wrong</h2><p>{story.trouble}</p></div>
        <div className="help"><h2>What ipso changes</h2><p>{story.help}</p></div>
      </section>

      <Files story={story} />

      <section aria-labelledby="steps">
        <h2 id="steps">See it happen, in {story.steps.length} steps</h2>
        <MachineNote machine={machine} problem={problem} />
        <ol className="steps">
          {story.steps.map((step, index) => {
            const result = results[index];
            const active = index === results.length;
            return (
              <li key={step.title} className={result ? "step done" : active ? "step active" : "step later"} aria-current={active ? "step" : undefined}>
                <Avatar id={step.who} />
                <div className="body">
                  <p className="who">{people[step.who].name}</p>
                  <h3>{step.title}</h3>
                  {(result || active) && (
                    <>
                      <p>{step.why}</p>
                      <pre className="command"><code>{step.command.split("\n").map((line) => `$ ${line}\n`)}</code></pre>
                    </>
                  )}
                  {active && (
                    <button ref={next} type="button" className="ip-btn ip-btn-primary" disabled={busy || state !== "ready" || Boolean(problem)} onClick={() => void runStep(step)}>
                      {step.command.includes("\n") ? "Run these commands" : "Run this command"}
                    </button>
                  )}
                  <div aria-live="polite">
                    {result && <Outcome step={step} result={result} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {done && (
        <>
          <section className="ending" aria-labelledby="ending">
            <h2 id="ending">What changed for the team</h2>
            <ul className="cast">
              {story.after.map(([id, text]) => (
                <li key={id}><Avatar id={id} /><span><strong>{people[id].name}</strong><br />{text}</span></li>
              ))}
            </ul>
            <h3>What ipso doesn’t do here</h3>
            <p>{story.limit}</p>
            <p><a href={story.docs[1]}>Do this in your own repository: {story.docs[0]}</a></p>
          </section>
          <Shell story={story} machine={machine} />
          <p className="next">
            <a className="ip-btn ip-btn-primary" href={`#/${following.id}`}>Next story</a>
            <button type="button" className="ip-btn ip-btn-secondary" disabled={busy} onClick={startOver}>Start this story over</button>
          </p>
          <p className="note">Next: {following.title}</p>
        </>
      )}
    </main>
  );
}

function Avatar({ id }: { id: PersonId }) {
  const machine = id === "agent" ? ">_" : id === "ci" ? "CI" : "";
  return <span className={`avatar ${machine ? "avatar-machine" : `avatar-${id}`}`} aria-hidden="true">{machine || people[id].name[0]}</span>;
}

function MachineNote({ machine, problem }: { machine: Machine; problem: string }) {
  if (machine.state === "starting") {
    return <p className="machine" role="status">Starting the Linux machine in your browser. You can read on, the first button turns on when it’s ready.</p>;
  }
  if (machine.state === "failed" || problem) {
    return (
      <div className="machine machine-failed" role="alert">
        <p>{problem ? "The project for this story couldn’t be prepared." : "The Linux machine didn’t start."}</p>
        <pre>{problem || machine.error}</pre>
        <button type="button" className="ip-btn ip-btn-sm ip-btn-secondary" onClick={machine.restart}>Try again</button>
      </div>
    );
  }
  return <p className="machine" role="status">The machine is ready, with {machine.version} and a copy of the team’s project.</p>;
}

function Outcome({ step, result }: { step: Step; result: Result }) {
  const expected = result.exit === step.exit;
  return (
    <>
      <pre className="output">{result.output ? <Highlighted text={result.output} parts={step.look} /> : <span className="empty">(no output)</span>}</pre>
      {expected ? (
        <div className="seen">
          {step.verdict && <span className={`verdict verdict-${step.verdict}`}>{verdicts[step.verdict]}</span>}
          <p>{step.seen}</p>
        </div>
      ) : (
        <p className="seen">This isn’t the result we expected (exit code {result.exit}). Start the story over to get a fresh copy of the project.</p>
      )}
    </>
  );
}

function Highlighted({ text, parts }: { text: string; parts: string[] }) {
  const pieces: (string | { mark: string })[] = [text];
  for (const part of parts) {
    const at = pieces.findIndex((piece) => typeof piece === "string" && piece.includes(part));
    if (at < 0) continue;
    const piece = pieces[at] as string;
    const start = piece.indexOf(part);
    pieces.splice(at, 1, piece.slice(0, start), { mark: part }, piece.slice(start + part.length));
  }
  return <>{pieces.map((piece, index) => (typeof piece === "string" ? piece : <mark key={index}>{piece.mark}</mark>))}</>;
}

function Shell({ story, machine }: { story: Story; machine: Machine }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ command: string; result: Result }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const last = useRef<HTMLSpanElement>(null);

  // Show the newest command from its first line, without moving the page.
  useEffect(() => {
    const line = last.current;
    if (line?.parentElement) line.parentElement.scrollTop = line.offsetTop - line.parentElement.offsetTop;
  }, [log]);

  async function submit() {
    const command = text.trim();
    if (!command || busy) return;
    setBusy(true);
    setText("");
    const result = await machine.run(script(story, command));
    setLog((list) => [...list, { command, result }]);
    setBusy(false);
    input.current?.focus();
  }

  return (
    <section className="shell" aria-labelledby="shell">
      <h2 id="shell">Now try your own commands</h2>
      <p>You’re in the team’s project, as the story left it. Nothing you do here can break anything outside this tab.</p>
      <ul className="tries">
        {story.tries.map((command) => (
          <li key={command}><button type="button" onClick={() => { setText(command); input.current?.focus(); }}><code>{command}</code></button></li>
        ))}
      </ul>
      {log.length > 0 && (
        <pre className="output" aria-live="polite">
          {log.map(({ command, result }, index) => <span key={index} ref={index === log.length - 1 ? last : undefined}>{`$ ${command}\n${result.output}${result.output ? "\n" : ""}${result.exit ? `(exit code ${result.exit})\n` : ""}\n`}</span>)}
        </pre>
      )}
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <label htmlFor="command">Command</label>
        <div>
          <input id="command" ref={input} value={text} onChange={(event) => setText(event.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <button type="submit" className="ip-btn ip-btn-secondary" disabled={busy || machine.state !== "ready"}>Run</button>
        </div>
      </form>
    </section>
  );
}
