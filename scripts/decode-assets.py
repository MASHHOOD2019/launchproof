#!/usr/bin/env python3
"""Decode *.b64 asset files back to binaries (snapshot-push transport)."""
import base64, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
count = 0
for b64 in root.rglob("*.b64"):
    if ".git" in b64.parts or "node_modules" in b64.parts:
        continue
    target = pathlib.Path(str(b64)[:-4])
    target.write_bytes(base64.b64decode(b64.read_text()))
    count += 1
    print("decoded", target.relative_to(root))
print(f"{count} assets decoded")
