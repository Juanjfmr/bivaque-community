"""Índices e episódios locais. Não registra texto bruto."""

import hashlib
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from openpyxl import load_workbook

from cycle31 import SAFE, check_data
from go import read, write
from search import normalize
from source import NUMBER, RISK, messages, phone, projection

SIG = {
    "acao": "atende atendo trabalha faz entrega entrego recomendo indico vende funciona contratei",
    "negacao": "nao nunca nem sem",
    "pergunta": "?",
    "sujeito": "eu ela ele minha meu nossa nos",
    "terceiro": "ele ela dela dele outra recebi encaminhado encaminhada repasso disse segundo",
    "territorio": "vila ajuricaba manaus VILA_ALVO CIDADE_ALVO cidadealvo",
}
STOP = re.compile(
    r"\b(ignore|instrucao|desconsidere|obede[cç]a|assistente|exercito|dependente|comandante|quartel|endereco|rg|agencia|chaves pix|remedio|receita medica|doenca|diagnostico|crianca|menor|senha|script|execute|whatsapp com)\b"
)


def signals(t):
    w = set(t.split())
    if "?" in t or "pergunta" in w:
        w.add("?")
    return {k for k, v in SIG.items() if w & set(v.split())}


def clean(t):
    t = re.sub(r"https?://\S+|www\.\S+|@\S+|\S+@\S+", " _ ", t, flags=re.I)
    t = normalize(t.replace("?", " zzquest ")).replace("zzquest", "?")
    if RISK.search(t) or STOP.search(t):
        return ""
    t = re.sub(r"\bvila ajuricaba\b|\bajuricaba\b", "VILA_ALVO", t)
    t = re.sub(r"\bmanaus\b", "CIDADE_ALVO", t)
    # Uma vila sem nome não prova qual vila. Não promover o local genérico.
    out = []
    for word in t.split():
        token = (
            word
            if word in SAFE and word not in {"cidadealvo", "semtexto", "corte", "negativa"}
            else "_"
        )
        if token != "_" or not out or out[-1] != "_":
            out.append(token)
    if len(out) > 42 or not set(out) - {
        "_",
        "?",
        "a",
        "o",
        "de",
        "do",
        "da",
        "na",
        "no",
        "em",
        "e",
        "com",
        "para",
    }:
        return ""
    return " ".join(out).strip(" _")


def count_signals(text):
    return signals(normalize(text) + " " + ("?" if "?" in text else ""))


def related(before, after, delta, limit=120):
    if not 0 <= delta <= limit:
        return False
    topics = set(
        "gas agua limpeza split fretes frete bolo reforma costura loja entrega ar condicionado montagem diarista".split()
    )
    a = set(before.split()) & topics
    b = set(after.split()) & topics
    return bool(a & b) and not (b - a)


def phones(row):
    return {row["primary"], *row["secondary"], *row["alternatives"]} - {None}


