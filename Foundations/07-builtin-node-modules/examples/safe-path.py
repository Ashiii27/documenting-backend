"""A visitor sends a file name. Does it stay inside our folder?     python3 safe-path.py"""
from pathlib import Path


def inside_folder(folder, name):
    base = Path(folder).resolve()
    target = (base / name).resolve()
    return target if base in target.parents else None


for name in ["photo.jpg", "a/../photo.jpg", "../../etc/passwd", "/etc/passwd", "../uploads-old/x", "."]:
    print(f"{name:<20}", inside_folder("/srv/uploads", name) or "NO")
