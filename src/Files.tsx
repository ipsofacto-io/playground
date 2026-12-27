import { useState } from "react";
import type { Story } from "./stories";

const groups: [string, RegExp][] = [
  ["What the team works with", /^(?!docs\/|polic|\.ipso\/)/],
  ["The decisions", /^docs\//],
  ["The rules and settings", /^(polic|\.ipso\/)/],
];

const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export function Files({ story }: { story: Story }) {
  return (
    <section className="files" aria-labelledby="files">
      <h2 id="files">The files in this story</h2>
      <p>The commands below work with these files. Read them here, or download them.</p>
      <p className="all">
        <a className="ip-btn ip-btn-secondary" href={`/files/${story.id}.zip`} download={`ipso-${story.id}.zip`}>Download all files (zip)</a>
        <span className="note">With a README that has every step, so you can follow the story on your own computer.</span>
      </p>
      <details className="list">
        <summary>See all {story.files.length} files</summary>
        {groups.map(([name, pattern]) => {
          const files = story.files.filter(([path]) => pattern.test(path));
          return files.length > 0 && (
            <div key={name}>
              <h3>{name}</h3>
              <ul>{files.map(([path, what]) => <File key={path} url={`/files/${story.id}/${path}`} path={path} what={what} />)}</ul>
            </div>
          );
        })}
      </details>
    </section>
  );
}

function File({ url, path, what }: { url: string; path: string; what: string }) {
  const [text, setText] = useState("");

  async function load() {
    if (text) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      setText(await response.text());
    } catch {
      setText("The file couldn’t be loaded. Reload the page and try again.");
    }
  }

  return (
    <li>
      <details onToggle={(event) => { if (event.currentTarget.open) void load(); }}>
        <summary><span><code>{path}</code><span className="what">{what}</span></span></summary>
        <pre className="command" tabIndex={0} aria-label={path}>{text || "Loading…"}</pre>
      </details>
      <a href={url} download={basename(path)} aria-label={`Download ${path}`}>Download</a>
    </li>
  );
}
