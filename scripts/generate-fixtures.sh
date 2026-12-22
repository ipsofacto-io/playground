#!/usr/bin/env bash
# Write offline Pulumi and ARM fixtures for the browser adapters scenario.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
examples="${EXAMPLES_DIR:-$root/../.wt/examples}"
out="$root/image/fixtures"
mkdir -p "$out"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

if command -v podman >/dev/null; then
  engine=podman
  podman machine start >/dev/null || true
  if [ -z "${DOCKER_HOST:-}" ]; then
    sock="$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}' 2>/dev/null || true)"
    if [ -n "$sock" ]; then
      export DOCKER_HOST="unix://${sock}"
    fi
  fi
else
  engine=docker
fi

image="docker.io/library/ipso-sandbox-iac:latest"
if ! "$engine" image exists "$image"; then
  echo "build the examples iac sandbox image first, or install pulumi and bicep" >&2
  exit 1
fi

authfile="${AUTHFILE:-/tmp/empty-auth.json}"
printf '{}\n' > "$authfile"

"$engine" run --authfile "$authfile" --rm \
  -v "$examples/adapters:/work:ro" \
  -v "$tmp:/out" \
  "$image" \
  bash -lc '
    set -euo pipefail
    cp -R /work /tmp/adapters
    cd /tmp/adapters
    export PULUMI_BACKEND_URL="file:///tmp/pulumi-state"
    export PULUMI_CONFIG_PASSPHRASE=throwaway
    mkdir -p /tmp/pulumi-state
    for sample in pass fail; do
      (cd "pulumi/${sample}" && pulumi stack select --create dev --non-interactive >/dev/null && pulumi preview --json --non-interactive >"/out/pulumi-${sample}.json")
    done
    bicep build bicep/pass.bicep --outfile /out/arm-pass.json
    bicep build bicep/fail.bicep --outfile /out/arm-fail.json
  '

cp "$tmp/pulumi-pass.json" "$tmp/pulumi-fail.json" "$tmp/arm-pass.json" "$tmp/arm-fail.json" "$out/"
ls -l "$out"
