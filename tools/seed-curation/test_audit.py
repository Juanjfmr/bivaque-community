from unittest import TestCase

from audit import safety, supported


class AuditTests(TestCase):
    def test_forwarded_contact_is_not_a_recommendation(self):
        for words in [
            {"segue", "contato"},
            {"encaminhado", "anuncio"},
            {"nao", "recomendo"},
            {"indico", "pergunta"},
        ]:
            self.assertIn("indicacao_nao_sustentada", safety(words, "recomendacao_direta", None))
        self.assertFalse(safety({"contratei", "recomendo"}, "recomendacao_direta", None))

    def test_territory_requires_evidence(self):
        for words in [{"moro", "vila"}, {"entrego", "vila"}, {"perto", "vila"}]:
            self.assertTrue(safety(words, None, "estabelecimento_na_vila"))
        self.assertFalse(safety({"entrego", "vila"}, None, "entrega_na_vila"))

    def test_generic_cooling(self):
        self.assertFalse(supported("Conserto de geladeira", {"conserto", "refrigeracao"}))
        self.assertTrue(supported("Conserto de geladeira", {"conserto", "geladeira"}))

    def test_external_image_blocked(self):
        from pathlib import Path

        from vision import sanitized

        with self.assertRaises(ValueError):
            sanitized(Path("."), {"commercial": True, "authorized": True})

    def test_no_output_in_git(self):
        import tempfile
        from pathlib import Path

        from run import outside

        with tempfile.TemporaryDirectory() as test:
            base = Path(test)
            (base / ".git").touch()
            self.assertFalse(outside(base / "out"))

    def test_invalid_shape(self):
        from pilot import valid

        self.assertFalse(valid("05", ["texto", None]))
        self.assertTrue(valid("05", None))
        self.assertFalse(valid("03", True))
