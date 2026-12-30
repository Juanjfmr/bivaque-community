---
id: 0004
titulo: Endereço de postos, hospitais e escolas
status: aceita
data: 2026-12-30
aceita_em: 2026-12-30
substituida_por:
---

# 0004 — Endereço de postos, hospitais e escolas

## Contexto

A lista de saúde e escolas vem de bases públicas (CNES e INEP), que trazem rua e número. A regra R21 da [F02](../produto/F02-explorar.md) mandava guardar só o bairro, e o [ADR-20260925-endereco-por-escolha](../decisions/ADR-20260925-endereco-por-escolha.md) proíbe coluna de endereço em toda tabela pública, menos `listings`. O protótipo aprovado mostra o endereço e "Abrir no Maps".

Em 30/12/2026 o dono escreveu: "Mostrar todos os endereços disponíveis".

## Decisão

- `local_services.address` guarda o endereço da base pública. Só membro da cidade lê, pela RLS que a tabela já tem, e só na página do lugar.
- "Abrir no Maps" é um link de busca por nome e endereço. O app não guarda nem envia coordenada, e o servidor não chama terceiros.
- Exceção (confirmada pelo dono em 30/12, "Só o bairro nesses 392"): o que pode ser a casa de uma pessoa continua só com o bairro. Vale para o marcado como pessoa física e, na saúde particular, para o nome que não seja claramente de estabelecimento (na dúvida, só o bairro). Escola, rede pública, hospital e farmácia mostram. A escolha fica num ponto só, `showsAddress`, em `scripts/seed-locais.mjs`.
- Esta decisão troca a parte de endereço da R21 e abre a segunda exceção à proibição do ADR-20260925. O resto dele segue valendo: nada de endereço de membro em perfil ou em outra tabela.

## Alternativas

1. **Mostrar o endereço, menos o que pode ser a casa do profissional (a escolhida).** Resolve "onde fica" sem expor uma possível casa.
2. **Mostrar todos já, inclusive pessoa física.** É o texto literal do pedido, mas publicar a casa de alguém não se desfaz.
3. **Manter só o bairro.** Nenhum dado novo, mas a família precisa procurar o endereço em outro lugar.

## Consequências

- A carga precisa rodar de novo depois da migration; ela atualiza as linhas que já existem.
- Encerrar a exceção é mudar `showsAddress` e rodar a carga; não pede migration.
- O teste que proíbe coluna de endereço aceita só `listings` e `local_services`.
