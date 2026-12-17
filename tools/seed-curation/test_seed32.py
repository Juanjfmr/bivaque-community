import unittest

from seed32 import classify, describe


class Seed32(unittest.TestCase):
    def setUp(self):
        self.row = dict(
            id="x",
            source="A",
            name="Loja Exemplo",
            primary="+5592999990000",
            secondary=[],
            alternatives=[],
            category="gas_e_agua",
            sub="Gás de cozinha",
            tokens=["gas"],
        )
        self.candidate = dict(queue="A", audit=dict(review_flags=[]))

    def state(self, blocked=(), prior=None):
        return classify(self.row, self.candidate, prior, set(blocked))

    def test_candidate_without_territory(self):
        self.assertEqual(self.state(), "candidata")

    def test_suppression_has_priority(self):
        self.row["secondary"] = ["+5592999990001"]
        for key in ("x", self.row["primary"], self.row["secondary"][0]):
            self.assertEqual(self.state(blocked=[key]), "suprimida")

    def test_no_promotion(self):
        self.row["source"] = "C"
        self.assertEqual(self.state(), "revisao_sem_promocao")
        self.row["source"] = "E"
        self.assertEqual(self.state(), "descartada")

    def test_ambiguity(self):
        self.assertEqual(self.state(prior={"estado": "isolada"}), "conflito_v31")
        self.row["name"] = "@exemplo"
        self.assertEqual(self.state(), "nome_pendente")

    def test_unresolved_identity(self):
        self.candidate["audit"]["review_flags"].append("contato_compartilhado")
        self.assertEqual(self.state(), "retida_v3")

    def test_activity_required(self):
        self.row["tokens"] = []
        self.assertEqual(self.state(), "atividade_pendente")

    def test_bio_requires_accepted_fact(self):
        base = "Segmento: Aulas e treinamento."
        prior = dict(estado="candidata", fila="A", descricao="Reforco escolar.", fatos=[])
        self.assertEqual(describe("Aulas e treinamento", prior), base)
        prior["fatos"] = [["R", "s", "reforco escolar"]]
        self.assertEqual(describe("Aulas e treinamento", prior), base + " Reforço escolar.")
        for change in [
            dict(estado="isolada"),
            dict(fila="F"),
            dict(descricao="Reforço escolar. Ligue 000000."),
        ]:
            self.assertEqual(describe("Aulas e treinamento", {**prior, **change}), base)
