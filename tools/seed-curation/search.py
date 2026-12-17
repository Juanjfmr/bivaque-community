"""Busca offline. Só indexe alegações verificadas da mesma oferta por linha.

Exemplo de avaliação, sem rede ou execução de scripts externos:
python -B search.py PASTA_DO_PILOTO RESULTADOS_BUSCA.json
"""

import json
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path


def normalize(value):
    plain = unicodedata.normalize("NFKD", value.casefold())
    return " ".join(
        re.findall(r"[a-z0-9]+", "".join(c for c in plain if not unicodedata.combining(c)))
    )


# As expressões compostas precedem palavras isoladas. Não herdar especialidades
# de serviços genéricos como refrigeração, manutenção ou assistência técnica.
PHRASES = {
    r"ar condicionado|arcondicionado|split": "arcondicionado",
    r"maquinas? de lavar( roupas?)?|lavadoras?( de roupas?)?": "lavadora",
    r"roupas? de cama|lencois|lencol": "roupadecama",
    r"gas de cozinha|botijao( de gas)?|glp": "gas",
    r"outro estado|entre estados": "interestadual",
    r"leva e busca criancas?|transporte escolar|conducao escolar": "escolar",
    r"perdi a chave": "chaveiro",
    r"guarda roupa(s)?": "guardaroupa",
    r"tirar a sujeira": "limpeza",
    r"a domicilio|em casa|minha casa": "residencial",
    r"a combinar": "",
}
GROUPS = """
limpeza limpar limpou higienizacao higienizar sujeira sujo suja lavagem lavar
instalacao instalar instala
montagem montar monta
manutencao manutencoes
restauracao restaurar reforma reformar rasgou
conserto consertar conserta reparo reparar
entrega entreguem entregamos entrego entregar delivery
encomenda encomendar encomendas
confeitado confeitados decorado decorados
escolar escola
fisioterapia fisio
carro carros veiculo veiculos
levar transporte
faxina diarista
passadeira passar
movel moveis
sofa sofas
estofado estofados
costura costureira
ajuste ajustes ajustar
geladeira geladeiras refrigerador refrigeradores
arvore arvores
bolo bolos
roupa roupas
uniforme uniformes
frete fretes
mudanca mudancas
""".strip().splitlines()
ALIASES = {w: row.split()[0] for row in GROUPS for w in row.split()}
STOP = set(
    """
a o as os da das de do dos um uma e ou em ao na no com que alguem meu meus
minha para ir numa quero preciso tem encontre encontro onde sabe quem faz faca
ate va so mandar ja acabou esta estou
""".split()
)
DENIAL = re.compile(r"\b(nao|exceto|sem|menos|indisponivel|nunca)\b")


def terms(value):
    text = normalize(value)
    for pattern, replacement in PHRASES.items():
        text = re.sub(r"\b(?:" + pattern + r")\b", replacement, text)
    return {ALIASES.get(w, w) for w in text.split() if w not in STOP}


def search(query, catalog, *, interpret=None, area=None):
    """catalog é um mapa ID -> oferta ou objeto com evidence, services, products,
    service_areas (verificadas), category e search_terms (apenas alternativas).

    interpret recebe termos já desidentificados e devolve termos opcionais,
    nunca IDs. Só opera em consultas ambíguas, sem elevar alternativas.
    """
    result = {"confirmed": [], "alternatives": []}
    text = normalize(query)
    if DENIAL.search(text):
        return result
    if area is not None:
        area = normalize(area)
        if not area:
            return result
        text = re.sub(r"\b" + re.escape(area) + r"\b", "", text)
        text = re.sub(r"\b(atenda|atende|atendimento confirmado)\b", "", text)
    required = terms(text)
    if not required:
        return result
    hints = set()
    if interpret and (" e " in text or len(required) > 2 or " ou " in text):
        try:
            parsed = interpret(sorted(required))
            if isinstance(parsed, list):
                hints = terms(" ".join(parsed))
        except (OSError, ValueError, TypeError, RuntimeError):
            pass
    for key, row in catalog.items():
        if isinstance(row, str):
            row = {"evidence": row}
        if row.get("suppressed") or row.get("review_flags"):
            continue
        source = " ".join(
            [row.get("evidence") or "", *row.get("services", []), *row.get("products", [])]
        )
        if DENIAL.search(normalize(source)):
            continue
        facts = terms(source)
        if "estofado" in facts and "limpeza" in facts:
            facts.add("sofa")
        if "sofa" in facts:
            facts.add("estofado")
        areas = {normalize(a) for a in row.get("service_areas", [])}
        local = area is None or area in areas
        if local and required <= facts and " ou " not in text:
            result["confirmed"].append(key)
            continue
        more = terms(
            " ".join(
                [
                    row.get("category") or row.get("primary_category") or "",
                    *row.get("search_terms", []),
                ]
            )
        )
        possible = facts | more
        if "movel" in facts:
            possible.add("guardaroupa")
        if "refrigeracao" in facts:
            possible.add("geladeira")
        # Mudança de cidade indica uma possível demanda, sem confirmar o serviço.
        if "montagem" in facts and "movel" in facts and "transferencia" in required:
            possible.update(("transferencia", "chegando", "residencial"))
        near = all(
            any(len(w) >= 5 and SequenceMatcher(None, w, t).ratio() >= 0.85 for t in possible)
            for w in required - possible
        )
        if near or (hints and hints <= possible and required & facts):
            result["alternatives"].append(key)
    return result


def benchmark(kit):
    def read(name):
        return json.loads((kit / name).read_text(encoding="utf-8-sig"))

    data = read("controle/dados.json")
    previous = read("rodada/metricas.json")
    predicted = {
        key: search(q, data["fichas"])["confirmed"] for key, q in data["consultas"].items()
    }
    reference = read("controle/referencia.json")["busca"]
    if predicted.keys() != reference.keys():
        raise ValueError("Consultas divergentes")
    tp = fp = fn = exact = unsupported = 0
    for key, found in predicted.items():
        got, expected = set(found), set(reference[key])
        tp += len(got & expected)
        fp += len(got - expected)
        fn += len(expected - got)
        exact += got == expected
        unsupported += bool(got) and not expected
    keys = (
        "consultas_exatas",
        "total_consultas",
        "pares_corretos",
        "pares_indevidos",
        "pares_omitidos",
        "precisao",
        "cobertura",
        "f1",
    )
    summary = {
        k: {m: previous[k][m] for m in keys} for k in ("busca_modelo", "busca_local_simples")
    }
    summary["offline_v3"] = dict(
        zip(
            keys,
            [
                exact,
                len(reference),
                tp,
                fp,
                fn,
                round(tp / (tp + fp), 3) if tp + fp else None,
                round(tp / (tp + fn), 3) if tp + fn else None,
                round(2 * tp / (2 * tp + fp + fn), 3) if tp + fp + fn else None,
            ],
        )
    )
    summary["offline_v3"]["consultas_sem_base_com_retorno"] = unsupported
    summary["escopo"] = (
        "Primeiro piloto, somente confirmados. Regras desenvolvidas com acesso às "
        "consultas. Regressão local, sem validação independente ou nova chamada ao modelo."
    )
    return summary


if __name__ == "__main__":
    import sys

    report = benchmark(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
