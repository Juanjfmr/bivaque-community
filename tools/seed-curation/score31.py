"""Métricas verificáveis e composição local. A coorte real não tem rótulos de verdade."""

import sys
from collections import Counter
from pathlib import Path

import jsonschema

from go import read, write
from search import normalize, terms
from validate31 import TERR, decide, merge_inputs


def metrics(tp, fp, fn):
    return dict(
        tp=tp,
        fp=fp,
        fn=fn,
        precisao=tp / (tp + fp) if tp + fp else None,
        cobertura=tp / (tp + fn) if tp + fn else None,
        f1=2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else None,
    )


def grade(gold, predicted):
    result = {}
    for field in sorted({c for row in gold.values() for c in row}):
        tp = fp = fn = tn = 0
        critical = Counter()
        for k, expected in gold.items():
            if field not in expected:
                continue
            value = expected[field]
            got = {x[2] for x in predicted.get(k, []) if x[1] == field}
            truth = {value} if value else set()
            tp += len(got & truth)
            fp += len(got - truth)
            fn += len(truth - got)
            tn += not truth and not got
            if got - truth and field in TERR:
                critical["territorio"] += 1
            if "recomendacao" in got - truth:
                critical["recomendacao"] += 1
            if value == "negativo" and value not in got:
                critical["negativo_perdido"] += 1
        result[field] = {**metrics(tp, fp, fn), "negativos_corretos": tn, "criticos": critical}
    result["micro"] = metrics(*(sum(x[m] for x in result.values()) for m in ("tp", "fp", "fn")))
    return result


def controls(d):
    gold = read(d / "gold.json")
    final, _ = decide(d, "controle")
    data, refs, views, stats = merge_inputs(d, "controle")
    result = {"final": grade(gold, final)}
    for role in ("extrair", "auditar"):
        raw = {}
        for path in d.glob("controle-" + role + "-*.json"):
            raw.update(read(path))
        safe = {
            k: [v for v in items if isinstance(v, list) and len(v) == 6 and isinstance(v[2], str)]
            for k, items in raw.items()
        }
        result[role] = grade(gold, safe)
    result["universo"] = (
        "20 episódios sintéticos congelados antes das leituras. Apenas os campos previstos na referência são pontuados, por conjunto de valores. FP e FN podem coexistir no mesmo caso."
    )
    result["bloqueios"] = ["reputacao", "vinculo_por_opiniao", "publicacao"]
    for field in TERR:
        if any(
            result[role].get(field, {}).get("criticos") for role in ("extrair", "auditar", "final")
        ):
            result["bloqueios"].append(field)
    write(d / "retorno/controlados.json", result)
    return result


def description_review(text, source, confirmed):
    if not text:
        return "ausente"
    tokens = terms(text)
    offer = terms(source)
    proof = terms(confirmed)
    if not tokens or not offer:
        return "evidencia_insuficiente"
    if "nao" in source.split() and tokens & offer:
        return "negacao_inconclusiva"
    if tokens - offer:
        # Não confundir uma falha de vocabulário com invenção demonstrada.

        return "evidencia_insuficiente"
    if not tokens <= proof:
        return "sem_corroboração"
    if proof - tokens:
        return "omissao"
    if not set(normalize(text).split()) <= set(source.split()):
        return "equivalencia_lexical"
    return "corroborada"


