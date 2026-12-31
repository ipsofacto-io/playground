import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Home } from "./Home";
import { StoryPage } from "./StoryPage";
import { Wordmark } from "./brand/components/Wordmark";
import { useMachine } from "./machine";
import { stories } from "./stories";
import { dockerCommand, hasJspi } from "./support";

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash;
}

function Page({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "page wide" : "page"}>
      <header className="top">
        <a href="/#/" className="brand"><Wordmark height={28} /> <span>playground</span></a>
        <nav><a href="https://docs.ipsoplatform.io">Docs</a></nav>
      </header>
      {children}
      <footer className="foot"><a href="/licenses">Licenses</a></footer>
    </div>
  );
}

export function App() {
  const licenses = window.location.pathname === "/licenses";
  const jspi = useMemo(() => hasJspi(), []);
  const machine = useMachine(jspi && !licenses);
  const hash = useHash();
  const story = stories.find((item) => hash === `#/${item.id}`);

  useEffect(() => {
    document.title = story ? `${story.title} | ipso playground` : "ipso playground";
  }, [story]);

  if (licenses) {
    return (
      <Page>
        <main>
          <h1>Licenses</h1>
          <p>The playground application is Apache-2.0. The guest kernel bundle carries GPL-2.0-only Linux and BusyBox, and the unkernel SDK and xterm.js are MIT.</p>
          <ul>
            <li><a href="/licenses/GPL-2.0.txt">GPL-2.0 text</a></li>
            <li><a href="/licenses/unkernel-MIT.txt">unkernel SDK MIT license</a></li>
            <li><a href="/licenses/unkernel-THIRD-PARTY.md">unkernel third-party notices</a></li>
            <li><a href="/licenses/xterm-MIT.txt">xterm.js MIT license</a></li>
            <li><a href="https://github.com/pithings/unkernel">unkernel sources</a></li>
            <li><a href="https://github.com/ipsofacto-io/ipso">ipso sources</a></li>
          </ul>
        </main>
      </Page>
    );
  }

  if (!jspi) {
    return (
      <Page>
        <main>
          <h1>This browser can’t run the playground</h1>
          <p>The stories run on a small Linux machine inside the page, and this browser is missing a feature it needs (JavaScript Promise Integration). A recent version of Chrome, Edge, Firefox or Safari has it.</p>
          <p>You can also follow the same stories on your computer, with Docker or Podman:</p>
          <pre className="command"><code>{dockerCommand()}</code></pre>
        </main>
      </Page>
    );
  }

  return <Page wide={Boolean(story)}>{story ? <StoryPage key={story.id} story={story} machine={machine} /> : <Home />}</Page>;
}