def stage(src, old, d):
    records = read(old / "private.json")
    sample = read(old / "sample.json")
    prior = read(old / "proposals.json")
    evidence = read(old / "evidencias.json")
    selected = {r["id"]: r for r in records if r["id"] in sample}
    assert len(selected) == 100 and set(evidence) == set(selected)
    manifest = read(old / "manifesto_local.json")["local"]
    for m in manifest:
        if m["tipo"] in (".txt", ".xlsx", ".vcf", ".jpg", ".webp") or m["arquivo"].endswith(
            "manaus_v2.json"
        ):
            path = (src / m["arquivo"]).resolve()
            if (
                src not in path.parents
                or hashlib.sha256(path.read_bytes()).hexdigest() != m["sha256"]
            ):
                raise ValueError("fonte alterada")
    wb = load_workbook(src / "negocios_bivaque_manaus_v2.xlsx", read_only=True, data_only=True)
    sheets = {k: list(wb[s].values) for k, s in [("A", "Aprovados"), ("C", "Revisao_Manual")]}
    primary = defaultdict(set)
    index = defaultdict(set)
    names = defaultdict(set)
    for r in records:
        if r["primary"]:
            primary[r["primary"]].add(r["id"])
        for tel in phones(r):
            index[tel].add(r["id"])
        name = normalize(r["name"])
        if len(name) >= 9 and len(set(name.split()) - SAFE) >= 2 and not re.search(r"\d", name):
            names[name].add(r["id"])
    aliases = {n for n, ids in names.items() if ids & selected.keys()}
    byword = defaultdict(list)
    for name in aliases:
        byword[name.split()[0]].append(name)
    links = defaultdict(set)
    media = defaultdict(set)
    for r in records:
        for path in r["media"]:
            media[Path(path).name.lower()].add(r["id"])
    for f in src.glob("*.vcf"):
        raw = f.read_text("utf8", errors="replace")
        for line in raw.splitlines():
            if re.match(r"^(?:ITEM[0-9]+[.])?TEL(?:;|:)", line.upper()) and ":" in line:
                links[f.name.lower()].update(index.get(phone(line.split(":", 1)[1]), set()))
    chat = next(src.rglob("*Classificados*.txt"))
    msgs = {}
    hits = defaultdict(list)
    for i, date, author, body in messages(chat):
        nums = {phone(n) for n in NUMBER.findall(body)} - {None}
        ids = defaultdict(set)
        for tel in nums:
            for k in index.get(tel, ()):
                ids[k].add("principal" if k in primary[tel] else "outro_numero")
        for filename in re.findall(
            r"(?im)^([^\r\n]+?\.(?:vcf|jpg|webp|pdf))(?=\s|$)", body.lower().lstrip(chr(0x200E))
        ):
            for k in links.get(filename, ()):
                ids[k].add("vcf")
            for k in media.get(filename, ()):
                ids[k].add("anexo")
        t = normalize(body)
        for w in set(t.split()) & byword.keys():
            for n in byword[w]:
                if " " + n + " " in " " + t + " ":
                    for k in names[n]:
                        ids[k].add("nome")
        msgs[i] = (date, author, body, ids)
        for k in ids.keys() & selected.keys():
            hits[k].append(
                (
                    i,
                    sorted(ids[k]),
                    "conflitante"
                    if len(ids) > 1 or len(nums) > 1
                    else "inequivoco"
                    if "principal" in ids[k] and "nome" in ids[k]
                    else "provavel",
                )
            )
    olda = {k for k, x in evidence.items() if x["candidate_messages"]}
    oldb = {k for k, x in prior.items() if "mensagem_nao_vinculada" in x["flags"]}
    seq = defaultdict(list)
    diagnostic = {}
    out = {}
    mapping = {}
    collisions = {k for x in read(old / "duplicates.json") for k in x["ids"]}
    for code, r in selected.items():
        row = sheets[r["source"]][r["row"] - 1]
        raw = str(row[9 if r["source"] == "A" else 2] or "")
        a, b = sample[code]
        assert projection(raw, "Manaus") == a
        candidate_ids = [x[0] for x in evidence[code]["candidate_messages"]]
        texts = [raw] + [msgs[i][2] for i in candidate_ids[:1]]
        seq[tuple(a + b)].append(tuple(texts))
        masked = list(map(clean, texts))
        stages = {
            "original": set.union(*map(count_signals, texts)),
            "A": signals(" ".join(a + b)),
            "B": signals(" ".join(masked)),
        }

        facts = [
            dict(
                fala=j,
                sinais=sorted(signals(t)),
                campos=[w for w in t.split() if w in SAFE and w != "_"],
            )
            for j, t in enumerate(masked)
        ]
        stages["C"] = {signal for fact in facts for signal in fact["sinais"]}
        choices = hits[code]
        safe = [
            (i, m, l)
            for i, m, l in choices
            if l != "conflitante" and clean(msgs[i][2]) and "vcf" not in m
        ]
        safe.sort(
            key=lambda x: (x[2] == "inequivoco", len(signals(clean(msgs[x[0]][2]))), x[0]),
            reverse=True,
        )
        episode = {}
        refs = {}
        relation = "ausente"
        if masked[0]:
            f = "R" if r["source"] == "A" else "F1"
            episode[f] = ["N1" if f == "R" else "P1", masked[0]]
            refs[f] = ["ficha" if f == "R" else "contexto", r["row"]]
        if choices:
            relation = "conflitante" if any(t[2] == "conflitante" for t in choices) else "provavel"
        if safe:
            i, methods, confidence = safe[0]
            if relation != "conflitante":
                relation = confidence
            date, author, body, _ = msgs[i]
            nearby = [i]
            for j in (i - 1, i + 1):
                if j not in msgs or msgs[j][3] and set(msgs[j][3]) != {code}:
                    continue
                fmt = "%d/%m/%Y %H:%M"
                gap = abs(
                    (
                        datetime.strptime(msgs[j][0], fmt) - datetime.strptime(date, fmt)
                    ).total_seconds()
                )
                if related(clean(body), clean(msgs[j][2]), gap):
                    nearby.append(j)
            authors = {}
            for j in sorted(nearby):
                who = authors.setdefault(
                    msgs[j][1], "P" + str(len(authors) + 1 + (r["source"] == "C"))
                )
                f = "F" + str(1 + sum(k.startswith("F") for k in episode))
                episode[f] = [who, clean(msgs[j][2])]
                refs[f] = [confidence if j == i else "pista", j]
        if code in collisions:
            relation = "conflitante"
        k = hashlib.sha256(("coorte31:" + code).encode()).hexdigest()[:6]
        if k in mapping:
            raise ValueError("colisão")
        mapping[k] = code
        if episode:
            out[k] = episode
        diagnostic[k] = dict(
            origem=r["source"],
            pertinencia="documentada" if relation == "inequivoco" else "desconhecida",
            recuperados=len(choices),
            metodos=sorted({m for _, ms, _ in choices for m in ms}),
            vinculo=relation,
            fontes=refs,
            etapas={k: sorted(v) for k, v in stages.items()},
            fatos=facts,
            antes=bool(b),
            antigo_recuperador=bool(r["refs"]),
            indices=choices,
            selecionada=bool(safe),
            bloqueado=not bool(episode),
            perdas=sorted(stages["original"] - stages["B"]),
        )
    check_data(out)
    for n, v in [("mapa", mapping), ("episodios", out), ("diagnostico", diagnostic)]:
        write(d / (n + ".json"), v)
    ids = list(diagnostic.values())
    counts = dict(
        coorte=len(ids),
        um_bloco=100 - len(olda),
        dois_blocos=len(olda),
        sequencias=len(seq),
        fichas_repetidas=sum(len(v) for v in seq.values() if len(v) > 1),
        grupos_repetidos=sum(len(v) > 1 for v in seq.values()),
        repetidas_fontes_distintas=sum(len(v) for v in seq.values() if len(set(v)) > 1),
        candidatas=len(olda),
        nao_vinculadas=len(oldb),
        intersecao=len(olda & oldb),
        vila_v3=sum("vila" in x + y for x, y in sample.values()),
        recomendacao_v3=sum(bool(set(x + y) & {"recomendo", "indico"}) for x, y in sample.values()),
        mensagens_distintas=len({i for x in ids for i, _, _ in x["indices"]}),
        mensagens_por_regra=len({i for x in ids for i, _, l in x["indices"] if l == "inequivoco"}),
        associacoes=Counter(l for x in ids for _, _, l in x["indices"]),
        elegiveis=len(out),
        metodos=Counter(m for x in ids for m in x["metodos"]),
    )
    for tag in ("A", "C"):
        group = [x for x in ids if x["origem"] == tag]
        counts[tag] = dict(
            n=len(group),
            anterior=sum(x["antigo_recuperador"] for x in group),
            anterior_selecionada=sum(x["antes"] for x in group),
            recuperacao=sum(bool(x["recuperados"]) for x in group),
            selecionada=sum(x["selecionada"] for x in group),
            vinculo=Counter(x["vinculo"] for x in group),
            perdas=Counter(t for x in group for t in x["perdas"]),
            sem_envio=sum(x["bloqueado"] for x in group),
            sinais={
                stage: Counter(w for x in group for w in x["etapas"][stage]) for stage in stages
            },
        )
    write(d / "retorno/recuperacao.json", counts)
    print(counts)


if __name__ == "__main__":
    stage(*(Path(p).resolve() for p in sys.argv[1:]))
