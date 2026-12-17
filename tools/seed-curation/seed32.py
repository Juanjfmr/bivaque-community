"""Monta uma prévia privada bloqueada e confere o contrato do importador sem rede."""

import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

from catalog import TAX, VALIDATOR, numbers
from enrich_preview import enrich_preview
from go import read, write
from run import outside
from search import normalize
from source import phone

HERE = Path(__file__).resolve().parent


# Apenas expressões completas auditadas. Não transportar trechos livres para a ficha.
PHRASES = {
    "bolos e doces": "Bolos e doces",
    "servicos de costura": "Serviços de costura",
    "conserto reparo de maquinas de lavar": "Conserto de máquinas de lavar",
    "assistencia tecnica em informatica": "Assistência técnica em informática",
    "aluguel de carros": "Aluguel de carros",
    "instalacao limpeza e manutencao de ar condicionado": "Instalação, limpeza e manutenção de ar-condicionado",
    "higienizacao de estofados": "Higienização de estofados",
    "reforco escolar": "Reforço escolar",
    "decoracao de festas e eventos": "Decoração de festas e eventos",
    "decoracao e servicos para festas": "Decoração e serviços para festas",
    "locacao e venda de imoveis": "Locação e venda de imóveis",
    "servicos de pedreiro e hidraulica residencial": "Serviços de pedreiro e hidráulica residencial",
    "servicos de barbearia": "Serviços de barbearia",
}


def describe(sub, prior):
    base = f"Segmento: {sub}."
    if not prior or prior["estado"] != "candidata" or prior.get("fila") != "A":
        return base
    text = normalize(prior.get("descricao") or "")
    if text not in PHRASES:
        return base
    facts = {normalize(f[2]) for f in prior["fatos"] if f[1] in {"s", "p"}}
    if text not in facts:
        return base
    return f"{base} {PHRASES[text]}."


def classify(record, candidate, v31, suppressed):
    key = record["id"]
    if candidate["queue"] == "F" or key in suppressed or numbers(record) & suppressed:
        return "suprimida"
    if record["source"] == "E":
        return "descartada"
    if record["source"] != "A":
        return "revisao_sem_promocao"
    if candidate["queue"] == "D":
        return "utilidade"
    if v31 and v31["estado"] == "isolada":
        return "conflito_v31"
    if candidate["queue"] != "A" or candidate["audit"]["review_flags"]:
        return "retida_v3"
    tel = record["primary"]
    if not tel or tel != phone(tel) or len(numbers(record)) != 1:
        return "contato_invalido"
    if not 2 <= len(record["name"].strip()) <= 80 or re.search(
        r"@|https?://|\d{6}|[\r\n]", record["name"]
    ):
        return "nome_pendente"
    tax = TAX["subcategorias"].get(record["sub"])
    if not tax or tax["v2"] != record["category"] or not record["tokens"]:
        return "atividade_pendente"
    return "candidata"


