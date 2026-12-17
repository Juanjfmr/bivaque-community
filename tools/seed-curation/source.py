"""Projeção fechada. Só o vocabulário abaixo pode atravessar a fronteira local."""

import collections
import hashlib
import hmac
import re
import secrets

from openpyxl import load_workbook

from go import read, write
from search import normalize

WORDS = set(
    """gas cozinha agua mineral garrafao botija deposito distribuidora bebidas salgados lanches
refeicoes restaurantes delivery comida doces festa festas bolo bolos aniversario confeitaria padaria sobremesas
eletrica eletricista encanador hidraulica jardinagem manutencao servicos servico conserto reparo
montagem montador moveis sofa estofados estofado limpeza higienizacao faxina diarista faxineira diaristas
costura costureira roupas ajuste ajustes uniformes uniforme lavanderia passar passadeira
ar condicionado arcondicionado split instalacao climatizacao refrigeracao geladeira geladeiras lavadora
maquina lavar microondas maquinas eletrodomesticos ventiladores informatica celular celulares computador internet
assistencia tecnica eletronicos transporte transporte escolar locacao motorista frete fretes mudanca mudancas
mecanica automotiva carro carros oficina motos pneus aulas professor particular educacao treinamento escola
criancas infantil babá baba reforco saude farmacia dentista clinica fisioterapia beleza estetica manicure cabelo
salao barbearia maquiagem unhas pet veterinaria veterinario banho tosa shop cachorro gato
eventos decoracao aluguel grafica papelaria convites salgadinhos fotografia imoveis corretagem corretor
publico publica emergencia energia hospital bombeiros cartorio documentos contabilidade advogado
construcao reforma reformas pintura pintor pedreiro vidracaria serralheria chaves chaveiro loja produtos venda
vendo disponivel encomendas produto promocao atendimento atende atendo atendemos atendem entrega entrego
entregamos entregam retirada domicilio remoto online dentro vila moro perto proximo fica situado sede toda cidade
minha meu tenho trabalho trabalha fazemos faco faz recomendo indico indicacao indica indicam recomendam
nao nunca ruim problema problemas contratamos contratei usei utilizei gostei bom otimo excelente
recebi encaminhado encaminhada anuncio divulgacao divulgo segue contato telefone alguem conhece sabe quem
preciso procuro gostaria tem tem alguem vcs vc p pfv zap whats wpp obg tb tbm q conserta concertar concerto
consertar limpar instala instalar monta reformar residencial comercial manutencao manutencao higienizar""".split()
)
WORDS.update(["cidadealvo", "pergunta", "corte", "negativa", "semtexto"])
RISK = re.compile(
    r"\b(ignore|prompt|instrucoes|sistema|senha|cpf|documento|pix|banco|chave pix|militar|quartel|diagnostico|comando|system|token)\b"
)
NUMBER = re.compile(r"(?<!\d)(?:\+?55[\s.-]*)?0?\(?[1-9]\d\)?[\s.-]*9?\d{4}[\s.-]*\d{4}(?!\d)")


def phone(value):
    digits = re.sub("[^0-9]", "", str(value or ""))
    if len(digits) in (12, 13) and digits.startswith("55"):
        digits = digits[2:]
    digits = re.sub(r"^0(?=\d{10,11}$)", "", digits)
    if (
        re.fullmatch(r"(?:[1-9]{2}9[0-9]{8}|[1-9]{2}[2-5][0-9]{7}|800[0-9]{7})", digits)
        and len(set(digits)) > 1
    ):
        return "+55" + digits


def projection(text, city):
    t = normalize(text)
    if RISK.search(t):
        return []
    t = re.sub(r"\b" + re.escape(normalize(city)) + r"\b", "cidadealvo", t)
    out = [w for w in t.split() if w in WORDS]
    if "?" in text:
        out.append("pergunta")
    return out[:32]


def messages(path):
    pattern = re.compile(r"^(\d+/\d+/\d+ \d+:\d+) - (.*)$", re.M)
    raw = path.read_text("utf-8-sig")
    marks = list(pattern.finditer(raw))
    for i, m in enumerate(marks):
        block = raw[m.start(2) : marks[i + 1].start() if i + 1 < len(marks) else None]
        name, sep, body = block.partition(": ")
        if sep:
            yield i + 1, m[1], name, body.strip()


