"""Planilha privada. O gabarito não faz parte das entradas do provedor."""

from collections import Counter
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

from go import read, write
from pilot import LABELS
from search import normalize

DIM = {"01": "categoria", "02": "intencao", "03": "territorio"}
RISKS = [
    "invencao",
    "servico_sem_base",
    "contato_errado",
    "imagem_errada",
    "descricao_ruim",
    "dado_pessoal",
]


def sheet(root):
    path = root / "revisao.xlsx"
    if path.exists():
        return
    sample = read(root / "sample.json")
    book = Workbook()
    ws = book.active
    ws.title = "Referência cega"
    ws.append(["id", "contexto filtrado", "mensagem candidata", *DIM.values()])
    audit = book.create_sheet("Após referência")
    audit.append(["id", *RISKS])
    for k, (a, b) in sample.items():
        ws.append([k, " ".join(a), " ".join(b)])
        audit.append([k])
    for tab, first, opts in [
        (ws, 4, LABELS.values()),
        (audit, 2, [["sim", "nao", "na"]] * len(RISKS)),
    ]:
        tab.freeze_panes = "B2"
        for cell in tab[1]:
            cell.fill = PatternFill("solid", fgColor="184F50")
            cell.font = Font(color="FFFFFF", bold=True)
            tab.column_dimensions[cell.column_letter].width = (
                44 if tab == ws and cell.column in (2, 3) else 27
            )
        for row in tab.iter_rows(min_row=2):
            tab.row_dimensions[row[0].row].height = 66
            for cell in row:
                cell.alignment = Alignment(wrap_text=True, vertical="center")
        for i, values in enumerate(opts, first):
            dv = DataValidation(
                type="list", formula1='"' + ",".join(values) + '"', showErrorMessage=True
            )
            tab.add_data_validation(dv)
            dv.add(f"{chr(64 + i)}2:{chr(64 + i)}{len(sample) + 1}")
    book.save(path)


def score(pairs):
    tp = sum(a == b and a != 0 for a, b in pairs)
    fp = sum(a != b and b != 0 for a, b in pairs)
    fn = sum(a != b and a != 0 for a, b in pairs)
    return dict(
        tp=tp,
        fp=fp,
        fn=fn,
        precisao=tp / (tp + fp) if tp + fp else None,
        cobertura=tp / (tp + fn) if tp + fn else None,
        f1=2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else None,
    )


def report(root):
    sheet(root)
    sample = read(root / "sample.json")
    pred = read(root / "predictions.json") if (root / "predictions.json").exists() else {}
    if (root / "audit2.json").exists():
        for k, v in read(root / "audit2.json").items():
            pred[k]["06"] = v
    book = load_workbook(root / "revisao.xlsx", read_only=True)
    refs = list(book.worksheets[0].values)[1:]
    audit = list(book.worksheets[1].values)[1:]
    book.close()
    for rows in (refs, audit):
        if len(rows) != len(sample) or {r[0] for r in rows} != set(sample):
            raise ValueError("amostra divergente")
    metrics = {}
    for i, (role, name) in enumerate(DIM.items(), 3):
        labels = LABELS[role]
        preds = {k: v[role][0] if role == "01" else v[role] for k, v in pred.items() if role in v}
        pairs = [
            (labels.index(r[i]), preds[r[0]]) for r in refs if r[i] in labels and r[0] in preds
        ]
        stats = score(pairs) if pairs else dict(precisao=None, cobertura=None, f1=None, fp=None)
        stats.update(
            respostas=len(preds),
            abstencoes=list(preds.values()).count(0),
            avaliadas=len(pairs),
            distribuicao=Counter(labels[x] for x in preds.values()),
            status="avaliado" if len(pairs) == len(sample) else "pendente",
        )
        if role in ("02", "03"):
            stats["falsas_recomendacoes" if role == "02" else "vinculos_falsos"] = (
                sum(a != b and (b == 1 if role == "02" else b != 0) for a, b in pairs)
                if pairs
                else None
            )
        metrics[name] = stats
    for i, name in enumerate(RISKS, 1):
        values = [r[i] for r in audit if r[i] in ("sim", "nao")]
        metrics[name] = dict(
            avaliadas=len(values), taxa=values.count("sim") / len(values) if values else None
        )
    calls = [read(f) for f in (root / "cache").glob("*") if f.suffix in (".json", ".old")]
    flags = {}
    for k, v in pred.items():
        tokens = set(sum(sample[k], []))
        reasons = []
        if "01" in v and any(
            not set(normalize(s).split()) <= tokens for s in v["01"][1] + v["01"][2]
        ):
            reasons.append("termo_nao_literal")
        if v.get("02") == 3:
            reasons.append("negativo_privado")
        if v.get("02") == 1 and not tokens & {"recomendo", "indico"}:
            reasons.append("recomendacao_sem_marcador")
        if v.get("03") in (1, 2, 3) and "vila" not in tokens:
            reasons.append("vila_sem_marcador")
        if (
            v.get("05")
            and not set(normalize(v["05"]).split()) - {"de", "a", "o", "e", "para", "em"} <= tokens
        ):
            reasons.append("descricao_rever")
        flags[k] = reasons + v.get("06", [])
    write(root / "inconsistencias.json", flags)
    summary = dict(
        amostra=len(sample),
        dimensoes=metrics,
        completas=sum(all(r in v for r in ("01", "02", "03", "05")) for v in pred.values()),
        descricoes=sum(bool(v.get("05")) for v in pred.values()),
        descricoes_nulas=sum("05" in v and v["05"] is None for v in pred.values()),
        auditoria=sum("06" in v for v in pred.values()),
        sinais=Counter(t for a in flags.values() for t in a),
        chamadas=len(calls),
        execucoes=[
            {
                k: v
                for k, v in x.items()
                if k in ("role", "status", "seconds", "attempt", "verified")
            }
            for x in calls
        ],
        custo=None,
        tokens=None,
        modelo=read(root / "cli.json") if (root / "cli.json").exists() else None,
        decisao="bloqueado até aprovação humana independente",
    )
    write(root / "metrics.json", summary)
    return summary


if __name__ == "__main__":
    import sys

    print(report(Path(sys.argv[1]))["completas"])
