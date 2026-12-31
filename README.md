# ipso playground

Browser playground for the offline `ipso` CLI. Visitors follow a small team at an online shop through seven everyday problems, and run the commands that solve them in a terminal next to the story. The guest is a Linux `linux/arm64` userland in WebAssembly and runs in the visitor's browser. Kubernetes engines, language stacks, the control plane, and Atlantis stay in the local Compose sandboxes. The public host is [play.ipsoplatform.io](https://play.ipsoplatform.io). The Worker serves the Linux image from the R2 bucket `ipso-play-images`.

## Build

Node 24.20 or newer, `mkfs.erofs`, and Podman or Docker. `EXAMPLES_DIR` is a checkout of [`examples`](https://github.com/ipsofacto-io/examples) at the commit in `sources.json`:

```sh
npm ci
EXAMPLES_DIR=../examples bash scripts/generate-fixtures.sh
EXAMPLES_DIR=../examples npm run build:image
npm run build
npm test
```

`scripts/build-image.sh` writes `image/ipso-tier-a.erofs` and records its SHA-256. The page asks for the image under a name that holds this hash, `ipso-tier-a-<sha256>.erofs`. The guest reads its image in pieces while it runs, so a new image must never replace the file under a tab that is still open. The Worker assets omit the image, and the Worker serves it from R2.

## Deploy

A push to `main` publishes the playground. There's nothing to run by hand, and that includes a change to the image.

[`playground.yml`](.github/workflows/playground.yml) builds the image and the page, runs the tests and the security scans, and then deploys the files that it tested. The deploy job uploads the image if the bucket doesn't have it yet, and then updates the Worker `ipso-play`. A failed test or scan stops it. Pull requests run the same tests and never deploy.

To go back to an earlier version, revert the change on `main`.

The deploy job uses the GitHub environment `cloudflare-play`, which accepts `main` only and holds four secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`: a token that can edit the Worker `ipso-play` only.
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: an R2 token with "Object Read & Write" on the bucket `ipso-play-images` only.

## Stories

`src/stories.ts` holds every story: who is involved, what happened, how it usually goes wrong, what ipso changes, and the steps with their commands. Each step names the exit code and the parts of the output that the page highlights. `npm test` runs every step in the guest, so a story that no longer matches the output fails the test.

The terminal is a Bash session on a pty of the guest, shown with [xterm.js](https://xtermjs.org). A button types the commands of its step into it, and a visitor can type them by hand instead. `src/session.ts` starts the shell with a prompt that marks where each command starts and ends (OSC 133). From these marks the page knows which command ran, how it ended and what it printed. `npm test` runs every step through the same code, with a terminal that has no screen.

A story works on its own copy of an example project under `/work/<id>`, so a visitor can start it over at any time.

`files` in a story lists every file that its commands need, with one sentence about each. Visitors can read and download them on the story's page. `npm run build` starts with `scripts/story-files.mjs`, which copies these files out of the guest to `public/files`, and makes one zip per story with a README that has all the steps. The files come from the guest, so a download is always what the commands on the page work with. `npm test` also unpacks each zip into another folder and runs the whole story there, so it fails if a file is missing from the list.

## Headers

The Worker sets `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, and a CSP that allows `'wasm-unsafe-eval'` on this origin only. The CSP also allows inline styles, because xterm.js sets the size and the colors of the terminal with them. Scripts, connections and every other source stay limited to this origin. `docs.ipsoplatform.io` keeps its stricter CSP.

## Licenses

See [THIRD-PARTY.md](THIRD-PARTY.md) and `/licenses`.
