#!/usr/bin/env python3
"""Check that the code in the Express guide is the code of the project.

A code block belongs to a file if the line above it is a link to that file, such as
[`src/app.ts`](./Projects/production-api/src/app.ts). Each part of the block, separated by
lines that only say "// …" or "# …", has to be in the file exactly like that.

Usage: python3 scripts/check_guide.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUIDE = ROOT / "production-grade-expressjs-backend-guide.md"
LINK = re.compile(r"\[`[^`]+`\]\(\./(Projects/production-api/[^)]+)\)[^\n]*\n\n```\w+\n(.*?)\n```", re.S)
GAP = re.compile(r"\n?^\s*(?://|#) …\s*$\n?", re.M)

checked, wrong = 0, []
for match in LINK.finditer(GUIDE.read_text()):
    path, block = match.groups()
    source = (ROOT / path).read_text()
    for part in filter(str.strip, GAP.split(block)):
        checked += 1
        if part.strip("\n") not in source:
            wrong.append(f"{path}: not in the file:\n{part}\n")

print("\n".join(wrong) or f"{checked} pieces of code in the guide are the same as in the project")
sys.exit(1 if wrong or not checked else 0)
