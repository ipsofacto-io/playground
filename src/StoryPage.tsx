import { useCallback, useEffect, useRef, useState } from "react";
import { Files } from "./Files";
import type { Machine } from "./machine";
import { progress, type Command } from "./session";
import { people, prepare, stories, workdir, type PersonId, type Step, type Story } from "./stories";
import { Terminal, type TerminalHandle } from "./Terminal";

const verdicts = {
  stopped: "Stopped",
  passed: "Passed",
  warned: "Passed with warnings",
};

export function StoryPage({ story, machine }: { story: Story; machine: Machine }) {
  /** The number of steps that are done, which is also the index of the active one. */
  const [done, setDone] = useState(0);
  /** The active step has run, with another result than the one that the page describes. */
  const [wrong, setWrong] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const place = useRef<{ step: number; ran: Command[] }>({ step: 0, ran: [] });
  const terminal = useRef<TerminalHandle>(null);
  const next = useRef<HTMLButtonElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const { run, state, session } = machine;
  const finished = done === story.steps.length;
  const following = stories[(stories.indexOf(story) + 1) % stories.length];

  // Each story works on its own copy of the project. A restart of the machine or of the story makes a new one.
  useEffect(() => {
    place.current = { step: 0, ran: [] };
    setDone(0);
    setWrong(false);
    setProblem("");
    setReady(false);
    if (state !== "ready") return;
    let current = true;
    void run(prepare(story)).then((result) => {
      if (!current) return;
      setProblem(result.exit === 0 ? "" : result.output);
      setReady(result.exit === 0);
    });
    return () => {
      current = false;
    };
  }, [story, state, session, attempt, run]);

  // A step moves on when its commands have run, whether a button typed them or the visitor did.
  const onCommand = useCallback((command: Command) => {
    const { step: index, ran } = place.current;
    const step = story.steps[index];
    if (!step || command.folder !== workdir(story)) return;
    const result = progress(step, ran.length, command);
    if (!result) return;
    const commands = [...ran.slice(0, result.line), command];
    if (result.expected === undefined) {
      place.current = { step: index, ran: commands };
      return;
    }
    const right = result.expected && Boolean(terminal.current?.highlight(commands, step.look, step.verdict));
    place.current = { step: right ? index + 1 : index, ran: [] };
    setDone(place.current.step);
    setWrong(!right);
  }, [story]);

  async function type(command: string) {
    await terminal.current?.type(command.split("\n"));
    // The button that had the focus is gone, so the focus moves to the next one without a jump.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) next.current?.focus({ preventScroll: true });
    });
  }

  function startOver() {
    setAttempt((value) => value + 1);
    top.current?.scrollIntoView();
    top.current?.focus({ preventScroll: true });
  }

  return (
    <div className="split">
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
          <p>The terminal is a real shell on a small Linux machine in this browser tab. The buttons type the commands for you. You can also type them yourself, or anything else.</p>
          <ol className="steps">
            {story.steps.map((step, index) => {
              const active = index === done;
              return (
                <li key={step.title} className={index < done ? "step done" : active ? "step active" : "step later"} aria-current={active ? "step" : undefined}>
                  <Avatar id={step.who} />
                  <div className="body">
                    <p className="who">{people[step.who].name}</p>
                    <h3>{step.title}</h3>
                    {index <= done && (
                      <>
                        <p>{step.why}</p>
                        <pre className="command">{step.command.split("\n").map((line) => <code key={line}>{`${line}\n`}</code>)}</pre>
                      </>
                    )}
                    {active && (
                      <button ref={next} type="button" className="ip-btn ip-btn-primary" disabled={busy} onClick={() => void type(step.command)}>
                        {step.command.includes("\n") ? "Run these commands" : "Run this command"}
                      </button>
                    )}
                    <div aria-live="polite">
                      {index < done && <Outcome step={step} />}
                      {active && wrong && (
                        <>
                          <p className="seen">This isn’t the result we expected. Something may have changed in the project. Run the step again, or start over with a fresh copy.</p>
                          <button type="button" className="ip-btn ip-btn-sm ip-btn-secondary" onClick={startOver}>Start this story over</button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {finished && (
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
            <section aria-labelledby="tries">
              <h2 id="tries">Now try your own commands</h2>
              <p>The terminal is still in the team’s project, as the story left it. Nothing you do there can break anything outside this tab.</p>
              <ul className="tries">
                {story.tries.map((command) => (
                  <li key={command}><button type="button" disabled={busy} onClick={() => void type(command)}><code>{command}</code></button></li>
                ))}
              </ul>
            </section>
            <p className="next">
              <a className="ip-btn ip-btn-primary" href={`#/${following.id}`}>Next story</a>
              <button type="button" className="ip-btn ip-btn-secondary" onClick={startOver}>Start this story over</button>
            </p>
            <p className="note">Next: {following.title}</p>
          </>
        )}
      </main>
      <Terminal
        key={`${session}-${attempt}`}
        ref={terminal}
        machine={machine}
        folder={workdir(story)}
        ready={ready}
        problem={problem}
        onBusy={setBusy}
        onCommand={onCommand}
      />
    </div>
  );
}

function Avatar({ id }: { id: PersonId }) {
  const machine = id === "agent" ? ">_" : id === "ci" ? "CI" : "";
  return <span className={`avatar ${machine ? "avatar-machine" : `avatar-${id}`}`} aria-hidden="true">{machine || people[id].name[0]}</span>;
}

function Outcome({ step }: { step: Step }) {
  return (
    <div className="seen">
      {step.verdict && <span className={`verdict verdict-${step.verdict}`}>{verdicts[step.verdict]}</span>}
      <p>{step.seen}</p>
    </div>
  );
}
