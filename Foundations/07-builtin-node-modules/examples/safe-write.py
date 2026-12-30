"""Replace a file so that nobody ever sees half of it.     python3 safe-write.py"""
import os
import tempfile
from pathlib import Path


def safe_write(file, text):
    file = Path(file)
    with tempfile.NamedTemporaryFile("w", dir=file.parent, delete=False) as draft:  # in the same folder!
        draft.write(text)
    os.replace(draft.name, file)  # all or nothing


with tempfile.TemporaryDirectory() as folder:
    settings = Path(folder, "settings.json")
    safe_write(settings, '{"tea": "Assam"}')
    safe_write(settings, '{"tea": "Darjeeling"}')
    print(settings.read_text(), "and nothing else in the folder:", [f.name for f in Path(folder).iterdir()])
