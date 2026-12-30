---
id: 0003
titulo: "Útil" na resposta, só com o número
status: aceita
data: 2026-12-26
aceita_em: 2026-12-26
substituida_por:
---

# 0003 — "Útil" na resposta, só com o número

## Contexto

A D4 do [ADR-20260909-resposta-que-resolveu](../decisions/ADR-20260909-resposta-que-resolveu.md) deixou as curtidas fora da resposta porque ninguém tinha decidido quem reage, se a contagem é pública, se dá para desfazer, se avisa e como entra na moderação. O protótipo aprovado tem o botão "Útil" em cada resposta.

Em 26/12/2026 o dono escolheu "Sim, só com o número". A marca diz de quem a pessoa gostou de ler: é dado pessoal, e abrir a lista depois não tem volta para quem já marcou.

## Decisão

- Cada resposta tem "Útil", uma marca por pessoa, que dá para tirar.
- Só o número aparece. Ninguém vê quem marcou, nem a autoria da resposta. No banco, cada conta lê só a própria marca, com RLS habilitada e forçada, e o total sai de uma função sem nomes.
- Marca quem poderia responder, menos a autoria da resposta. Quem bloqueou a autoria não marca. Quem foi bloqueado não é recusado, porque a recusa revelaria o bloqueio.
- Marcar não gera aviso, não reordena respostas e não entra no perfil. Resposta removida pela moderação perde o número.
- Esta decisão troca só a D4. D1 a D3 e D5 seguem valendo: a resposta que resolveu continua sendo uma, escolhida por quem perguntou, e nada vira reputação ou ranking de pessoa.

## Alternativas

1. **Só o número (a escolhida).** Ajuda quem lê sem expor quem marcou.
2. **Número e nomes de quem marcou.** Mais conversa entre vizinhos, mas expõe a preferência de cada família.
3. **Manter sem "Útil".** Nenhum dado novo, mas a tela fica diferente do protótipo e só quem perguntou sinaliza a boa resposta.

## Consequências

- Tabela nova com quem marcou, apagada junto com a conta e com a resposta.
- Com poucas marcas, alguém pode deduzir quem marcou por conhecer as pessoas. O app não confirma.
- A regra de uso fica na [F04](../produto/F04-comunidade.md) (R16).
