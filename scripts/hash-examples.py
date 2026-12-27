#!/usr/bin/env python3
"""Hash the Tier A example trees the playground image copies."""

from __future__ import annotations

import hashlib
import os
import sys

SKIP_NAMES = {
    ".git",
    "e2e.sh",
    "node_modules",
    "bundle",
}
SKIP_RELATIVE = {
    ".ipso/build",
    ".ipso/build.prev",
    ".ipso/baseline.json",
}


def skip(rel: str, name: str) -> bool:
    if name in SKIP_NAMES:
        return True
    return rel in SKIP_RELATIVE or any(rel.startswith(prefix + "/") for prefix in SKIP_RELATIVE)


def hash_tree(root: str, stacks: list[str]) -> str:
    digest = hashlib.sha256()
    for stack in stacks:
        base = os.path.join(root, stack)
        if not os.path.isdir(base):
            raise SystemExit(f"missing example stack {stack} under {root}")
        for dirpath, dirnames, filenames in os.walk(base):
            rel_dir = os.path.relpath(dirpath, root)
            dirnames[:] = sorted(
                name for name in dirnames if not skip(os.path.join(rel_dir, name) if rel_dir != "." else name, name)
            )
            for name in sorted(filenames):
                rel = os.path.normpath(os.path.join(rel_dir, name))
                if skip(rel, name):
                    continue
                path = os.path.join(root, rel)
                digest.update(rel.encode())
                digest.update(b"\0")
                with open(path, "rb") as handle:
                    digest.update(handle.read())
                digest.update(b"\0")
    return digest.hexdigest()


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("usage: hash-examples.py EXAMPLES_DIR STACK [STACK...]")
    print(hash_tree(sys.argv[1], sys.argv[2:]))


if __name__ == "__main__":
    main()
