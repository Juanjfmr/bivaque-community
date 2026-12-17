"""Recuperação pontual para chamadas realmente ausentes. Lista vazia é válida."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from cycle31 import ROLES, SPEC, check_data
from go import Go, read, write


def recover(root, name):
    episodes = read(root / (name + ".json"))
    check_data(episodes)
    tasks = []
    for role in ROLES:
        for start in range(0, len(episodes), 10):
            path = root / f"{name}-{role}-{start}.json"
            valid = read(path) if path.exists() else {}
            ids = [k for k in list(episodes)[start : start + 10] if k not in valid]
            if role == "auditar":
                ids.reverse()
            for i in range(0, len(ids), 5):
                tasks.append((path, role, {k: episodes[k] for k in ids[i : i + 5]}))
    if not tasks:
        return
    go = Go(root)
    if any(read(p)["status"] == "error" for p in go.cache.glob("*.json")):
        return

    def request(job):
        path, role, batch = job
        cmd = SPEC + ROLES[role] + json.dumps(batch, ensure_ascii=False, separators=(",", ":"))
        return path, batch, go.call(name + "-" + role + "-recuperacao", cmd)

    with ThreadPoolExecutor(max_workers=2) as pool:
        for i in range(0, len(tasks), 2):
            for path, batch, res in pool.map(request, tasks[i : i + 2]):
                if res["status"] == "error":
                    return
                values = read(path) if path.exists() else {}
                for k, v in res.get("result", {}).items():
                    if k in batch and isinstance(v, list):
                        values.setdefault(k, v)
                write(path, values)
                print(path.stem, res["status"], len(values), flush=True)


if __name__ == "__main__":
    recover(Path(sys.argv[1]), sys.argv[2])
