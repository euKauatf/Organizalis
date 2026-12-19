import os
from pathlib import Path

_env = Path(__file__).with_name(".env")
if _env.exists():
    for linha in _env.read_text(encoding="utf-8").splitlines():
        if "=" in linha and not linha.strip().startswith("#"):
            k, v = linha.split("=", 1)
            v = v.strip()
            # aceita valor entre aspas (password = "abc"), como o python-dotenv
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            os.environ.setdefault(k.strip(), v)
