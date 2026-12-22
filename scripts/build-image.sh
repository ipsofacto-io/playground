#!/usr/bin/env bash
# Build the Tier A kwroot erofs from pinned Alpine and ipso releases.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

examples="${EXAMPLES_DIR:-$root/../.wt/examples}"
if [ ! -d "$examples/terraform" ]; then
  examples="${EXAMPLES_DIR:-$root/../examples}"
fi
if [ ! -d "$examples/terraform" ]; then
  echo "set EXAMPLES_DIR to a checkout of ipsofacto-io/examples" >&2
  exit 1
fi

examples_sha="$(python3 -c 'import json; print(json.load(open("sources.json"))["examples"]["sha256"])')"
actual_sha="$(python3 "$root/scripts/hash-examples.py" "$examples" sandbox/quickstart terraform adapters supply-chain agents)"
if [ "$actual_sha" != "$examples_sha" ]; then
  echo "examples tree hash ${actual_sha} does not match sources.json ${examples_sha}" >&2
  exit 1
fi

cache="$root/image/dl"
rootfs="$root/image/rootfs"
out="$root/image/ipso-tier-a.erofs"
mkdir -p "$cache" "$root/dist/images" "$root/public/images"

alpine_url="$(python3 -c 'import json; print(json.load(open("sources.json"))["alpine"]["url"])')"
alpine_sha="$(python3 -c 'import json; print(json.load(open("sources.json"))["alpine"]["sha256"])')"
alpine_archive="$(python3 -c 'import json; print(json.load(open("sources.json"))["alpine"]["archive"])')"
ipso_archive="$(python3 -c 'import json; print(json.load(open("sources.json"))["ipso"]["linux_arm64"]["archive"])')"
ipso_sha="$(python3 -c 'import json; print(json.load(open("sources.json"))["ipso"]["linux_arm64"]["sha256"])')"
ipso_version="$(python3 -c 'import json; print(json.load(open("sources.json"))["ipso"]["version"])')"

fetch() {
  local url="$1" dest="$2" sum="$3"
  if [ ! -f "$dest" ]; then
    curl -fsSL -o "$dest" "$url"
  fi
  echo "${sum}  ${dest}" | shasum -a 256 -c -
}

fetch "$alpine_url" "$cache/$alpine_archive" "$alpine_sha"
fetch "https://github.com/ipsofacto-io/ipso/releases/download/v${ipso_version}/${ipso_archive}" "$cache/$ipso_archive" "$ipso_sha"

rm -rf "$rootfs"
mkdir -p "$rootfs"
tar -xzf "$cache/$alpine_archive" -C "$rootfs"

# python3, openssl, and bash are required by the agent and supply-chain scenarios.
if command -v podman >/dev/null; then
  engine=podman
elif command -v docker >/dev/null; then
  engine=docker
else
  echo "podman or docker is required to install guest packages" >&2
  exit 1
fi

if [ "$engine" = podman ]; then
  podman machine start >/dev/null || true
  if [ -z "${DOCKER_HOST:-}" ]; then
    sock="$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}' 2>/dev/null || true)"
    if [ -n "$sock" ]; then
      export DOCKER_HOST="unix://${sock}"
    fi
  fi
fi

authfile="${AUTHFILE:-/tmp/empty-auth.json}"
printf '{}\n' > "$authfile"
"$engine" pull --authfile "$authfile" docker.io/library/alpine:3.21 >/dev/null
"$engine" run --authfile "$authfile" --rm -v "$rootfs:/rootfs" docker.io/library/alpine:3.21 \
  sh -c 'apk add --no-cache --root /rootfs python3 openssl bash'

tar -xzf "$cache/$ipso_archive" -C "$rootfs/usr/bin" ipso
chmod 0755 "$rootfs/usr/bin/ipso"

mkdir -p "$rootfs/opt/ipso/scenarios" "$rootfs/usr/lib" "$rootfs/etc/profile.d"
cp "$root/image/inittab" "$rootfs/etc/inittab"
cp "$root/image/kw-binfmt.sh" "$rootfs/etc/kw-binfmt.sh"
chmod 0755 "$rootfs/etc/kw-binfmt.sh"
cp "$root/image/kw-distro" "$rootfs/usr/lib/kw-distro"
printf 'ipso-tier-a\n' > "$rootfs/usr/lib/kw-image"
cp "$root/image/path.sh" "$rootfs/etc/profile.d/path.sh"

copy_stack() {
  local name="$1" dest="$2"
  rm -rf "$rootfs/opt/ipso/scenarios/$dest"
  mkdir -p "$rootfs/opt/ipso/scenarios/$dest"
  tar -C "$examples/$name" --exclude .git --exclude e2e.sh --exclude .ipso/build --exclude .ipso/build.prev --exclude .ipso/baseline.json --exclude bundle --exclude node_modules -cf - . | tar -C "$rootfs/opt/ipso/scenarios/$dest" -xf -
}

copy_stack sandbox/quickstart quickstart
copy_stack terraform terraform
copy_stack adapters adapters
copy_stack supply-chain supply-chain
copy_stack agents agents

mkdir -p "$rootfs/opt/ipso/scenarios/adapters/fixtures"
cp "$root/image/fixtures/"* "$rootfs/opt/ipso/scenarios/adapters/fixtures/"

SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1735689600}"
mkfs.erofs -b 4096 -L kwroot -zlz4 --all-root -T "$SOURCE_DATE_EPOCH" "$out" "$rootfs"
shasum -a 256 "$out" | tee "$root/image/ipso-tier-a.erofs.sha256"
cp "$out" "$root/public/images/ipso-tier-a.erofs"
cp "$out" "$root/dist/images/ipso-tier-a.erofs"
echo "wrote $out"
