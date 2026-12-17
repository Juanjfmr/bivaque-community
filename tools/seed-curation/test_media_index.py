import json
import tempfile
import unittest
from pathlib import Path

import openpyxl

from inventory import media_index, reconcile, relative_key


class MediaTest(unittest.TestCase):
    def test_same_basename_different_entities(self):
        a = {"arquivo": "media/a/01.webp", "sha256": "a"}
        b = {"arquivo": "media/b/01.webp", "sha256": "b"}
        index = media_index([a, b])
        self.assertEqual(index[relative_key(r"media\a\01.webp")], a)
        self.assertEqual(index[relative_key("./media/b/01.webp")], b)
        self.assertNotIn(relative_key("01.webp"), index)
        self.assertNotIn(relative_key("media/c/01.webp"), index)

    def test_ambiguous_path_and_escape(self):
        index = media_index([{"arquivo": "a/b"}, {"arquivo": r"a\b"}])
        self.assertIsNone(index["a/b"])
        for bad in ("../a/b", "a/../b", "/a/b", "C:/a/b", "//a/b", ""):
            self.assertIsNone(relative_key(bad))

    def test_reconcile_does_not_reuse_other_records_photo(self):
        with tempfile.TemporaryDirectory() as temp:
            src = Path(temp)
            book = openpyxl.Workbook()
            sheet = book.active
            sheet.title = "Aprovados"
            sheet.append(["caminhos_fotos"])
            rows = []
            for path in ["a/01.webp", "b/01.webp", "missing/01.webp"]:
                sheet.append([path])
                rows.append(
                    dict(
                        caminhos_fotos=[path],
                        qtd_fotos_aprovadas=1,
                        whatsapp_url=None,
                        instagram=None,
                        fotos_locais=[path],
                    )
                )
            book.save(src / "negocios_teste_v2.xlsx")
            book.close()
            (src / "negocios_teste_v2.json").write_text(json.dumps(rows))
            files = [dict(arquivo=f"{k}/01.webp", sha256=k) for k in "ab"]
            reconcile(src, src, files, {})
            queue = json.loads((src / "fila_visual_privada.json").read_text("utf8"))
            self.assertEqual([f["sha256"] for f in queue["fotos_v2"]], ["a", "b", None])
