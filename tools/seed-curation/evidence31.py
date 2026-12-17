"""Três representações pareadas da mesma evidência. Nunca envia C ou a comparação ao modelo."""

import sys
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook

from go import read, write
from recover31 import SIG, clean, count_signals, messages, signals


def structural(line, f):
    words = line.split()
    facts = []
    for field, markers in SIG.items():
        for i, token in enumerate(words):
            if token not in markers.split():
                continue
            start = max(0, i - 3)
            scope = words[start : i + 1]
            facts.append(
                dict(
                    campo=field,
                    ref=f,
                    inicio=i,
                    fim=i + 1,
                    trecho=token,
                    negado=True if "nao" in scope or "nunca" in scope else None,
                    pergunta="?" in words,
                    terceiro=bool(set(words) & set(SIG["terceiro"].split())),
                )
            )
    return facts


def compare(src, old, d):
    diag = read(d / "diagnostico.json")
    records = {r["id"]: r for r in read(old / "private.json")}
    a = read(old / "sample.json")
    old_evidence = read(old / "evidencias.json")
    sheets = load_workbook(src / "negocios_bivaque_manaus_v2.xlsx", read_only=True, data_only=True)
    tables = {x: list(sheets[y].values) for x, y in (("A", "Aprovados"), ("C", "Revisao_Manual"))}
    chat = {i: text for i, _, _, text in messages(next(src.rglob("*Classificados*.txt")))}
    local = {}
    totals = {k: Counter() for k in SIG}
    for k, code in read(d / "mapa.json").items():
        r = records[code]
        tag = r["source"]
        lines = [str(tables[tag][r["row"] - 1][9 if tag == "A" else 2] or "")]
        refs = old_evidence[code]["candidate_messages"]
        if refs:
            lines.append(chat[refs[0][0]])
        old_words = a[code]
        masked = [clean(line) for line in lines]
        facts = [x for i, line in enumerate(masked) for x in structural(line, i)]
        local[k] = dict(A=old_words, B=masked, C=facts, origem=tag)
        for field in SIG:
            if not any(field in count_signals(t) for t in lines):
                continue
            totals[field]["originais"] += 1
            totals[field]["A"] += int(field in signals(" ".join(sum(old_words, []))))
            totals[field]["B"] += int(field in signals(" ".join(masked)))
            totals[field]["C"] += int(any(x["campo"] == field for x in facts))
    write(d / "representacoes.json", local)
    write(
        d / "retorno/representacoes.json",
        dict(
            preservacao=totals,
            unidade="registros com marcador original também encontrado após transformação. Lexical, não semântica. B preserva ordem e lacunas. C deriva de B e aponta para a posição do marcador. Não inferir sujeito ausente.",
            mesma_fonte="Ficha e primeira mensagem correspondente ao bloco V3, quando presente. O novo recuperador é medido em separado.",
            sem_recuperacao=sum(not r["recuperados"] for r in diag.values()),
            desconhecida=sum(r["pertinencia"] == "desconhecida" for r in diag.values()),
            apenas_cartao=sum(r["metodos"] == ["vcf"] for r in diag.values()),
            descartadas_da_inferencia=sum(r["recuperados"] for r in diag.values())
            - sum(r["selecionada"] for r in diag.values()),
            limite="Ocorrências não selecionadas incluem concorrência, repetição, ausência de texto e limite de um episódio. Sem IDs de resposta explícitos vinculáveis no formato lido.",
        ),
    )


if __name__ == "__main__":
    compare(*(Path(x) for x in sys.argv[1:]))
