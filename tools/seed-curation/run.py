"""Entrada única para catálogos V2 e piloto privado."""

import argparse
import hashlib
import sys
from pathlib import Path

from catalog import catalog
from go import MODEL, read, write
from pilot import execute
from review import report
from source import extract, sample


def outside(directory):
    return not any((p / ".git").exists() for p in [directory, *directory.parents])


def main():
    p = argparse.ArgumentParser()
    for field in ("city", "input", "output"):
        p.add_argument("--" + field, required=True)
    p.add_argument("--config", type=Path, default=Path(__file__).with_name("manaus.json"))
    p.add_argument("--previous", type=Path, help="dados.json da rodada a excluir")
    p.add_argument("--provider", choices=["opencode-go"], default="opencode-go")
    p.add_argument("--model", choices=[MODEL], default=MODEL)
    p.add_argument("--batch-size", type=int, choices=range(10, 26), default=25)
    p.add_argument("--concurrency", type=int, choices=[1, 2], default=2)
    p.add_argument("--limit", type=int, choices=range(1, 101), default=100)
    p.add_argument("--suppressions", type=Path)
    for flag in ("resume", "dry-run", "offline", "pilot", "quota-confirmed"):
        p.add_argument("--" + flag, action="store_true")
    args = p.parse_args()
    src = Path(args.input).resolve(strict=True)
    root = Path(args.output).resolve()
    cfg = read(args.config)
    if args.city != cfg["city"] or not outside(root) or root == src or src in root.parents:
        raise ValueError("isolamento")
    for key in ["json", "xlsx", "chat"]:
        if Path(cfg[key]).name != cfg[key] or ".." in cfg[key]:
            raise ValueError("fonte")
    digest = hashlib.sha256()
    for file in [
        args.config,
        src / cfg["json"],
        src / cfg["xlsx"],
        *sorted(src.rglob(cfg["chat"])),
        args.previous,
        args.suppressions,
    ]:
        if file:
            digest.update(hashlib.sha256(file.read_bytes()).digest())
    state = dict(fingerprint=digest.hexdigest(), limit=args.limit, batch=args.batch_size)
    if args.dry_run:
        print("Fontes presentes. Sem gravação ou inferência.")
        return
    if args.pilot and (args.offline or not args.quota_confirmed or not args.previous):
        raise ValueError("pré-condições")
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    checkpoint = root / "run.json"
    if checkpoint.exists():
        if not args.resume or read(checkpoint) != state or not (root / "local.key").exists():
            raise ValueError("estado incompatível")
    elif any(root.iterdir()):
        raise ValueError("saída ocupada")
    write(checkpoint, state)
    rows = extract(src, root, cfg)
    suppressed = set(read(args.suppressions)) if args.suppressions else set()
    stats = catalog(rows, root, suppressed)
    print("Registros", stats["examined"])
    if args.previous:
        codes = {r["id"] for r in read(root / "catalog.json") if r["queue"] != "F"}
        inputs = sample([x for x in rows if x["id"] in codes], read(args.previous), args.city)
        if args.pilot and len(inputs) < args.limit:
            raise ValueError("amostra insuficiente")
        selected = dict(list(inputs.items())[: args.limit])
        if (root / "sample.json").exists() and read(root / "sample.json") != selected:
            raise ValueError("amostra incompatível")
        write(root / "sample.json", selected)
        if args.pilot:
            execute(root, args.batch_size, args.concurrency, args.resume)
        if (root / "predictions.json").exists():
            from audit import audit

            audit(root)
        else:
            report(root)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.exit("Falha privada em etapa local: " + type(exc).__name__)
