import os
from pathlib import Path

_env = Path(__file__).with_name(".env")
if _env.exists():
    for linha in _env.read_text(encoding="utf-8").splitlines():
        if "=" in linha and not linha.strip().startswith("#"):
            k, v = linha.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())
