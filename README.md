# ipso playground

Browser playground for the offline `ipso` CLI. Visitors follow a small team at an online shop through seven everyday problems, and run the commands that solve them. The guest is a Linux `linux/arm64` userland in WebAssembly and runs in the visitor's browser. Kubernetes engines, language stacks, the control plane, and Atlantis stay in the local Compose sandboxes. The public host is [play.ipsoplatform.io](https://play.ipsoplatform.io). The Worker serves `/images/ipso-tier-a.erofs` from the R2 bucket `ipso-play-images`.

## Build

Node 24.20 or newer, `mkfs.erofs`, and Podman or Docker:

```sh
npm ci
EXAMPLES_DIR=../examples bash scripts/generate-fixtures.sh
EXAMPLES_DIR=../examples npm run build:image
npm test
npm run build
```

`scripts/build-image.sh` writes `image/ipso-tier-a.erofs` and records its SHA-256. The Worker assets omit that file. Wrangler uploads it to R2, and the Worker serves `/images/ipso-tier-a.erofs` from the bucket.

## Stories

`src/stories.ts` holds every story: who is involved, what happened, how it usually goes wrong, what ipso changes, and the steps with their commands. Each step names the exit code and the parts of the output that the page highlights. `npm test` runs every step in the guest, so a story that no longer matches the output fails the test.

A story works on its own copy of an example project under `/work/<id>`, so a visitor can start it over at any time.

## Headers

The Worker sets `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, and a CSP that allows `'wasm-unsafe-eval'` on this origin only. `docs.ipsoplatform.io` keeps its stricter CSP.

## Licenses

See [THIRD-PARTY.md](THIRD-PARTY.md) and `/licenses`.
