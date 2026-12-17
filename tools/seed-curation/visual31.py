"""Releitura óptica local. Nenhum texto, número ou miniatura no relatório."""

import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

from go import read, write
from search import normalize
from source import NUMBER, phone


def run(src, old, d):
    result = read(d / "visual-privado.json") if (d / "visual-privado.json").exists() else {}
    manifest = {x["arquivo"]: x["sha256"] for x in read(old / "manifesto_local.json")["local"]}
    numbers = {
        x["id"]: {x["primary"], *x["secondary"]} - {None} for x in read(old / "private.json")
    }
    for group, items in read(old / "fila_visual_privada.json").items():
        for item in items:
            key = manifest[item["arquivo"]]
            if group + key in result:
                continue
            file = (src / item["arquivo"]).resolve()
            if src not in file.parents or hashlib.sha256(file.read_bytes()).hexdigest() != key:
                continue
            with Image.open(file) as img, tempfile.TemporaryDirectory(dir=d) as td:
                im = ImageOps.exif_transpose(img).convert("RGB")
                im.thumbnail((2200, 2200))
                im.info.clear()
                im.save(Path(td) / "frame.png")
                data = dict(
                    group=group,
                    dimensions=img.size,
                    processamento_local=True,
                    envio_externo=None,
                    publicacao=None,
                    vinculo=None,
                    preco_atual=None,
                    ocr=False,
                )
                try:
                    raw = subprocess.check_output(
                        [
                            "powershell.exe",
                            "-NoProfile",
                            "-NonInteractive",
                            "-File",
                            str(Path(__file__).with_name("ocr.ps1").resolve()),
                        ],
                        cwd=td,
                        stderr=subprocess.DEVNULL,
                        timeout=25,
                    ).decode()
                    matches = {phone(x) for x in NUMBER.findall(raw)} - {None}
                    ids = [k for k, n in numbers.items() if matches & n]
                    words = set(normalize(raw).split())
                    data.update(
                        ocr=True,
                        characters=len(raw),
                        pistas=ids,
                        legivel=len(raw.strip()) >= 24,
                        sinal_comercial=bool(
                            words
                            & set(
                                "atendimento pedidos servicos vendas encomendas delivery promocao entrega orcamento cardapio".split()
                            )
                        ),
                        risco=bool(
                            words
                            & set("cpf pix documento identidade escola nascimento conversa".split())
                        ),
                    )
                except (OSError, subprocess.SubprocessError, UnicodeError):
                    pass
                result[group + key] = data
                write(d / "visual-privado.json", result)
    summary = {}
    for g in ("pendentes", "fotos_v2"):
        rows = [x for x in result.values() if x["group"] == g]
        summary[g] = dict(
            examinadas=len(rows),
            com_pista_telefone=sum(bool(x.get("pistas")) for x in rows),
            **{
                k: sum(bool(x.get(k)) for x in rows)
                for k in ("ocr", "legivel", "sinal_comercial", "risco")
            },
        )
    summary.update(
        coincidencias_ficha_v2=sum(x["matches_candidate"] is True for x in read(old / "ocr.json")),
        processamento="local, OCR e estrutura",
        publicacao=None,
        vinculo_confirmado=None,
        envios=0,
        limite="24 caracteres é um indicador de volume de texto, não comprova conteúdo comercial, consentimento ou identidade.",
    )
    write(d / "retorno/visual.json", summary)
    print(summary)


if __name__ == "__main__":
    run(*(Path(x).resolve() for x in sys.argv[1:]))
