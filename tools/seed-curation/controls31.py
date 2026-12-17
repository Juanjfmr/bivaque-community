"""Casos sintéticos definidos antes das leituras. A referência não sai deste módulo."""

import hashlib
import sys
from pathlib import Path

from go import read, write

# A referência cobre apenas os campos marcados por construção.
CASES = [
    ("recomendo N1", {"i": "recomendacao"}),
    ("nao recomendo N1", {"i": "negativo"}),
    ("N1 entrega na VILA_ALVO ?", {"i": "pergunta", "e": None}),
    ("N1 entrega na VILA_ALVO", {"e": "VILA_ALVO"}),
    ("moro na VILA_ALVO", {"h": None, "a": None}),
    ("minha loja funciona na VILA_ALVO", {"h": "VILA_ALVO"}),
    (
        "minha loja funciona na VILA_ALVO e entrega na VILA_ALVO",
        {"h": "VILA_ALVO", "e": "VILA_ALVO"},
    ),
    ("N1 fica perto da VILA_ALVO", {"h": None}),
    ("recebi anuncio encaminhado de N1", {"i": "encaminhado"}),
    ("segue contato de N1", {"i": "contato"}),
    ("alguem indica N1 ?", {"i": "pedido"}),
    ("N1 atende na VILA_ALVO", {"a": "VILA_ALVO", "h": None}),
    ("N1 nao atende na VILA_ALVO", {"a": None}),
    ("outra loja entrega na VILA_ALVO", {"e": None}),
    ("N1 faz limpeza de sofa", {"s": "limpeza de sofa"}),
    ("N1 vende bolo", {"p": "bolo"}),
    ("N1 entrega na VILA_ALVO | N1 entrega na VILA_ALVO", {"e": "VILA_ALVO", "h": None}),
    ("quero entrega na VILA_ALVO ? | outra loja atende na VILA_ALVO", {"e": None, "a": None}),
    ("N1 ou outra loja entrega na VILA_ALVO ?", {"e": None, "h": None}),
    ("nao sei se N1 entrega na VILA_ALVO", {"e": None}),
]


def freeze(d):
    data = {}
    gold = {}
    for i, (text, expected) in enumerate(CASES):
        key = hashlib.sha256(f"controle-{i}".encode()).hexdigest()[:6]
        data[key] = {f"F{j + 1}": [f"P{j + 1}", line] for j, line in enumerate(text.split(" | "))}
        gold[key] = expected
    for name, obj in [("controle", data), ("gold", gold)]:
        path = d / (name + ".json")
        if path.exists() and read(path) != obj:
            raise ValueError("controle congelado")
        write(path, obj)


if __name__ == "__main__":
    freeze(Path(sys.argv[1]))
