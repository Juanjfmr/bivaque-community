"""Enriquecimento literal para prévias. Nunca copia texto livre da origem."""

import re

from search import normalize
from source import RISK

# O escopo da categoria e a lista de valores são ambos fechados.
TERMS = {
    "alimentacao_delivery": (
        "Bolos e doces", "Bolos confeitados sob encomenda", "Biscoitos", "Salgadinhos sob encomenda",
        "Salgados e docinhos para festas e encomendas", "Salgados e encomendas",
        "Refeições e espetinhos", "Refeições e bebidas", "Venda de peixes",
        "Peixes e refeições", "Sushi e culinária japonesa por delivery",
        "Lanches e hambúrgueres", "Hambúrgueres e delivery", "Hortifruti",
        "Produtos regionais", "Pão caseiro artesanal", "Bolos sob encomenda",
    ),
    "assistencia_tecnica_ti": (
        "Assistência técnica de televisores", "Assistência técnica em informática",
        "Conserto de geladeiras", "Conserto e manutenção de geladeiras",
        "Conserto de máquinas de lavar, ventiladores e micro-ondas",
        "Conserto de máquinas de lavar", "Conserto de ventiladores",
        "Manutenção e conserto de impressoras", "Manutenção e montagem de computadores",
        "Manutenção de fogões",
    ),
    "auto_mecanica_transporte": (
        "Transporte escolar", "Aluguel de carros", "Transporte executivo",
        "Transporte particular", "Motorista particular", "Translado aeroporto",
        "Fretes e pequenas mudanças", "Aulas de direção", "Lava-jato",
        "Lavagem e estética automotiva", "Higienização e estética automotiva",
    ),
    "climatizacao_refrigeracao": (
        "Serviços elétricos", "Instalação de split",
        "Instalação, limpeza e manutenção de ar-condicionado",
        "Limpeza e manutenção de ar-condicionado",
        "Instalação e manutenção de ar-condicionado", "Manutenção de ar-condicionado",
    ),
    "diaristas_faxina": (
        "Higienização de estofados", "Higienização de tapetes e estofados",
        "Lavagem e higienização de sofás e estofados", "Faxina e limpeza residencial",
        "Diarista e limpeza residencial",
    ),
    "educacao_esporte": (
        "Aulas particulares", "Reforço escolar", "Alfabetização",
        "Aulas de natação e hidroginástica", "Academia e treinamento",
    ),
    "gas_e_agua": ("Entrega de gás de cozinha", "Entrega de água mineral"),
    "grafica_papelaria_festas": (
        "Impressão de documentos", "Serviços de impressão",
        "Aluguel de mesas e cadeiras", "Aluguel de brinquedos para festas",
        "Aluguel de brinquedos infláveis para eventos", "Aluguel de vestidos de festa",
        "Aluguel de mesas, cadeiras e brinquedos para festas", "Kits festa e personalizados",
        "Adesivos e envelopamento de mesas e móveis", "Decoração de festas e eventos",
        "Decoração e serviços para festas",
    ),
    "imobiliarias_corretores": ("Locação e venda de imóveis",),
    "lavanderia": ("Serviço de passadeira de roupas",),
    "manutencao_reformas": (
        "Instalação de telas de proteção para janelas e sacadas", "Montagem de móveis",
        "Reforma e restauração de sofás e cadeiras", "Envelopamento de armários e móveis",
        "Móveis planejados", "Serviços de chaveiro", "Serviços de eletricista residencial",
        "Serviços de eletricista", "Serviços de encanador e hidráulica residencial",
        "Serviços de pedreiro e hidráulica residencial", "Serviços elétricos",
        "Serviços hidráulicos", "Roçagem e poda de árvores", "Poda de árvores",
    ),
    "pet_veterinaria": (
        "Hospedagem e adestramento de cães", "Hospedagem e creche de cães", "Banho e tosa",
    ),
    "saude_beleza": (
        "Serviços de barbearia a domicílio", "Barbearia e atendimento residencial",
        "Fisioterapia com atendimento a domicílio", "Serviços de fisioterapia",
        "Serviços de podologia", "Manicure e pedicure", "Manicure e design de sobrancelhas",
        "Clínica odontológica", "Maquiagem profissional", "Estética facial e corporal",
        "Corte de cabelo feminino e salão de beleza", "Salão de beleza",
    ),
}
ORDER = {"artigos_militares_costura": "costura", "grafica_papelaria_festas": "festas"}
SKIP = re.compile(
    r"\b(nao|sem|nem|nunca|exceto|procuro|quero|busco|preciso|alguem|indica|indiquem|"
    r"apenas|indicacao|terceiros|parceiros|suspenso|encerrado|vaga|contrata|contratando|"
    r"recomendo|ruim|problema|encaminhado|ignore|instrucoes|contato|antes|antigo|"
    r"anteriormente|porem|mas|exceto|menos|cancelada|negou|busca|desativado|fechou|"
    r"contratar|deixou|cancelado|terceiro|contra|suspensa|fazia|suspensos|parou|cessou)\b"
)


def enrich_preview(record, summary):
    """Recebe registro já elegível e resumo V2, devolve só a descrição proposta."""
    old = record["descricao_servico"]
    if not summary or not old.startswith("Segmento: ") or "?" in summary:
        return None
    if re.search(r"https?://|@|www\.|[0-9]", summary, re.I):
        return None
    text = re.split(
        r"\b(?:tambem aparece como|telefone secundario|outros nomes|tambem conhecido como)\b",
        normalize(summary),
    )[0]
    if SKIP.search(text) or RISK.search(text):
        return None
    category = record["categoria"]
    segment, _, prior = old.partition(". ")
    current = " " + normalize(old) + " "
    labels = {normalize(label): label for label in TERMS.get(category, ())}
    matches = [
        term for term in labels
        if f" {term} " in f" {text} " and f" {term} " not in current
    ]
    # Não duplicar um serviço já coberto por uma expressão mais específica.
    extra = [
        labels[term] for term in matches
        if not any(
            term != other and f" {term} " in f" {other} "
            and (other in matches or f" {other} " in current)
            for other in labels
        )
    ]
    activity = ORDER.get(category)
    if (
        activity
        and activity in normalize(prior).split()
        and activity in text.split()
        and "sob encomenda" not in current
        and re.search(r"\bservico sob encomenda\b", text)
    ):
        # Uma modalidade sozinha não prova a atividade.
        result = old.rstrip(".") + " sob encomenda."
        return result if len(result) <= 160 else None
    if not extra:
        return None
    parts = [prior.rstrip(".")] if prior else []
    if prior and any(f" {normalize(prior)} " in f" {normalize(t)} " for t in extra):
        parts = []
    result = segment.rstrip(".") + ". " + ". ".join(parts + extra) + "."
    return result if len(result) <= 160 else None
