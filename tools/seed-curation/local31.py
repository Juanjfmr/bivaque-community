"""Pendências V2/V3. Processamento estritamente local, inclusive fora da coorte."""

import re
import sys
from collections import Counter
from itertools import combinations
from pathlib import Path

from openpyxl import load_workbook

from go import read, write
from recover31 import normalize, phones
from search import terms


def territory(area, text):
    rule = normalize(area) == "vila ajuricaba"
    result = dict(
        sede=None,
        atendimento=None,
        entrega=None,
        titularidade=None,
        publicada=False,
        convite=False,
        recomendacoes=0,
        prova={},
        motivo="padrao" if not rule else "referencia_sem_modalidade",
    )
    if not rule:
        return result
    t = normalize(text)
    if "?" in text or re.search(
        r"\b(nao|moro|mora|cliente|perto|proximo|residencia|talvez|gostaria|busco)\b", t
    ):
        result["motivo"] = "contexto_ambiguo"
        return result
    for k, verb in {
        "sede": r"(?:loja|salao|estabelecimento|oficina) (?:funciona|fica|situado|localizado)|sede",
        "atendimento": "atendo|atendimento|atende|atendem|atendemos",
        "entrega": "entrega|entregas|entregamos|entrego",
    }.items():
        hit = re.search(r"\b(?:" + verb + r") (?:\w+ ){0,2}(?:na|em|dentro da) vila ajuricaba\b", t)
        if hit:
            result[k] = "documentado_v2"
            result["prova"][k] = hit.span()
    if result["prova"]:
        result.update(motivo="modalidade_documentada", convite=True)
    result["faltantes"] = [
        k for k in ("sede", "atendimento", "entrega", "titularidade") if not result[k]
    ]
    return result


def run(src, old, d):
    rows = read(old / "private.json")
    sheet = list(
        load_workbook(src / "negocios_bivaque_manaus_v2.xlsx", read_only=True, data_only=True)[
            "Aprovados"
        ].values
    )
    terr = {}
    std = 0
    for r in rows:
        if r["source"] != "A":
            continue
        values = sheet[r["row"] - 1]
        loc = values[-1] or ""
        if normalize(loc) == "vila ajuricaba":
            res = territory(loc, values[9] or "")
            res["linha"] = r["row"]
            res["duvida"] = (
                "vínculo da sede, cobertura ou entrega não mencionadas ficam desconhecidos"
            )
            terr[r["id"]] = res
        elif "ajuricaba" in normalize(loc):
            std += 1
    write(d / "territorio-privado.json", terr)
    write(
        d / "retorno/territorio.json",
        dict(
            explicitas=len(terr),
            padrao_ignorado=std,
            **{
                k: sum(bool(r[k]) for r in terr.values())
                for k in ["sede", "atendimento", "entrega", "convite", "publicada"]
            },
            titularidade=None,
            motivos=Counter(r["motivo"] for r in terr.values()),
            decisao="Indícios documentais da descrição V2, sem comprovar propriedade, operação atual ou elegibilidade. Nenhum envio fora da coorte.",
        ),
    )
    repeats = []
    pool = []
    simple = []
    multiple = []
    second = 0
    internal = 0
    for a, b in combinations(rows, 2):
        inter = phones(a) & phones(b)
        if not inter:
            continue
        repeats.append([a["id"], b["id"], len(inter)])
        if a["source"] == "A" and b["source"] == "C":
            pool.extend(inter)
            (multiple if b["alternatives"] else simple).extend(inter)
            second += len(set(a["secondary"]) & inter)
        if a["source"] == b["source"] == "C":
            internal += 1
    write(d / "contatos-privado.json", repeats)
    write(
        d / "retorno/contatos.json",
        dict(
            celulas_simples=len(simple),
            simples_principais=len(simple) - second,
            secundario_na_simples=second,
            celulas_multiplas_ocorrencias=len(multiple),
            ocorrencias=len(pool),
            distintos=len(set(pool)),
            pares_internos_revisao=internal,
            pares_universo=len(repeats),
            fusoes=0,
            conclusao="Quatro principais e um secundário em células simples. Cinco colisões adicionais em células múltiplas. Um número repetido entre as ocorrências. Quatro pares dentro da revisão completam os 14 pares.",
        ),
    )
    tax = read(Path(__file__).with_name("TAXONOMIA_V3.json"))["subcategorias"]
    missing = {}
    for label, info in tax.items():
        if info["termos_observados"]:
            continue
        candidates = [r for r in rows if r["sub"] == label]
        other = [terms(" ".join(r["tokens"])) - terms(label) for r in candidates]
        missing[label] = dict(
            n=len(candidates),
            com_termos_fora_rotulo=sum(bool(x) for x in other),
            com_descricao=sum(bool(sheet[r["row"] - 1][9]) for r in candidates),
            motivo="vocabulário de especialidades V3 limitado, termos adicionais não comprovam oferta"
            if any(other)
            else "sem detalhe recuperável além do rótulo no vocabulário V3",
        )
    write(
        d / "retorno/taxonomia.json",
        dict(
            total=len(tax),
            sem_termos=missing,
            metodo="Existência na planilha, linha com descrição e diferença de termos contra rótulo. Nenhuma especialidade criada.",
        ),
    )
    a = {
        k
        for k, v in read(old / "proposals.json").items()
        if "descricao_sem_termos_na_ficha" in v["flags"]
    }
    b = {k for k, v in read(old / "inconsistencias.json").items() if "descricao_rever" in v}
    write(
        d / "retorno/lexico.json",
        dict(
            falha_ficha=len(a),
            sinal_contexto=len(b),
            ambos=len(a & b),
            somente_ficha=len(a - b),
            somente_contexto=len(b - a),
            uniao=len(a | b),
            causa="V3 comparou palavras normalizadas com a ficha em um teste e com a união dos dois blocos em outro. Os conjuntos de conectivos ignorados eram diferentes.",
        ),
    )


if __name__ == "__main__":
    run(*(Path(p) for p in sys.argv[1:]))
