"""Segunda seleção de auditoria, sem respostas de referência ou contatos."""

import re
from pathlib import Path

from go import Go, read, write
from pilot import prompt, valid
from search import normalize
from source import WORDS


def run(root):
    sample = read(root / "sample.json")
    results = read(root / "predictions.json")
    source = {x["id"]: x["source"] for x in read(root / "private.json")}
    batch = {}
    for group, take in [("A", 9), ("C", 6)]:
        candidates = [k for k in sample if source[k] == group and "06" not in results[k]]
        candidates.sort(key=lambda k: (not results[k].get("03"), not results[k].get("02"), k))
        for k in candidates[:take]:
            if not re.fullmatch("[0-9a-f]{16}", k) or not set(sum(sample[k], [])) <= WORDS:
                raise ValueError("privacidade")
            v = results[k]

            def clean(s):
                return " ".join(t for t in normalize(s).split() if t in WORDS)

            c, s, p, sec, _ = v["01"]
            item = {
                "01": [c, list(map(clean, s)), list(map(clean, p)), sec, []],
                "02": v["02"],
                "03": v["03"],
                "05": clean(v.get("05") or "") or None,
            }
            if not all(valid(role, val) for role, val in item.items()):
                raise ValueError("formato")
            batch[k] = [sample[k], item]
    path = root / "audit2.json"
    if path.exists():
        return
    result = Go(root).call("06b", prompt("06", batch))
    values = result.get("result", {})
    accepted = {k: v for k, v in values.items() if k in batch and valid("06", v)}
    write(path, accepted)
    print("Auditoria complementar", len(accepted))


if __name__ == "__main__":
    import sys

    run(Path(sys.argv[1]))
