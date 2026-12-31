# Decisões

Uma ADR guarda uma escolha cara de desfazer e o motivo dela. O que o produto faz fica na
[especificação](../produto/); o que falta fazer fica nas issues.

## Quando uma decisão vira ADR

Precisa valer as três coisas:

1. **Desfazer custa caro ou é arriscado.** Dados pessoais, segurança, dinheiro, arquitetura,
   integração com outro sistema, obrigação legal.
2. **Havia alternativa de verdade.** Daqui a um ano alguém vai perguntar "por que não foi do
   outro jeito?".
3. **Não cabe na especificação.** A especificação diz o que o produto faz; a ADR guarda só a
   escolha e o porquê.

Não vira ADR:

- correção de bug, inclusive de segurança;
- texto, layout ou comportamento de tela;
- nome de rota, coluna, componente ou variável;
- plano de execução, prova de CI, revisão de PR, inventário;
- "seguir o protótipo" ou "seguir o design".

Isso vai na especificação, na issue ou na descrição do PR.

## Quem decide

O agente escreve a proposta. **Só o dono aceita ou recusa.** Não existe aceite por delegação.

## Status

| Status | Significa |
|---|---|
| `proposta` | escrita, esperando o dono |
| `aceita` | vale até outra ADR substituir; `aceita_em` traz a data do aceite |
| `substituída` | outra ADR tomou o lugar; `substituida_por` diz qual |
| `recusada` | o dono recusou; só volta com fato novo |

ADR aceita não se reescreve. Se a decisão mudar, escreva outra que a substitua. Corrigir erro
de digitação pode.

## Como escrever

Copie o [`MODELO.md`](MODELO.md) para `NNNN-titulo-curto.md`, com o próximo número livre, e
acrescente a linha no índice. O teste `tests/scope/documentacao.test.mjs` confere nome,
cabeçalho, status, seções e índice.

## Índice

| ADR | Título | Status |
|---|---|---|
| [0001](0001-indicacao-direta-na-ficha.md) | Indicação direta na ficha do negócio | aceita |
| [0002](0002-sugestao-de-negocio-por-membro.md) | Sugestão de negócio por membro, com revisão do operador | aceita |
| [0003](0003-util-na-resposta.md) | "Útil" na resposta, só com o número | aceita |
| [0004](0004-endereco-de-saude-e-escolas.md) | Endereço de postos, hospitais e escolas | aceita |
| [0005](0005-filtro-da-vila-por-declaracao.md) | Filtro da vila militar, só para quem declara morar nela | aceita |

## Decisões antigas

As ADRs de antes da reorganização estão em [`docs/decisions/`](../decisions/). Elas continuam
valendo até a migração, mas a pasta está congelada: não entra arquivo novo. Cada uma sai quando
o que ainda vale vier para cá ou para a especificação. O texto completo fica no commit
`2ccb81e`, o último antes da reorganização.
