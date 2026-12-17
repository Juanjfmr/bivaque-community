"""Validação conservadora das propostas. Sem modificar o bruto ou atribuir reputação."""

from collections import Counter
from pathlib import Path

from go import read, write
from pilot import AREAS, CATEGORIES, INTENTS
from review import report
from search import normalize

EXTRA = set("de e do da das dos a em para no na com o os as um uma".split())


def supported(text, terms):
    return bool(
        text
        and not (set(normalize(text).split()) - EXTRA - terms)
        and set(normalize(text).split()) & terms
    )


def safety(terms, intent, area):
    result = []
    if intent == "recomendacao_direta" and (
        not terms & {"indico", "recomendo"}
        or terms & {"nao", "pergunta", "encaminhado", "encaminhada", "recebi", "anuncio", "nunca"}
    ):
        result.append("indicacao_nao_sustentada")
    if intent == "relato_negativo" or terms & {"problema", "problemas", "nao", "nunca"}:
        result.append("negacao_ou_conflito")
    if area and area != "desconhecido":
        if area.endswith("vila") and (
            "vila" not in terms or terms & {"moro", "perto", "proximo", "pergunta"}
        ):
            result.append("vila_ambigua")
        if area.startswith("estabelecimento") and not terms & {"sede", "situado", "fica", "dentro"}:
            result.append("sede_sem_marcador")
        if area.startswith("atendimento") and not terms & {
            "atende",
            "atendo",
            "atendemos",
            "atendem",
            "atendimento",
        }:
            result.append("atendimento_sem_marcador")
        if area == "entrega_na_vila" and not terms & {
            "entrega",
            "entrego",
            "entregamos",
            "entregam",
        }:
            result.append("entrega_sem_marcador")
    return result


def audit(root):
    stats = report(root)
    sample = read(root / "sample.json")
    raw = read(root / "predictions.json")
    private = {x["id"]: x for x in read(root / "private.json")}
    mapped = {r["id"]: r for r in read(root / "catalog.json")}
    rows = {}
    evidence = {}
    for k, (context, msg) in sample.items():
        r = private[k]
        proposal = raw.get(k, {})
        refs = [t for t in r["refs"] if t["tokens"] == msg] if msg else []
        evidence[k] = dict(
            source=r["source"],
            row=r["row"],
            candidate_messages=[(t["line"], t["date"]) for t in refs],
            verified=False,
        )
        terms = set(context + msg)
        intent = INTENTS[proposal["02"]] if "02" in proposal else None
        area = AREAS[proposal["03"]] if "03" in proposal else None
        risks = safety(terms, intent, area)
        category, services, products, secondary, aliases = proposal.get("01", [0, [], [], [], []])
        previous = mapped[k]["candidate"]["primary_category"]
        if previous and category and previous != CATEGORIES[category]:
            risks.append("divergencia_categoria")
        if any(not supported(s, set(context)) for s in services + products):
            risks.append("oferta_sem_termos_na_ficha")
        description = proposal.get("05")
        if description and not supported(description, set(context)):
            risks.append("descricao_sem_termos_na_ficha")
        if msg:
            risks.append("mensagem_nao_vinculada")
        if len(terms) < 2:
            risks.append("contexto_minimo")
        rows[k] = dict(
            category=CATEGORIES[category],
            intent=intent,
            area=area,
            services=[s for s in services if supported(s, set(context))],
            products=[s for s in products if supported(s, set(context))],
            description=description if supported(description, set(context)) else None,
            secondary=[CATEGORIES[i] for i in secondary],
            search_proposals=aliases,
            flags=risks,
            review_only=True,
        )
    write(root / "proposals.json", rows)
    write(root / "evidencias.json", evidence)
    write(
        root / "descricoes.json",
        {
            k: dict(proposta=raw[k].get("05"), literal=v["description"], revisar=True)
            for k, v in rows.items()
        },
    )
    stats.update(
        sinais_locais=Counter(t for v in rows.values() for t in v["flags"]),
        propostas_com_servico=sum(bool(v["services"]) for v in rows.values()),
        descricoes_literais=sum(bool(v["description"]) for v in rows.values()),
        fontes=Counter(v["source"] for v in evidence.values()),
        com_mensagem_candidata=sum(bool(v["candidate_messages"]) for v in evidence.values()),
        marcadores={
            w: sum(w in a + b for a, b in sample.values())
            for w in (
                "nao",
                "pergunta",
                "recebi",
                "encaminhado",
                "encaminhada",
                "vila",
                "q",
                "recomendo",
                "indico",
            )
        },
    )
    write(root / "metrics.json", stats)
    return stats


if __name__ == "__main__":
    import sys

    print(audit(Path(sys.argv[1]))["completas"])