def finalize(old, d):
    result = controls(d)
    claims, stats = decide(d, "episodios")
    data, refs, (a, b), _ = merge_inputs(d, "episodios")
    previous = read(old / "predictions.json")
    catalog = {x["id"]: x for x in read(old / "catalog.json")}
    records = {x["id"]: x for x in read(old / "private.json")}
    diag = read(d / "diagnostico.json")
    mapping = read(d / "mapa.json")
    schema = read(Path(__file__).with_name("ficha31.json"))
    validator = jsonschema.Draft202012Validator(schema)
    outcomes = {}
    desc = {}
    reasons = Counter()
    totals = Counter()
    corroborated = set()
    ab = Counter()
    pair = Counter()
    comm = Counter()
    paired = set(data)
    for role in ("extrair", "auditar"):
        paired &= set().union(*(read(f).keys() for f in d.glob(f"episodios-{role}-*.json")))
    for k, code in mapping.items():
        row = catalog[code]
        source = records[code]
        flags = set(row["audit"]["review_flags"])
        info = diag[k]
        uncertain = info["vinculo"] == "conflitante" or flags & {
            "contato_compartilhado",
            "identidade_inconclusiva",
            "duplicata_confirmada",
            "possivel_duplicata",
            "contatos_multiplos",
        }
        isolated = bool(uncertain or not source["primary"] or source["source"] != "A")
        positive = []
        if k not in paired:
            reasons["leitura_incompleta"] += 1
        for v in (claims.get(k, []) if k in paired else []):
            f, field, value, q, who, pol = v
            if field in result["bloqueios"]:
                continue
            if field == "i":
                if value in ("recomendacao", "negativo", "positivo"):
                    continue
                positive.append(v)
                continue
            if isolated:
                continue
            if f != "R":
                if info["vinculo"] != "inequivoco":
                    continue
                corroborated.add(refs[k][f][1])
            if source["sub"] and field in ("d", "s", "p") and terms(value) <= terms(source["sub"]):
                continue
            positive.append(v)
        territory = {field: None for field in TERR}
        for field in TERR:
            unique = {v[2] for v in positive if v[1] == field}
            if len(unique) == 1:
                territory[field] = unique.pop()
        verified = [v[2] for v in positive if v[1] in ("s", "p")]
        clean_facts = [
            v
            for v in dict.fromkeys(verified)
            if not set(v.split())
            & {
                "eu",
                "ela",
                "ele",
                "minha",
                "meu",
                "aqui",
                "atendo",
                "vendo",
                "trabalha",
                "tem",
                "telefone",
            }
        ]
        phrase = "; ".join(clean_facts)
        detail = any(
            len(terms(v)) > 1 and terms(v) - terms(source["sub"] or "") for v in clean_facts
        )
        bio = phrase[0].upper() + phrase[1:] + "." if detail and len(phrase) < 160 else None
        if row["queue"] == "F":
            state = "suprimida"
        elif row["queue"] == "E":
            state = "descartada"
        elif isolated:
            state = "isolada"
        elif bio and row["queue"] == "A" and not flags:
            state = "candidata"
        else:
            state = "parcial"
        if info["origem"] == "C":
            reasons["identidade_em_revisao_v2"] += 1
        if isolated:
            reasons["identidade_ou_telefone"] += 1
        if info["vinculo"] == "conflitante":
            reasons["conflito"] += 1
        if not info["recuperados"]:
            reasons["sem_recuperacao"] += 1
        elif not info["selecionada"]:
            reasons["recuperado_sem_fala_elegivel"] += 1
        if not verified:
            reasons["sem_oferta_especifica_aceita"] += 1
        if info["perdas"]:
            reasons["perda_filtragem"] += 1
        if not any(f.startswith("F") for f in data[k]):
            reasons["sem_fala_para_intencao"] += 1
        elif not any(x[1] == "i" for x in claims[k]):
            reasons["fala_sem_intencao_validada"] += 1
        queue = (
            "F"
            if state == "suprimida"
            else "E"
            if state == "descartada"
            else "C"
            if isolated
            else row["queue"]
        )
        out = dict(
            id=k,
            fila=queue,
            estado=state,
            territorio=territory,
            descricao=bio,
            fatos=positive,
            convite=bool(any(territory.values()) and queue == "A" and not isolated),
            vinculo_comercial=any(territory.values()) or None,
            titularidade=None,
            vitrine=False,
            recomendacoes=0,
            carga=False,
        )
        validator.validate(out)
        outcomes[k] = out
        desc[k] = description_review(
            previous[code]["05"], data[k].get("R", ["", ""])[1], " ".join(verified)
        )
        for label, old_ab, new_ab in (
            ("intencao", not previous[code]["02"], not any(v[1] == "i" for v in positive)),
            ("territorio", not previous[code]["03"], not any(territory.values())),
        ):
            pair[f"{label}_antes_{int(old_ab)}_depois_{int(new_ab)}"] += 1
            ab[label] += new_ab
        for x in positive:
            totals[x[1]] += 1
        if k not in paired:
            continue
        for f in data[k]:
            for c in "ispmhaed":
                if f == "R" and c == "i":
                    continue
                x = a.get((k, f, c))
                y = b.get((k, f, c))
                if not x and not y:
                    comm["dupla_abstencao"] += 1
                elif x and y and x[2] == y[2] and x[5] == y[5]:
                    comm["concordancia_positiva"] += 1
                else:
                    comm["divergencia"] += 1
    write(d / "fichas.json", outcomes)
    write(d / "descricoes31.json", desc)
    positive = comm["concordancia_positiva"]
    union = positive + comm["divergencia"]
    summary = dict(
        coorte=len(outcomes),
        pares_completos=len(paired),
        estados=Counter(x["estado"] for x in outcomes.values()),
        filas=Counter(x["fila"] for x in outcomes.values()),
        campos_retidos=totals,
        novas_descricoes=sum(bool(x["descricao"]) for x in outcomes.values()),
        revisao_v3=Counter(desc.values()),
        motivos_sobrepostos=reasons,
        concordancia=comm,
        concordancia_sobre_uniao=positive / union if union else None,
        mensagens_corroboradas=len(corroborated),
        abstencao_final=ab,
        pareado=pair,
        fracao_valida=[
            x["validas"] / x["total"] if x["total"] else None for x in stats["leituras"]
        ],
        acuracia=None,
        autorizacao_carga=False,
    )
    summary["retencao_por_campo"] = {
        field: dict(
            antes=sum(any(x[1] == field for x in items) for items in claims.values()),
            depois=sum(any(x[1] == field for x in row["fatos"]) for row in outcomes.values()),
        )
        for field in "ispmhaed"
    }
    summary["equivalencia_lexical_nao_comprova_sinonimo"] = True
    summary["invencao_comprovada"] = None
    summary["motivo"] = (
        "A ausência de termos ou suporte gera omissão, sem atribuir invenção à IA sem contradição demonstrável."
    )
    write(d / "retorno/comparativo.json", summary)
    print(summary)


if __name__ == "__main__":
    finalize(Path(sys.argv[1]), Path(sys.argv[2]))
