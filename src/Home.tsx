import { people, stories } from "./stories";

export function Home() {
  return (
    <main className="home">
      <h1>Everyday problems, and how ipso handles them</h1>
      <p className="lead">
        ipso checks changes against the decisions your team has written down. To see what that means, follow a small team at an online shop. Each story starts with something that goes wrong on a normal workday. Then you run the same commands they do, one at a time.
      </p>
      <p className="note">There’s nothing to install. Next to each story there’s a terminal, with a real shell on a small Linux machine inside this browser tab.</p>
      <h2>Pick a problem you recognize</h2>
      <ul className="cards">
        {stories.map((story) => (
          <li key={story.id}>
            <a className="card" href={`#/${story.id}`}>
              <span className="ip-label">{story.topic}</span>
              <strong>{story.title}</strong>
              <span className="teaser">{story.teaser}</span>
              <span className="with">With {names(story.cast.map(([id]) => people[id].name))}</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

function names(list: string[]) {
  const words = list.map((name) => (name === "Coding agent" ? "a coding agent" : name));
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
