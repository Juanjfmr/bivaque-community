---
id: 0005
titulo: Filtro da vila militar, só para quem declara morar nela
status: aceita
data: 2026-12-31
aceita_em: 2026-12-31
substituida_por:
---

# 0005 — Filtro da vila militar, só para quem declara morar nela

## Contexto

O [ADR-20261130](../decisions/ADR-20261130-v1-lentes-ficha-indicacao-relatos.md) deixou a vila fora das lentes "até haver fonte de dado e decisão própria", porque morar em vila militar diz o vínculo da pessoa. O protótipo aprovado tem o filtro "Vila Ajuricaba" e os selos "Na vila" e "Entrega na vila". A carga de negócios traz a fonte que faltava.

Em 31/12/2026 o dono escreveu "Só pra quem mora na vila" e, avisado de que o bairro do perfil é declarado e ninguém confere, escolheu "Também quem mora, por declaração": o filtro mostra quem mora na vila e quem entrega nela.

## Decisão

- Existe só para quem tem a vila como bairro no perfil, na cidade atual. Vale a declaração, sem aprovação.
- Mostra os negócios de quem mora na vila e os que entregam nela, com o selo de cada um.
- Quem não tem a vila no perfil não recebe nada: nem marca, nem contagem, nem campo na API, nem efeito de parâmetro no endereço. Visitante também não.
- A marca fica em tabela própria (`provider_village_marks`), com RLS habilitada e forçada, nunca em coluna do negócio nem em `neighborhoods_served`. A leitura respeita suspensão da conta, bloqueio com o dono e a visibilidade do negócio. Só a carga (`service_role`) escreve.
- A lista de quem mora ou entrega vem de um arquivo fora do repositório, que é público. O mesmo arquivo traz nome e descrição sem a menção à vila, porque esses textos a cidade inteira lê.
- Esta decisão troca só o "Vila fica fora" do ADR-20261130. Força e OM continuam fora, e a pergunta, a resposta e o anúncio continuam sem levar a vila sozinhos.

## Alternativas

1. **Por declaração, com quem mora e quem entrega (a escolhida).** É o protótipo, sem fila de aprovação.
2. **Só quem entrega na vila.** Não diz onde ninguém mora, mas perde a parte que os vizinhos mais usam.
3. **Com aprovação de quem mora.** Protege mais, mas pede alguém para aprovar, o que só virá com o [Bivaque Vilas](../produto/F14-vilas.md).
4. **Manter a vila fora.** Nenhum risco novo, mas a tela fica diferente do protótipo.

## Consequências

- Risco aceito pelo dono: qualquer conta da cidade pode escrever a vila no perfil e passar a ver a lista. O nível da conta não é conferido.
- O dono do negócio ainda não liga nem desliga a marca; quem não quiser aparecer pede à equipe. Negócio removido perde a marca na hora.
- Trocar o bairro do perfil liga ou desliga tudo na próxima leitura.
- Desfazer é apagar as linhas da tabela: o chip, os selos e a contagem somem juntos.