def build(src, previous, pilot, d, deny, *, enrich=False):
    src, previous, pilot, d = [x.resolve(strict=True) for x in (src, previous, pilot, d)]
    if not outside(d) or any(d == x or x in d.parents for x in (src, previous, pilot)):
        raise ValueError("destino")
    config = read(HERE / "manaus.json")
    v2 = src / config["json"]
    files = {x["arquivo"]: x["sha256"] for x in read(previous / "manifesto_local.json")["local"]}
    if hashlib.sha256(v2.read_bytes()).hexdigest() != files[v2.relative_to(src).as_posix()]:
        raise ValueError("fonte")
    rows = read(v2)
    records = read(previous / "private.json")
    catalog = read(previous / "catalog.json")
    by_id = {x["id"]: x for x in catalog}
    mapping = read(pilot / "mapa.json")
    prior = {mapping[k]: v for k, v in read(pilot / "fichas.json").items()}
    if (
        len(by_id) != len(records)
        or len(rows) != sum(x["source"] == "A" for x in records)
        or len(prior) != len(mapping)
        or not prior.keys() <= by_id.keys()
    ):
        raise ValueError("mapa")
    suppressed = set()
    if deny:
        items = read(deny)
        if not isinstance(items, list):
            raise ValueError("supressao")
        for item in items:
            if not isinstance(item, str) or not (item in by_id or phone(item) == item):
                raise ValueError("supressao")
            suppressed.add(item)
    staged = []
    enriched = 0
    audit = []
    states = Counter()
    for r in records:
        key = r["id"]
        candidate = by_id[key]
        VALIDATOR.validate(candidate)
        raw = rows[r["row"] - 2] if r["source"] == "A" else {}
        if raw and (
            phone(raw["telefone_normalizado"]) != r["primary"] or raw["nome_exibicao"] != r["name"]
        ):
            raise ValueError("identidade")
        state = classify(r, candidate, prior.get(key), suppressed)
        states[state] += 1
        audit.append(dict(id=key, estado=state, origem=r["source"]))
        if state != "candidata":
            continue
        staged.append(
            dict(
                id=key,
                estado=state,
                registro=dict(
                    nome_exibicao=r["name"],
                    categoria=r["category"],
                    subcategoria=r["sub"],
                    telefone_normalizado=r["primary"],
                    origem=raw["origem"],
                    descricao_servico=describe(r["sub"], prior.get(key)),
                    qtd_indicadores_unicos=0,
                    bairro_referencia=None,
                    fotos_locais=[],
                    qtd_fotos_aprovadas=0,
                ),
            )
        )
        if enrich:
            row = staged[-1]["registro"]
            proposed = enrich_preview(row, raw.get("descricao_servico"))
            if proposed:
                row["descricao_servico"] = proposed
                enriched += 1
                audit[-1]["fonte_descricao"] = {"origem": "resumo_v2", "linha": r["row"]}
    if len({x["registro"]["telefone_normalizado"] for x in staged}) != len(staged):
        raise ValueError("duplicata")
    # Validar o próprio envelope privado, sem produzir uma lista publicável.
    with tempfile.TemporaryDirectory(dir=d) as td:
        path = Path(td) / "preview.json"
        envelope = dict(
            versao="3.2", cidade_catalogo=config["city"], importavel=False, registros=staged
        )
        write(path, envelope)
        proc = subprocess.run(
            [
                "node",
                str(HERE.parents[1] / "scripts/seed-negocios-manaus.mjs"),
                "--dry-run",
                str(path),
            ],
            capture_output=True,
            timeout=60,
        )
        if proc.returncode:
            raise ValueError("importador")
        check = json.loads(proc.stdout)
        if check["elegiveis"] != len(staged) or check["categoria_revisao"]:
            raise ValueError("contrato")
    summary = dict(
        total=len(records),
        estados=states,
        compativeis=len(staged),
        enriquecidas_v2=enriched,
        cidade_catalogo=config["city"],
        exige_evidencia_territorial=False,
        categorias=check["categorias_destino"],
        descricoes_especificas=sum(". " in x["registro"]["descricao_servico"] for x in staged),
        segmentos=Counter(x["registro"]["subcategoria"] for x in staged),
        origens=Counter(x["registro"]["origem"] for x in staged),
        lista_supressao=bool(deny),
        carga_autorizada=False,
        publicadas=0,
    )
    write(d / "previa-privada.json", envelope)
    write(d / "decisoes-privadas.json", audit)
    write(d / "resumo.json", summary)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("src", "previous", "pilot", "output", "deny"):
        parser.add_argument("--" + key, type=Path, required=key != "deny")
    parser.add_argument("--enrich", action="store_true", help="Aplicar regras locais aos resumos V2")
    args = parser.parse_args()
    try:
        build(args.src, args.previous, args.pilot, args.output, args.deny, enrich=args.enrich)
    except Exception as exc:
        sys.exit("Prévia interrompida: " + type(exc).__name__)
