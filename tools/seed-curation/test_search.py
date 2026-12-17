import unittest

from search import search


class SearchTests(unittest.TestCase):
    def test_confirmed(self):
        for query, evidence in [
            ("Limpar o split", "Higienização de ar-condicionado"),
            ("Instalar ar-condicionado", "Instalação de split"),
            ("Meu sofá está sujo", "Limpeza de estofados"),
            ("Quero reformar meu sofá", "Restauração de sofás"),
            ("Preciso de uma costureira para ajustar uniforme", "Costura e ajustes de uniformes"),
            ("Acabou o gás", "Botijão de gás"),
            ("Preciso de um frete pequeno", "Frete pequeno"),
            ("Preciso consertar minha geladeira", "Conserto de geladeiras"),
        ]:
            with self.subTest(query=query):
                self.assertEqual(search(query, {"a": evidence})["confirmed"], ["a"])

    def test_alternatives(self):
        for query, evidence in [
            ("Preciso de alguém para montar meu guarda-roupa", "Montagem de móveis"),
            ("Estou chegando de transferência e preciso montar minha casa", "Montagem de móveis"),
            ("Preciso consertar minha geladeira", "Conserto de máquinas de lavar e refrigeração"),
            ("Conserto de geladera", "Conserto de geladeira"),
            ("Limpar split", {"search_terms": ["limpeza de split"]}),
        ]:
            with self.subTest(query=query):
                self.assertEqual(
                    search(query, {"a": evidence}), {"confirmed": [], "alternatives": ["a"]}
                )

    def test_area(self):
        for query, area, service in [
            ("Preciso de diarista que atenda em Flores", "Flores", "Diarista"),
            ("Quem faz bolo de aniversário na vila?", "vila", "Bolos de aniversário"),
        ]:
            row = {"services": [service]}
            self.assertEqual(search(query, {"a": row}, area=area)["confirmed"], [])
            row["service_areas"] = [area]
            self.assertEqual(search(query, {"a": row}, area=area)["confirmed"], ["a"])

    def test_no_inference(self):
        for evidence in (
            "Manutenção de split",
            "Não faço instalação de split",
            {"suppressed": True, "services": ["instalação de split"]},
        ):
            self.assertFalse(search("Instalar split", {"a": evidence})["confirmed"])

    def test_optional_interpreter_failure(self):
        def fail(_):
            raise TimeoutError()

        query = "Instalação e manutenção de split"
        self.assertEqual(search(query, {"a": query}, interpret=fail)["confirmed"], ["a"])
        self.assertFalse(search(query, {}, interpret=lambda _: ["fake"])["confirmed"])
