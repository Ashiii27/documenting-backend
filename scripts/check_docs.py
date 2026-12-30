#!/usr/bin/env python3
"""Check every Markdown file in the repo.

Reports broken relative links, links to headings that do not exist, code blocks
that are never closed, and notes that no other note links to.

Usage: python3 scripts/check_docs.py
Exits with 1 if anything is wrong, so it can be used in CI.
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Nothing has to link to these: the front page, the website's home page, and GitHub's form
ENTRIES = {"README.md", "website/home.md", ".github/PULL_REQUEST_TEMPLATE.md"}

FENCE = re.compile(r"\s*(`{3,}|~{3,})(.*)")
HEADING = re.compile(r"#{1,6}\s+(.*?)\s*#*$")
LINK = re.compile(r"\]\(([^)\s]+)[^)]*\)")
IMAGE = re.compile(r'(?:src|srcset)="([^"]+)"')
HTML_ID = re.compile(r'(?:id|name)="([^"]+)"')
EXTERNAL = re.compile(r"[a-z][a-z0-9+.-]*:", re.I)


def markdown_files():
    """Tracked files plus new ones that are not ignored."""
    out = subprocess.check_output(
        ["git", "-C", str(ROOT), "ls-files", "-z", "-co", "--exclude-standard", "*.md"],
        text=True,
    )
    return sorted(f for f in set(out.split("\0")) if f and (ROOT / f).exists())


def prose_lines(text):
    """Return the lines outside code blocks, and the line of any unclosed fence."""
    lines, fence, opened = [], None, None
    for number, line in enumerate(text.split("\n"), 1):
        match = FENCE.match(line)
        if match and fence is None:
            fence, opened = match[1], number
        elif match and match[1][0] == fence[0] and len(match[1]) >= len(fence) and not match[2].strip():
            fence = opened = None
        elif fence is None:
            lines.append((number, line))
    return lines, opened


def slug(heading):
    """Turn a heading into the anchor GitHub generates for it."""
    heading = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", heading).replace("`", "")
    return re.sub(r"[^\w\- ]", "", heading.strip().lower()).replace(" ", "-")


def anchors(lines):
    found, seen = set(), {}
    for _, line in lines:
        if match := HEADING.match(line):
            base = slug(match[1])
            count = seen.get(base, 0)
            seen[base] = count + 1
            found.add(f"{base}-{count}" if count else base)
        found.update(HTML_ID.findall(line))
    return found


def main():
    problems, prose, targets = [], {}, {}
    files = markdown_files()
    for name in files:
        prose[name], unclosed = prose_lines((ROOT / name).read_text(encoding="utf-8"))
        targets[name] = anchors(prose[name])
        if unclosed:
            problems.append(f"{name}:{unclosed}: code block is never closed")

    links, linked = 0, set(ENTRIES)
    for name in files:
        for number, line in prose[name]:
            line = re.sub(r"`[^`]*`", "code", line)  # ignore links inside inline code
            for url in LINK.findall(line) + IMAGE.findall(line):
                if EXTERNAL.match(url):
                    continue
                links += 1
                path, _, anchor = url.partition("#")
                target = ((ROOT / name).parent / path).resolve() if path else ROOT / name
                if target.is_dir() and (target / "README.md").exists():
                    target = target / "README.md"  # GitHub shows this for a folder link
                if not target.exists() or not target.is_relative_to(ROOT):
                    problems.append(f"{name}:{number}: broken link {url}")
                    continue
                key = target.relative_to(ROOT).as_posix()
                if key != name:
                    linked.add(key)
                if anchor and key in targets and anchor not in targets[key]:
                    problems.append(f"{name}:{number}: no such heading {url}")

    problems += [f"{name}: nothing links to this file" for name in files if name not in linked]
    print("\n".join(problems) if problems else "No problems found.")
    print(f"Checked {len(files)} files and {links} links.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
