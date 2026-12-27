#!/usr/bin/env python3
"""Zip a folder. The dates are fixed, so the same files give the same zip."""

import sys
import zipfile
from pathlib import Path

folder = Path(sys.argv[1])
with zipfile.ZipFile(sys.argv[2], "w", zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(item for item in folder.rglob("*") if item.is_file()):
        entry = zipfile.ZipInfo(f"ipso-{folder.name}/{path.relative_to(folder).as_posix()}", (2025, 1, 1, 0, 0, 0))
        entry.external_attr = 0o644 << 16
        archive.writestr(entry, path.read_bytes(), zipfile.ZIP_DEFLATED)
