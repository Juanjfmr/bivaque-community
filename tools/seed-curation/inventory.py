"""Inventário local do formato V2. Destino privado, fora do Git. Sem rede ou extração de ZIP."""

import argparse
import collections
import hashlib
import io
import json
import re
import sys
import warnings
from pathlib import Path
from zipfile import ZipFile

import openpyxl
import pypdf
from PIL import Image


def save(root, name, data):
    path = root / (name + ".json")
    stage = path.with_suffix(".tmp")
    with stage.open("x", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
    stage.replace(path)


def inspect(name, stream, size):
    kind = Path(name).suffix.lower()
    record = {"arquivo": name, "bytes": size, "tipo": kind}
    if size > 128 * 1024 * 1024 or kind not in {
        ".jpg",
        ".jpeg",
        ".png",
        ".webp",
        ".pdf",
        ".json",
        ".xlsx",
        ".txt",
        ".vcf",
    }:
        record["sha256"] = hashlib.file_digest(stream, "sha256").hexdigest()
        return record
    raw = stream.read()
    record["sha256"] = hashlib.sha256(raw).hexdigest()
    try:
        if kind in {".jpg", ".jpeg", ".png", ".webp"}:
            with Image.open(io.BytesIO(raw)) as photo:
                record["dimensoes"] = photo.size
                if photo.width * photo.height > 40_000_000:
                    raise ValueError
                photo.load()
        elif kind == ".pdf":
            pdf = pypdf.PdfReader(io.BytesIO(raw), strict=True)
            record["paginas"] = len(pdf.pages)
        elif kind == ".txt":
            lines = raw.decode("utf-8-sig").splitlines()
            stamps = [
                m[1]
                for s in lines
                if (m := re.match(r"^(\d{1,2}/\d{1,2}/\d{2,4} \d\d:\d\d) - ", s))
            ]
            record["mensagens"] = len(stamps)
            if stamps:
                record["periodo"] = [stamps[0], stamps[-1]]
        elif kind == ".vcf":
            cards = re.findall(rb"(?ims)BEGIN:VCARD\r?\n(.*?)^END:VCARD", raw)
            record["cartoes"] = len(cards)
            record["com_tel"] = sum(
                bool(re.search(rb"(?im)^(?:item\d+\.)?TEL[;:]", c)) for c in cards
            )
            if not cards or any(
                len(cards) != raw.upper().count(token) for token in (b"BEGIN:VCARD", b"END:VCARD")
            ):
                raise ValueError
        elif kind == ".xlsx":
            with ZipFile(io.BytesIO(raw)) as book:
                if book.testzip() is not None:
                    raise ValueError
        elif kind == ".json":
            json.loads(raw.decode("utf-8-sig"))
    except Exception as exc:
        record["erro"] = type(exc).__name__
    return record


def counts(rows):
    return {
        "arquivos": len(rows),
        "bytes": sum(r["bytes"] for r in rows),
        "tipos": dict(collections.Counter(r["tipo"] for r in rows)),
        "conteudos_distintos": len({r["sha256"] for r in rows}),
        "erros_estruturais": sum("erro" in r for r in rows),
        **{k: sum(r.get(k, 0) for r in rows) for k in ("mensagens", "cartoes", "com_tel")},
    }


def relative_key(name):
    # Os exports usam as duas barras. Nunca procurar só pelo nome de arquivo.
    parts = str(name).replace("\\", "/").split("/")
    if not all(parts) or ".." in parts or any(":" in p for p in parts):
        return None
    return "/".join(p for p in parts if p != ".") or None


def media_index(files):
    index = {}
    for record in files:
        key = relative_key(record["arquivo"])
        if key is not None:
            index[key] = record if key not in index else None
    return index


def reconcile(src, dest, files, summary):
    sheets = list(src.glob("negocios_*_v2.xlsx"))
    if len(sheets) != 1:
        summary["v2"] = "Planilha única indisponível"
        return
    book = openpyxl.load_workbook(sheets[0], read_only=True, data_only=True)
    approved = json.loads(sheets[0].with_suffix(".json").read_text("utf-8-sig"))
    rows = iter(book["Aprovados"].values)
    header = next(rows)
    matches = 0
    photos = []
    by_path = media_index(files)
    digests = {r["sha256"] for r in files}
    for index, item in enumerate(approved, 2):
        line = next(rows, ())
        normalized = {**item, "caminhos_fotos": " | ".join(item["caminhos_fotos"])}
        if len(line) == len(header) and all(
            str(normalized[k] or "") == str(v or "") for k, v in zip(header, line)
        ):
            matches += 1
        for path in item["caminhos_fotos"]:
            f = by_path.get(relative_key(path))
            photos.append(
                {
                    "linha_planilha": index,
                    "arquivo": path,
                    "sha256": f["sha256"] if f and "erro" not in f else None,
                    "autorizacao_envio": None,
                    "associacao_confirmada": None,
                }
            )
    summary["v2"] = {
        "linhas": {
            s.title: s.max_row - 1
            for s in book
            if s.title in ("Aprovados", "Revisao_Manual", "Descartados")
        },
        "aprovados_json": len(approved),
        "linhas_comuns_equivalentes": matches,
        "fotos_referenciadas": len(photos),
        "fotos_localizadas_legiveis": sum(bool(r["sha256"]) for r in photos),
        "fichas_com_foto": len({r["linha_planilha"] for r in photos}),
        "linhas_fotos_inconsistentes": sum(
            r["fotos_locais"] != r["caminhos_fotos"]
            or len(r["caminhos_fotos"]) != r["qtd_fotos_aprovadas"]
            for r in approved
        ),
        "whatsapp_url": sum(bool(r["whatsapp_url"]) for r in approved),
        "instagram": sum(bool(r["instagram"]) for r in approved),
    }
    book.close()
    references = {}
    pending = []
    for source, key in [
        ("cache_visao_v2", "itens"),
        ("fila_visao_enxuta", "imagens"),
        ("evidencias_visuais_bivaque_v2_luna", "miniaturas_candidatas_revisadas"),
        ("triagem_imagens_v2_pendente", "imagens"),
    ]:
        path = src / (source + ".json")
        if not path.is_file():
            summary[source] = None
            continue
        refs = []
        for item in json.loads(path.read_text("utf-8-sig"))[key]:
            digest = item["sha256"]
            match = by_path.get(relative_key(item["arquivo"])) or {}
            ref = {
                "arquivo": item["arquivo"],
                "sha256": digest,
                "linha": item.get("linha", item.get("linha_contexto")),
                "presente": digest in digests,
                "nome_e_hash": bool(digest and match.get("sha256") == digest),
            }
            refs.append(ref)
            # Reproduz o critério V2, sem promover a aprovação a autorização de envio.
            kind = item.get("tipo_imagem")
            if source == "cache_visao_v2" and (
                kind in ("pendente_visao", "revisado_integral")
                or (
                    kind in ("foto_servico_produto", "flyer_servico_sem_preco")
                    and item.get("classe_preco") != "sem_preco_confirmado"
                )
            ):
                pending.append({**ref, "autorizacao_envio": None})
        references[source] = refs
        summary[source] = {
            "total": len(refs),
            "hash_presente": sum(r["presente"] for r in refs),
            "nome_e_hash": sum(r["nome_e_hash"] for r in refs),
        }
    if "cache_visao_v2" in references and "fila_visao_enxuta" in references:
        summary["cache_e_fila_mesmos_hashes"] = collections.Counter(
            r["sha256"] for r in references["cache_visao_v2"]
        ) == collections.Counter(r["sha256"] for r in references["fila_visao_enxuta"])
    summary["pendencias_visuais_v2"] = len(pending) if "cache_visao_v2" in references else None
    summary["visao_externa_autorizada_documentada"] = 0
    save(dest, "referencias_visuais", references)
    save(dest, "fila_visual_privada", {"pendentes": pending, "fotos_v2": photos})


def run(src, dest, archives):
    if (
        src == dest
        or src in dest.parents
        or any((p / ".git").exists() for p in (dest, *dest.parents))
    ):
        raise ValueError("Destino inadequado")
    dest.mkdir(parents=True, exist_ok=True, mode=0o700)
    files = []
    for f in sorted(src.rglob("*")):
        if f.is_file() and f.resolve().is_relative_to(src) and not f.is_symlink():
            with f.open("rb") as stream:
                files.append(inspect(f.relative_to(src).as_posix(), stream, f.stat().st_size))
    summary = {"local": counts(files), "zips": []}
    manifest = {"local": files, "zips": []}
    local_hashes = {r["sha256"] for r in files}
    for path in sorted(archives):
        rows = []
        with path.open("rb") as stream:
            z = inspect(path.name, stream, path.stat().st_size)
        with ZipFile(path) as archive:
            if sum(i.file_size for i in archive.infolist()) > 8 * 1024**3:
                raise ValueError("Arquivo excede orçamento de leitura")
            for entry in archive.infolist():
                if not entry.is_dir():
                    with archive.open(entry) as stream:
                        row = inspect(entry.filename, stream, entry.file_size)
                    row["igual_local"] = row["sha256"] in local_hashes
                    rows.append(row)
        manifest["zips"].append({**z, "membros": rows})
        summary["zips"].append(
            {
                **counts(rows),
                "bytes_zip": z["bytes"],
                "crc_ok": True,
                "por_tipo_sem_correspondencia_local": dict(
                    collections.Counter(r["tipo"] for r in rows if not r["igual_local"])
                ),
            }
        )
    save(dest, "manifesto_local", manifest)
    reconcile(src, dest, files, summary)
    save(dest, "inventario_resumo", summary)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--zip", type=Path, action="append", default=[])
    opts = parser.parse_args()
    warnings.filterwarnings("ignore", category=UserWarning)
    try:
        run(opts.input.resolve(strict=True), opts.output.resolve(), opts.zip)
    except Exception as error:
        sys.exit("Inventário interrompido: " + type(error).__name__)
