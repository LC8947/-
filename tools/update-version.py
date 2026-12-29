"""更新 sw.js 的檔案清單和版本。改過 APP 的任何檔案後，上傳前執行一次：

    python tools/update-version.py
"""

import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATTERNS = ["index.html", "manifest.webmanifest", "css/*.css", "icons/*.png", "js/**/*.js"]

names = sorted({p.relative_to(ROOT).as_posix() for pattern in PATTERNS for p in ROOT.glob(pattern)})
digest = hashlib.sha256()
for name in names:
    digest.update(f"{name}\n".encode())
    digest.update((ROOT / name).read_bytes().replace(b"\r", b""))
version = digest.hexdigest()[:16]

worker = ROOT / "sw.js"
text = worker.read_text(encoding="utf-8")
file_list = "".join(f"  {json.dumps(name)},\n" for name in names).replace('"', "'")
text = re.sub(r"const VERSION = '.*?';", f"const VERSION = '{version}';", text, count=1)
text = re.sub(r"const FILES = \[.*?\];", f"const FILES = [\n{file_list}];", text, count=1, flags=re.S)
worker.write_text(text, encoding="utf-8", newline="\n")
print(f"版本 {version}，共 {len(names)} 個檔案")
