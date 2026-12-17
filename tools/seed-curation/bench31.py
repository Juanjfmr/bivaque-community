"""Avaliação congelada. Mesma área fornecida a ambas as buscas, sem IA."""

import hashlib
import importlib.util
import math
import shutil
import sys
import time
from pathlib import Path

from go import write
from search import benchmark, search

HASHES = {
    "search.py": "e1c4dc248110c265a70ff4d0e9fce76030fa71abccc53b8e0fc9bf7ca9f83937",
    "catalogo_prova.txt": "75625987c644a5620fa809df10f7cd636190771203c6c09c1452752f3f563f55",
    "consultas31.txt": "de4f5bf472bd37f970cb6ce41030738823186772d911374e44aead822ccc3b6e",
    "referencia31.txt": "e60d4c69b16f94575d76d0a61cb5493244f63ec7b4113d42f9956857834b70ad",
}


def checked(path, expected):
    raw = path.read_bytes()
    lf=raw.replace(b"\r\n",b"\n")
    if (
        hashlib.sha256(lf.removesuffix(b"\n")+b"\r\n").hexdigest()!=expected
        and hashlib.sha256(raw).hexdigest() != expected
        and hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest() != expected
        and hashlib.sha256(raw.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")).hexdigest()
        != expected
    ):
        raise ValueError(path.name)
    return raw.decode("utf-8-sig").splitlines()


def summary(rows):
    tp = sum(r["tp"] for r in rows)
    fp = sum(r["fp"] for r in rows)
    fn = sum(r["fn"] for r in rows)
    times = sorted(r["ms"] for r in rows)
    ranks = [r["first"] for r in rows if r["first"]]
    return dict(
        n=len(rows),
        exatas=sum(not r["fp"] + r["fn"] for r in rows),
        tp=tp,
        fp=fp,
        fn=fn,
        precisao=tp / (tp + fp) if tp + fp else None,
        cobertura=tp / (tp + fn) if tp + fn else None,
        f1=2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else None,
        primeiro_correto_medio=sum(ranks) / len(ranks) if ranks else None,
        p50_ms=times[math.ceil(0.5 * len(times)) - 1],
        p95_ms=times[math.ceil(0.95 * len(times)) - 1],
    )


def run(kit, out):
    code, catalog, queries, reference = [checked(Path(f), h) for f, h in HASHES.items()]
    checked(kit / "avaliar.py", "82f325d89e18a997ac6c90ea85ddbc619cbf8414efca1bea480d66630da4d8ac")
    spec = importlib.util.spec_from_file_location("simple", kit / "avaliar.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    offers = {}
    for i, row in enumerate(catalog, 1):
        text, area = row.split("|")
        offers[i] = {"evidence": text, "service_areas": [area]}
    groups = "diretas coloquiais erros compostas territoriais vazias".split()
    assert [len(x.split()) for x in reference] == [25, 20, 15, 15, 10, 15] and len(
        set(queries)
    ) == 100
    result = dict(
        hashes=HASHES,
        origem="100 sintéticas elaboradas pelo coordenador após congelar catálogo e código. Referência manual por construção, sem consulta às saídas. Mesmo autor da avaliação, sem avaliador humano externo ou tráfego real.",
        criterio="Oferta única precisa cobrir todas as necessidades e área informada. Hífen na referência exige vazio. Catálogo numerado a partir de 1. Apenas confirmados. Primeiro correto por ordem do catálogo, ausente é null. Área fornecida no teste territorial. Tempos em ms de uma execução por pergunta.",
    )
    for method in ("simples", "v3"):
        rows = []
        for i, (q, ref) in enumerate(zip(queries, " ".join(reference).split(), strict=True)):
            group = groups[sum(i >= n for n in (25, 45, 60, 75, 85))]
            area = q.split()[-1] if group == "territoriais" else None
            expected = set() if ref == "-" else set(map(int, ref.split(",")))
            start = time.perf_counter_ns()
            if method == "simples":
                terms = mod.termos(q.rsplit(" ", 2)[0] if area else q)
                got = [
                    k
                    for k, v in offers.items()
                    if (not area or area in v["service_areas"])
                    and terms
                    and terms <= mod.termos(v["evidence"])
                ]
            else:
                got = search(q, offers, area=area)["confirmed"]
            elapsed = (time.perf_counter_ns() - start) / 1e6
            rows.append(
                dict(
                    id=i + 1,
                    grupo=group,
                    tp=len(set(got) & expected),
                    fp=len(set(got) - expected),
                    fn=len(expected - set(got)),
                    first=next((j for j, x in enumerate(got, 1) if x in expected), None),
                    ms=elapsed,
                    ids=got,
                )
            )
        result[method] = dict(
            total=summary(rows),
            grupos={g: summary([r for r in rows if r["grupo"] == g]) for g in groups},
            itens=rows,
        )
        print(method, result[method]["total"])
    write(out / "busca.json", result)
    write(out / "regressao24.json", benchmark(kit))
    for f in list(HASHES)[1:]:
        shutil.copyfile(f, out / f)


if __name__ == "__main__":
    run(Path(sys.argv[1]), Path(sys.argv[2]))