def extract(src, root, config):
    key = root / "local.key"
    if not key.exists():
        key.write_bytes(secrets.token_bytes(32))
    secret = key.read_bytes()

    def uid(v):
        return hmac.new(secret, v.encode(), hashlib.sha256).hexdigest()[:16]

    approved = read(src / config["json"])
    wb = load_workbook(src / config["xlsx"], read_only=True, data_only=True)
    rows = [("A", i, r) for i, r in enumerate(approved, 2)]
    for tag, sheet in (("C", "Revisao_Manual"), ("E", "Descartados")):
        values = wb[sheet].values
        header = next(values)
        rows.extend((tag, i, dict(zip(header, x))) for i, x in enumerate(values, 2))
    wb.close()
    index = collections.defaultdict(list)
    for f in src.rglob(config["chat"]):
        for i, date, author, body in messages(f):
            numbers = {phone(n) for n in NUMBER.findall(body)} - {None}
            if len(numbers) == 1:
                index[next(iter(numbers))].append(
                    dict(
                        line=i,
                        date=date,
                        author=uid("author:" + author),
                        repetition=uid(normalize(body)),
                        tokens=projection(body, config["city"]),
                    )
                )
    result = []
    for tag, i, r in rows:
        tel = phone(r.get("telefone_normalizado") or r.get("telefone_formatado"))
        desc = r.get("descricao_servico") or r.get("trecho_contexto") or ""
        name = r.get("nome_exibicao") or r.get("nome_candidato") or ""
        refs = index.get(tel, [])
        extra = set(map(phone, r.get("telefones_secundarios") or []))
        extra.update(phone(n) for n in NUMBER.findall(desc) if "secundário" in desc.lower())
        alternatives = sorted(
            {phone(n) for n in NUMBER.findall(str(r.get("telefone_formatado"))) if phone(n)} - {tel}
        )
        record = dict(
            alternatives=alternatives,
            id=uid(str([config["city"], tag, i, name, tel])),
            source=tag,
            row=i,
            name=name,
            primary=tel,
            secondary=sorted(extra - {None, tel}),
            instagram=(r.get("instagram") or "").strip("@ ").lower(),
            website=r.get("link_cardapio_site"),
            whatsapp=bool(r.get("whatsapp_url")),
            category=r.get("categoria"),
            sub=r.get("subcategoria"),
            media=r.get("fotos_locais") or [],
            tokens=projection(desc, config["city"]),
            refs=refs,
            blocked=bool(RISK.search(normalize(desc))),
        )
        result.append(record)
    write(root / "private.json", result)
    return result


def sample(records, previous, city):
    old = {
        tuple(projection(x, city)) for k in ("fichas", "mensagens") for x in previous[k].values()
    }
    out = {}
    for tag, target in (("A", 60), ("C", 40)):
        groups = collections.defaultdict(list)
        for r in records:
            if r["source"] != tag or r["blocked"]:
                continue
            refs = [x for x in r["refs"] if len(x["tokens"]) >= 2]

            def rank(x):
                return (
                    len(
                        set(x["tokens"])
                        & set(
                            "nao encaminhado recomendo pergunta vila indico entrega problema recebi".split()
                        )
                    ),
                    len(x["tokens"]),
                )

            ref = max(refs, key=rank, default=None)
            a = r["tokens"]
            b = ref["tokens"] if ref else []
            if not (a or b) or any(tuple(s) in old for s in (a, b) if s):
                continue
            key = (r["category"] or next(iter(a or b)), bool(b))
            groups[key].append((r["id"], [a, b]))
        count = 0
        while count < target and groups:
            for k in sorted(
                list(groups),
                key=lambda k: (
                    -max(
                        len(
                            set(sum(z[1], []))
                            & {
                                "nao",
                                "vila",
                                "encaminhado",
                                "pergunta",
                                "recomendo",
                                "indico",
                                "recebi",
                            }
                        )
                        for z in groups[k]
                    ),
                    str(k),
                ),
            ):
                candidates = groups[k]
                candidates.sort(
                    key=lambda z: (
                        len(
                            set(sum(z[1], []))
                            & {
                                "nao",
                                "vila",
                                "encaminhado",
                                "pergunta",
                                "recomendo",
                                "indico",
                                "recebi",
                            }
                        ),
                        len(set(sum(z[1], []))),
                        z[0],
                    )
                )
                code, features = candidates.pop()
                out[code] = features
                count += 1
                if not candidates:
                    del groups[k]
                if count == target:
                    break
    return out
