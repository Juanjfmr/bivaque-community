"""Propostas de curadoria. Nenhuma gravação em banco."""

from collections import Counter, defaultdict
from difflib import SequenceMatcher
from itertools import combinations
from pathlib import Path
from urllib.parse import urlsplit

import jsonschema

from go import read, write
from source import normalize

HERE = Path(__file__).parent
TAX = read(HERE / "TAXONOMIA_V3.json")
SCHEMA = read(HERE / "SCHEMA_V3.json")
VALIDATOR = jsonschema.Draft202012Validator(SCHEMA)


def numbers(x):
    return set([x["primary"], *x["secondary"], *x["alternatives"]]) - {None}


def identity(a, b):
    same = numbers(a) & numbers(b)
    name = normalize(a["name"])
    other = normalize(b["name"])

    def domain(x):
        return urlsplit(x["website"] or "").hostname

    social = bool(a["instagram"] and a["instagram"] == b["instagram"])
    web = bool(domain(a) and domain(a) == domain(b))
    if same:
        if a["category"] and b["category"] and a["category"] != b["category"]:
            return "negocio_multisservico" if name and name == other else "contato_compartilhado"
        if name and name == other and social and a["category"] == b["category"] and a["category"]:
            return "duplicata_confirmada"
        return "possivel_duplicata" if name and name == other else "contato_compartilhado"
    if social or web:
        return "possivel_duplicata"
    if (
        name
        and other
        and (
            name == other
            or (
                min(len(name), len(other)) >= 8
                and a["category"] == b["category"]
                and SequenceMatcher(None, name, other).ratio() >= 0.93
            )
        )
    ):
        return "identidade_inconclusiva"
    return "registro_independente"


def media_ok(item, code):
    return bool(
        item.get("business_id") == code
        and item.get("association_verified") is True
        and item.get("authorized") is True
        and item.get("sanitized") is True
        and item.get("kind") in {"flyer", "produto", "cardapio", "servico", "logotipo"}
    )


def current_price(item):
    return item.get("price") if item.get("current_confirmed") is True else None


def route(row, risks, suppressed):
    if numbers(row) & set(suppressed) or row["id"] in suppressed:
        return "F"
    if risks:
        return "C"
    if row["source"] == "E":
        return "E"
    if row["source"] != "A" or not row["primary"] or not row["name"]:
        return "C"
    if row["category"] == "utilidade_publica_vila":
        return "D"
    if not row["sub"] or not row["tokens"]:
        return "C"
    return "B" if row.get("business_location_verified") is True else "A"


def catalog(records, root, suppressed=()):
    conflicts = []
    flags = defaultdict(set)
    overlap = set()
    for a, b in combinations(records, 2):
        status = identity(a, b)
        if status == "registro_independente":
            continue
        common = numbers(a) & numbers(b)
        if {a["source"], b["source"]} == {"A", "C"}:
            overlap.update(common)
        for r in (a, b):
            flags[r["id"]].add(status)
        conflicts.append(dict(ids=[a["id"], b["id"]], status=status, contacts=len(common)))
    write(root / "duplicates.json", conflicts)
    rows = []
    for x in records:
        code = x["id"]
        risks = flags[code]
        if x["blocked"] or "nao" in x["tokens"] or any("nao" in t["tokens"] for t in x["refs"]):
            risks.add("contexto_sensivel_ou_negacao")
        if x["secondary"] or x["alternatives"]:
            risks.add("contatos_multiplos")
        category = TAX["subcategorias"].get(x["sub"], {}).get("categoria")
        queue = route(x, risks, set(suppressed))
        row = dict(
            id=code,
            queue=queue,
            candidate=dict(
                display_name=None,
                profile_state="community",
                claim_status="unclaimed",
                primary_category=category,
                subcategory=x["sub"] if category else None,
                services=[],
                products=[],
                secondary_categories=[],
                search_terms=[],
                description=None,
                public_recommendations=0,
                media=[],
                territorial_relationship="desconhecido",
                delivery=None,
                pickup=None,
                opening_hours=None,
                home_service=None,
                payment_methods=[],
            ),
            contacts=dict(
                primary_phone=x["primary"],
                secondary_phones=x["secondary"],
                whatsapp=x["primary"] if x["whatsapp"] else None,
                instagram=x["instagram"] or None,
                website=x["website"],
            ),
            audit=dict(
                verification_status="pending",
                review_flags=sorted(risks),
                evidence_refs=[code],
                field_confidence={"category": "v2" if category else "unknown"},
                last_evidence_at=x["refs"][-1]["date"] if x["refs"] else None,
                missing_fields=["description", "location", "suppression_check", "identity"],
            ),
        )
        VALIDATOR.validate(row)
        rows.append(row)
    write(root / "catalog.json", rows)
    first = [x for x in records if x["source"] == "A"]
    stats = dict(
        examined=len(rows),
        entities_confirmed=None,
        providers_confirmed=None,
        v2_categories=Counter(x["category"] for x in first),
        v3_proposed=Counter(x["candidate"]["primary_category"] or "incerta" for x in rows),
        subcategories=Counter(x["candidate"]["subcategory"] or "incerta" for x in rows),
        queues=Counter(x["queue"] for x in rows),
        overlap=len(overlap),
        conflicts=Counter(x["status"] for x in conflicts),
        secondary=sum(bool(x["secondary"]) for x in records),
        with_phone=sum(bool(numbers(x)) for x in records),
        phones_primary=sum(bool(x["primary"]) for x in records),
        whatsapp=sum(x["whatsapp"] for x in records),
        instagram=sum(bool(x["instagram"]) for x in records),
        evidence_gap=sum(not x["tokens"] for x in records),
        descriptions_verified=None,
        specialties_verified=None,
        territory_verified=None,
        media_authorized=0,
        repeated_contexts=sum(
            n > 1 for n in Counter(t["repetition"] for x in records for t in x["refs"]).values()
        ),
    )
    write(root / "quality.json", stats)
    return stats
